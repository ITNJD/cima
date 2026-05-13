import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2, FileText, ExternalLink, Wand2, Loader2, Pencil, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useSiteContent } from "@/hooks/useSiteContent";
import Tesseract from "tesseract.js";
import ImageUploader from "./ImageUploader";

interface Article {
  id: string;
  title: string;
  content: string | null;
  source: string | null;
  published_date: string | null;
  image_url: string | null;
}

const preprocessImage = async (imageUrl: string): Promise<string> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;

      // Upscale small images – Tesseract works best at higher resolution
      const maxDim = Math.max(img.width, img.height);
      const scale = maxDim < 1200 ? Math.min(2.5, 2000 / maxDim) : 1;
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;

      // Perceptual grayscale + contrast enhancement — NO binary threshold
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];

        // Weighted luminance (human eye is more sensitive to green)
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;

        // Contrast stretch: push darks darker, lights lighter
        const contrast = 1.5;
        const enhanced = ((gray / 255 - 0.5) * contrast + 0.5) * 255;
        const clamped = Math.round(Math.max(0, Math.min(255, enhanced)));

        data[i] = data[i + 1] = data[i + 2] = clamped;
      }

      ctx.putImageData(imageData, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    img.src = imageUrl;
  });
};

const correctTextWithAI = async (text: string, language: string): Promise<string> => {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey) throw new Error("API key not found");
  
const systemPrompt = language === "arabic" 
    ? `أنت مصحح نصوص OCR احترافي للغة العربية.
القاعدة الذهبية: لا تحذف أي نص أبداً مهما كان!

تعليماتك:
1. صحح الحروف المقلوبة أو الناقصة اللي واضح إنها غلط (مثلاً "ف" مكان "ص"، "ب" مكان "ي"، "ك" مكان "ل" - بناءً على سياق الكلمة)
2. صحح الكلمات المقطعة أو المدمجة خطأ (مثلاً "الم سلسل" → "المسلسل")
3. صحح التواريخ والأرقام إذا كانت واضحة
4. حافظ على تنسيق النص الأصلي (السطور، الفقرات، المسافات بين الكلمات)
5. إذا في سطر مش مفهوم، اتركه زي ما هو بالضبط
6. لا تحذف أي حرف أو كلمة أو سطر - حتى لو شكله غريب

أخرج النص المصحح فقط بدون أي تعليقات.`

  : `You are a professional OCR corrector.
GOLDEN RULE: NEVER delete any text — no matter what!

Instructions:
1. Fix clearly wrong/flipped letters based on word context
2. Fix words that were incorrectly split or merged
3. Fix obvious dates and numbers
4. Preserve original formatting (lines, paragraphs, spacing)
5. If a line is unclear, leave it exactly as-is
6. Do NOT delete any character, word, or line

Output the corrected text only, no commentary.`;

  const userPrompt = language === "arabic"
    ? `صحح النص التالي (لا تحذف أي شيء):\n${text}`
    : `Fix this OCR text (do NOT delete anything):\n${text}`;

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "llama-3.1-8b-instant",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3,
      max_tokens: 1000
    })
  });

  const data = await response.json();
  return data.choices?.[0]?.message?.content || text;
};

const imageUrlToBase64 = async (imageUrl: string): Promise<{ base64: string; mimeType: string }> => {
  const response = await fetch(imageUrl);
  const blob = await response.blob();
  const mimeType = blob.type || "image/png";
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string).split(",")[1];
      resolve({ base64, mimeType });
    };
    reader.readAsDataURL(blob);
  });
};

const extractTextWithGemini = async (imageUrl: string, apiUrl: string, apiKey: string): Promise<string> => {
  const { base64, mimeType } = await imageUrlToBase64(imageUrl);

  const response = await fetch(`${apiUrl}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: "استخرج كل النص الموجود في هذه الصورة بالضبط كما هو. لا تضف أي كلام من عندك. أعد النص فقط." },
          { inline_data: { mime_type: mimeType, data: base64 } }
        ]
      }]
    })
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
};

interface ArticlesManagerProps {
  entityId: string;
  entityType: "movie" | "artist";
  articles: Article[];
  entityName: string;
}

const ArticlesManager = ({ entityId, entityType, articles, entityName }: ArticlesManagerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newImageUrl, setNewImageUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isCorrecting, setIsCorrecting] = useState(false);
  const [extractedText, setExtractedText] = useState("");
  const [showExtractedDialog, setShowExtractedDialog] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [editSource, setEditSource] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editImageUrl, setEditImageUrl] = useState("");
  const [correctWithAI, setCorrectWithAI] = useState(true);
  const queryClient = useQueryClient();
  const { data: siteContentData } = useSiteContent();
  const siteContentMap = siteContentData?.map;

  const resetForm = () => {
    setNewTitle("");
    setNewContent("");
    setNewSource("");
    setNewDate("");
    setNewImageUrl("");
  };

  const handleExtractText = async () => {
    if (!newImageUrl) {
      toast.error("يرجى رفع صورة أولاً");
      return;
    }

    setIsExtracting(true);
    try {
      const ocrUrl = siteContentMap?.["api_url_ocr"];
      const ocrKey = siteContentMap?.["api_key_ocr"];
      let text = "";

      if (ocrUrl && ocrKey) {
        // Use configured API (Gemini) for OCR
        toast.info("جاري استخراج النص بواسطة Gemini...");
        text = await extractTextWithGemini(newImageUrl, ocrUrl, ocrKey);
      } else {
        // Fallback to Tesseract.js
        toast.info("جاري تحسين الصورة...");
        const processedImage = await preprocessImage(newImageUrl);
        toast.info("جاري استخراج النص...");
        const result = await Tesseract.recognize(processedImage, "ara+eng", {
          logger: (m) => console.log(m),
        });
        text = result.data.text.trim();
      }

      if (!text) {
        toast.error("لم يتم العثور على نص في الصورة");
        setIsExtracting(false);
        return;
      }

      // Step 3: Correct with AI if enabled
      if (correctWithAI) {
        setIsExtracting(false);
        setIsCorrecting(true);
        toast.info("جاري تصحيح النص بالذكاء الاصطناعي...");
        
        const isArabic = /[\u0600-\u06FF]/.test(text);
        text = await correctTextWithAI(text, isArabic ? "arabic" : "english");
        
        setIsCorrecting(false);
        setIsExtracting(true);
      }

      setExtractedText(text);
      setShowExtractedDialog(true);
      toast.success("تم استخراج وتصحيح النص بنجاح");
    } catch (error) {
      console.error("OCR error:", error);
      toast.error("حدث خطأ أثناء استخراج النص");
    } finally {
      setIsExtracting(false);
      setIsCorrecting(false);
    }
  };

  const handleApplyExtractedText = () => {
    if (showEditDialog) {
      setEditContent(extractedText);
    } else {
      setNewContent(extractedText);
    }
    setShowExtractedDialog(false);
    toast.success("تم تطبيق النص على محتوى المقال");
  };

  const handleAddArticle = async () => {
    if (!newTitle.trim()) {
      toast.error("الرجاء إدخال عنوان المقال");
      return;
    }

    setIsLoading(true);
    try {
      let error;
      if (entityType === "movie") {
        const result = await supabase
          .from("movie_articles")
          .insert({
            movie_id: entityId,
            title: newTitle.trim(),
            content: newContent.trim() || null,
            source: newSource.trim() || null,
            published_date: newDate || null,
            image_url: newImageUrl || null,
          });
        error = result.error;
      } else {
        const result = await supabase
          .from("artist_articles")
          .insert({
            artist_id: entityId,
            title: newTitle.trim(),
            content: newContent.trim() || null,
            source: newSource.trim() || null,
            published_date: newDate || null,
            image_url: newImageUrl || null,
          });
        error = result.error;
      }

      if (error) throw error;

      toast.success("تمت إضافة المقال بنجاح");
      resetForm();
      queryClient.invalidateQueries({ queryKey: [entityType === "movie" ? "movies" : "artists"] });
      queryClient.invalidateQueries({ queryKey: [entityType, entityId] });
    } catch (error) {
      console.error("Error adding article:", error);
      toast.error("حدث خطأ أثناء إضافة المقال");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteArticle = async (articleId: string) => {
    if (!confirm("هل أنت متأكد من حذف هذا المقال؟")) return;

    setIsLoading(true);
    try {
      let error;
      if (entityType === "movie") {
        const result = await supabase.from("movie_articles").delete().eq("id", articleId);
        error = result.error;
      } else {
        const result = await supabase.from("artist_articles").delete().eq("id", articleId);
        error = result.error;
      }

      if (error) throw error;

      toast.success("تم حذف المقال بنجاح");
      queryClient.invalidateQueries({ queryKey: [entityType === "movie" ? "movies" : "artists"] });
      queryClient.invalidateQueries({ queryKey: [entityType, entityId] });
    } catch (error) {
      console.error("Error deleting article:", error);
      toast.error("حدث خطأ أثناء حذف المقال");
    } finally {
      setIsLoading(false);
    }
  };

  const openEditDialog = (article: Article) => {
    setEditingArticle(article);
    setEditTitle(article.title);
    setEditContent(article.content || "");
    setEditSource(article.source || "");
    setEditDate(article.published_date || "");
    setEditImageUrl(article.image_url || "");
    setShowEditDialog(true);
  };

  const handleUpdateArticle = async () => {
    if (!editingArticle || !editTitle.trim()) {
      toast.error("الرجاء إدخال عنوان المقال");
      return;
    }

    setIsLoading(true);
    try {
      let error;
      const updateData = {
        title: editTitle.trim(),
        content: editContent.trim() || null,
        source: editSource.trim() || null,
        published_date: editDate || null,
        image_url: editImageUrl || null,
      };

      if (entityType === "movie") {
        const result = await supabase
          .from("movie_articles")
          .update(updateData)
          .eq("id", editingArticle.id);
        error = result.error;
      } else {
        const result = await supabase
          .from("artist_articles")
          .update(updateData)
          .eq("id", editingArticle.id);
        error = result.error;
      }

      if (error) throw error;

      toast.success("تم تحديث المقال بنجاح");
      setShowEditDialog(false);
      setEditingArticle(null);
      queryClient.invalidateQueries({ queryKey: [entityType === "movie" ? "movies" : "artists"] });
      queryClient.invalidateQueries({ queryKey: [entityType, entityId] });
    } catch (error) {
      console.error("Error updating article:", error);
      toast.error("حدث خطأ أثناء تحديث المقال");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExtractTextForEdit = async () => {
    if (!editImageUrl) {
      toast.error("يرجى رفع صورة أولاً");
      return;
    }

    setIsExtracting(true);
    try {
      const ocrUrl = siteContentMap?.["api_url_ocr"];
      const ocrKey = siteContentMap?.["api_key_ocr"];
      let text = "";

      if (ocrUrl && ocrKey) {
        toast.info("جاري استخراج النص بواسطة Gemini...");
        text = await extractTextWithGemini(editImageUrl, ocrUrl, ocrKey);
      } else {
        const processedImage = await preprocessImage(editImageUrl);
        const result = await Tesseract.recognize(processedImage, "ara+eng", {
          logger: (m) => console.log(m),
        });
        text = result.data.text.trim();
      }

      if (!text) {
        toast.error("لم يتم العثور على نص في الصورة");
        setIsExtracting(false);
        return;
      }

      if (correctWithAI) {
        setIsExtracting(false);
        setIsCorrecting(true);
        
        const isArabic = /[\u0600-\u06FF]/.test(text);
        text = await correctTextWithAI(text, isArabic ? "arabic" : "english");
        
        setIsCorrecting(false);
        setIsExtracting(true);
      }

      setExtractedText(text);
      setShowExtractedDialog(true);
    } catch (error) {
      console.error("OCR error:", error);
      toast.error("حدث خطأ أثناء استخراج النص");
    } finally {
      setIsExtracting(false);
      setIsCorrecting(false);
    }
  };

  const handleApplyExtractedTextToEdit = () => {
    setEditContent(extractedText);
    setShowExtractedDialog(false);
    toast.success("تم تطبيق النص على محتوى المقال");
  };

  return (
    <>
    {/* Extracted Text Edit Dialog */}
    <Dialog open={showExtractedDialog} onOpenChange={setShowExtractedDialog}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wand2 className="h-5 w-5" />
            تعديل النص المستخرج
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            يمكنك تعديل النص المستخرج قبل تطبيقه على محتوى المقال
          </p>
          <Textarea
            value={extractedText}
            onChange={(e) => setExtractedText(e.target.value)}
            rows={12}
            className="text-right"
            style={{ direction: 'rtl' }}
            placeholder="النص المستخرج..."
          />
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowExtractedDialog(false)}>
              إلغاء
            </Button>
            <Button onClick={handleApplyExtractedText}>
              تطبيق النص
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {/* Edit Article Dialog */}
    <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5" />
            تعديل المقال
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="editTitle">عنوان المقال *</Label>
            <Input
              id="editTitle"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="عنوان المقال"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="editSource">المصدر</Label>
              <Input
                id="editSource"
                value={editSource}
                onChange={(e) => setEditSource(e.target.value)}
                placeholder="اسم المصدر أو الرابط"
                dir="ltr"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="editDate">تاريخ النشر</Label>
              <Input
                id="editDate"
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>صورة المقال</Label>
            <ImageUploader
              onUpload={(url) => setEditImageUrl(url)}
              currentImage={editImageUrl}
              folder={`articles/${entityType}s`}
            />
            {editImageUrl && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleExtractTextForEdit}
                disabled={isExtracting}
                className="mt-2"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                    جاري استخراج النص...
                  </>
                ) : (
                  <>
                    <Wand2 className="ml-2 h-4 w-4" />
                    استخراج النص من الصورة (OCR)
                  </>
                )}
              </Button>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="editContent">محتوى المقال</Label>
            <Textarea
              id="editContent"
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              placeholder="نص المقال..."
              rows={8}
              className="text-right"
              style={{ direction: 'rtl' }}
            />
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowEditDialog(false)}>
              إلغاء
            </Button>
            <Button onClick={handleUpdateArticle} disabled={isLoading || !editTitle.trim()}>
              {isLoading ? (
                <>
                  <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                  جاري الحفظ...
                </>
              ) : (
                "حفظ التعديلات"
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1">
          <FileText className="h-4 w-4" />
          <span className="hidden sm:inline">مقالات ({articles?.length || 0})</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            إدارة مقالات: {entityName}
          </DialogTitle>
        </DialogHeader>

        {/* Add New Article Form */}
        <div className="space-y-4 p-4 border rounded-lg bg-muted/30">
          <h4 className="font-semibold">إضافة مقال جديد</h4>
          
          <div className="space-y-2">
            <Label htmlFor="articleTitle">عنوان المقال *</Label>
            <Input
              id="articleTitle"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="عنوان المقال"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="articleSource">المصدر</Label>
              <Input
                id="articleSource"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                placeholder="اسم المصدر أو الرابط"
                dir="ltr"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="articleDate">تاريخ النشر</Label>
              <Input
                id="articleDate"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>صورة المقال</Label>
            <ImageUploader
              onUpload={(url) => setNewImageUrl(url)}
              currentImage={newImageUrl}
              folder={`articles/${entityType}s`}
            />
            {newImageUrl && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleExtractText}
                disabled={isExtracting}
                className="mt-2"
              >
                {isExtracting ? (
                  <>
                    <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                    جاري استخراج النص...
                  </>
                ) : (
                  <>
                    <Wand2 className="ml-2 h-4 w-4" />
                    استخراج النص من الصورة (OCR)
                  </>
                )}
              </Button>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="articleContent">محتوى المقال</Label>
            <Textarea
              id="articleContent"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="نص المقال... (يمكنك استخراج النص تلقائياً من صورة المقال)"
              rows={6}
            />
          </div>

          <Button onClick={handleAddArticle} disabled={isLoading || !newTitle.trim()}>
            <Plus className="ml-2 h-4 w-4" />
            إضافة المقال
          </Button>
        </div>

        {/* Articles List */}
        <div className="space-y-4">
          <h4 className="font-semibold">المقالات الحالية ({articles?.length || 0})</h4>
          {articles && articles.length > 0 ? (
            <div className="space-y-3">
              {articles.map((article) => (
                <div key={article.id} className="flex gap-4 p-4 border rounded-lg bg-card">
                  {article.image_url && (
                    <img
                      src={article.image_url}
                      alt={article.title}
                      className="w-24 h-24 object-cover rounded"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "/placeholder.svg";
                      }}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <h5 className="font-semibold truncate">{article.title}</h5>
                    {article.content && (
                      <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                        {article.content}
                      </p>
                    )}
                    <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                      {article.source && (
                        <span className="flex items-center gap-1">
                          <ExternalLink className="h-3 w-3" />
                          {article.source}
                        </span>
                      )}
                      {article.published_date && (
                        <span>{new Date(article.published_date).toLocaleDateString("ar-EG")}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openEditDialog(article)}
                      disabled={isLoading}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleDeleteArticle(article.id)}
                      disabled={isLoading}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground border rounded-lg">
              <FileText className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>لا توجد مقالات بعد</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default ArticlesManager;
