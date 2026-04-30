import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Save, Globe, FileText, ImageIcon, User } from "lucide-react";
import { useSiteContent, useUpdateContent, useCreateContent } from "@/hooks/useSiteContent";
import ImageUploader from "./ImageUploader";
import { toast } from "sonner";

interface SiteSettings {
  site_title: string;
  site_description: string;
  site_author: string;
  og_title: string;
  og_description: string;
  twitter_site: string;
  favicon_url: string;
}

const SiteSettingsManager = () => {
  const { data } = useSiteContent();
  const updateContent = useUpdateContent();
  const createContent = useCreateContent();

  const [settings, setSettings] = useState<SiteSettings>({
    site_title: "",
    site_description: "",
    site_author: "",
    og_title: "",
    og_description: "",
    twitter_site: "",
    favicon_url: "",
  });

  const [editingField, setEditingField] = useState<string | null>(null);
  const [tempValue, setTempValue] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (data?.map) {
      setSettings({
        site_title: data.map["site_title"] || "Cima App",
        site_description: data.map["site_description"] || "موقع مشاهدة أفلام ومسلسلات",
        site_author: data.map["site_author"] || "Cima App",
        og_title: data.map["og_title"] || "Cima App",
        og_description: data.map["og_description"] || "موقع مشاهدة أفلام ومسلسلات",
        twitter_site: data.map["twitter_site"] || "@CimaApp",
        favicon_url: data.map["favicon_url"] || "",
      });
    }
  }, [data]);

  const saveQuickContent = (key: string, value: string, description: string) => {
    if (data?.map[key] !== undefined) {
      updateContent.mutate({ key, value });
    } else {
      createContent.mutate({ key, value, description });
    }
  };

  const handleEdit = (field: keyof SiteSettings) => {
    setTempValue(settings[field] || "");
    setEditingField(field);
  };

  const handleSave = () => {
    if (!editingField) return;
    setIsSaving(true);

    const fieldConfig: Record<string, { key: string; description: string }> = {
      site_title: { key: "site_title", description: "عنوان الموقع" },
      site_description: { key: "site_description", description: "وصف الموقع" },
      site_author: { key: "site_author", description: "مؤلف الموقع" },
      og_title: { key: "og_title", description: "عنوان Open Graph" },
      og_description: { key: "og_description", description: "وصف Open Graph" },
      twitter_site: { key: "twitter_site", description: "حساب Twitter" },
      favicon_url: { key: "favicon_url", description: "رابط Favicon" },
    };

    const config = fieldConfig[editingField];
    if (config) {
      saveQuickContent(config.key, tempValue, config.description);
    }

    setSettings((prev) => ({ ...prev, [editingField]: tempValue }));
    setEditingField(null);
    setIsSaving(false);
  };

  const handleFaviconUpload = (url: string) => {
    saveQuickContent("favicon_url", url, "رابط Favicon");
    setSettings((prev) => ({ ...prev, favicon_url: url }));
    setEditingField(null);
  };

  const fieldLabels: Record<keyof SiteSettings, { label: string; icon: React.ReactNode }> = {
    site_title: { label: "عنوان الموقع (Title)", icon: <Globe className="h-5 w-5" /> },
    site_description: { label: "وصف الموقع (Meta Description)", icon: <FileText className="h-5 w-5" /> },
    site_author: { label: "مؤلف الموقع (Author)", icon: <User className="h-5 w-5" /> },
    og_title: { label: "عنوان Open Graph", icon: <Globe className="h-5 w-5" /> },
    og_description: { label: "وصف Open Graph", icon: <FileText className="h-5 w-5" /> },
    twitter_site: { label: "حساب Twitter", icon: <User className="h-5 w-5" /> },
    favicon_url: { label: "أيقونة الموقع (Favicon)", icon: <ImageIcon className="h-5 w-5" /> },
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Globe className="h-6 w-6 text-gold" />
        <h2 className="text-2xl font-bold">إعدادات الموقع</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(settings).map(([field, value]) => (
          <Card key={field}>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-lg">
                {fieldLabels[field as keyof SiteSettings].icon}
                {fieldLabels[field as keyof SiteSettings].label}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {editingField === field ? (
                <div className="space-y-3">
                  {field === "favicon_url" ? (
                    <div className="space-y-3">
                      <ImageUploader
                        folder="favicon"
                        onUpload={handleFaviconUpload}
                      />
                      <div className="text-sm text-muted-foreground text-center">أو أدخل رابط الأيقونة</div>
                      <Input
                        value={tempValue}
                        onChange={(e) => setTempValue(e.target.value)}
                        placeholder="https://example.com/favicon.ico"
                        dir="ltr"
                      />
                    </div>
                  ) : (
                    <Input
                      value={tempValue}
                      onChange={(e) => setTempValue(e.target.value)}
                      placeholder={field === "twitter_site" ? "@username" : "القيمة"}
                      dir={field === "twitter_site" ? "ltr" : "rtl"}
                    />
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={handleSave}
                      disabled={isSaving || updateContent.isPending}
                    >
                      <Save className="ml-2 h-4 w-4" />
                      حفظ
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingField(null)}>
                      إلغاء
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  {field === "favicon_url" && value ? (
                    <img src={value} alt="Favicon" className="w-8 h-8 object-contain border rounded" />
                  ) : field === "favicon_url" ? (
                    <p className="text-sm text-muted-foreground">لم يتم تحديد أيقونة</p>
                  ) : (
                    <p className="text-sm text-muted-foreground break-all" dir={field === "twitter_site" ? "ltr" : "rtl"}>
                      {value}
                    </p>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(field as keyof SiteSettings)}
                  >
                    <FileText className="ml-2 h-4 w-4" />
                    تعديل
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-gold/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-gold" />
            معاينة
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="bg-muted p-4 rounded-lg space-y-2 text-sm">
            <p><strong>عنوان الموقع:</strong> {settings.site_title}</p>
            <p><strong>الوصف:</strong> {settings.site_description}</p>
            <p><strong>المؤلف:</strong> {settings.site_author}</p>
            <p><strong>Open Graph Title:</strong> {settings.og_title}</p>
            <p><strong>Open Graph Description:</strong> {settings.og_description}</p>
            <p><strong>Twitter:</strong> {settings.twitter_site}</p>
            <p><strong>Favicon:</strong> {settings.favicon_url || "لم يتم تحديده"}</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default SiteSettingsManager;