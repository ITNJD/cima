import { useState, useCallback, useRef, useEffect } from "react";
import { Mic, MicOff, MessageCircle, X, Send, Bot, User, Loader2, Volume2, Settings, Search, Globe, Database } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useSiteContent, useUpdateContent, useCreateContent } from "@/hooks/useSiteContent";
import { useIsAdmin } from "@/hooks/useUserRole";
import { supabase } from "@/integrations/supabase/client";
import { searchChatContext } from "@/hooks/useChatSearch";

// Type declarations for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

type Message = {
  role: "user" | "assistant";
  content: string;
  sources?: { label: string; type: string }[];
};

const CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY;
const DEFAULT_API_KEY = GROQ_API_KEY || "";

const STAGES = {
  SEARCHING: "جاري البحث في قاعدة البيانات...",
  SEARCHING_WEB: "جاري البحث على الإنترنت...",
  THINKING: "جاري التفكير...",
};

const VoiceAssistant = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [searchStage, setSearchStage] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const { toast } = useToast();
  const { data: siteContent } = useSiteContent();
  const updateContent = useUpdateContent();
  const createContent = useCreateContent();
  const { isAdmin } = useIsAdmin();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (siteContent?.list) {
      const apiKeySetting = siteContent.list.find((item) => item.content_key === "api_key_groq") || siteContent.list.find((item) => item.content_key === "api_key_openrouter");
      const envKey = apiKeySetting?.content_value || DEFAULT_API_KEY;
      if (envKey) setApiKey(envKey);
    }
  }, [siteContent]);

  const saveApiKey = async (newKey: string) => {
    if (!isAdmin) {
      toast({ title: "خطأ", description: "هذه الميزة للمشرفين فقط", variant: "destructive" });
      return;
    }

    if (!newKey.trim()) {
      toast({ title: "خطأ", description: "الرجاء إدخال المفتاح", variant: "destructive" });
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast({ title: "خطأ", description: "يجب تسجيل الدخول أولاً", variant: "destructive" });
        return;
      }

      const { error: checkError } = await supabase
        .from("site_content")
        .select("id")
        .eq("content_key", "api_key_gemini")
        .single();

      if (checkError && checkError.code !== "PGRST116") {
        throw checkError;
      }

      if (checkError?.code === "PGRST116") {
        createContent.mutate({
          key: "api_key_gemini",
          value: newKey,
          description: "Gemini API Key للمساعد السينمائي",
        });
      } else {
        updateContent.mutate({ key: "api_key_gemini", value: newKey });
      }

      setApiKey(newKey);
      setShowSettings(false);
      toast({ title: "تم", description: "تم حفظ المفتاح بنجاح" });
    } catch (e) {
      console.error("Save key error:", e);
      toast({ title: "خطأ", description: "فشل في حفظ المفتاح", variant: "destructive" });
    }
  };

  const speak = (text: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "ar-SA";
      utterance.rate = 1;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    }
  };

  const stopSpeaking = () => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const streamChat = async (userMessage: string) => {
    const userMsg: Message = { role: "user", content: userMessage };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    let assistantContent = "";
    let usedSources: { label: string; type: string }[] = [];

    try {
      if (!apiKey) {
        throw new Error("API_KEY غير موجود");
      }

      setSearchStage(STAGES.SEARCHING);

      const searchResult = await searchChatContext(userMessage);

      if (searchResult.results.length > 0) {
        usedSources = searchResult.results.map((r) => ({
          label: r.source,
          type: r.type,
        }));
      }

      if (searchResult.source === "none") {
        setSearchStage(STAGES.THINKING);
      } else {
        setSearchStage(STAGES.THINKING);
      }

      const contextText = searchResult.contextText;

      const systemPrompt = `أنت مساعد ذكي متخصص في السينما العربية.

قواعد صارمة يجب اتباعها:
1. استخدم ONLY المعلومات الموجودة في "السياق" بالأسفل
2. إذا كان السياق لا يحتوي على معلومات كافية للإجابة، قل "لا توجد معلومات كافية لدي للإجابة على هذا السؤال" بصراحة
3. لا تخترع أو تختلق أي معلومات عن الأفلام أو الفنانين أو المخرجين
4. لا تضف تفاصيل من عندك مثل سنوات الإنتاج، أسماء الممثلين، أو قصص الأفلام
5. إذا سألك المستخدم عن شيء خارج نطاق السينما العربية، اعتذر بلطف
6. اذكر المصدر في إجابتك (مثلاً "حسب قاعدة بيانات الموقع" أو "حسب ويكيبيديا")

تذكر: التخريف ممنوع تماماً. قل "لا أعرف" بدلاً من اختلاق المعلومات.

${
  contextText
    ? `السياق المتاح:\n\n${contextText}`
    : "لا يوجد سياق متاح. أجب فقط إذا كان لديك معرفة مؤكدة بالمعلومة، وإلا فقل أنك لا تملك المعلومات."
}`;

      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          messages: [
            { role: "system", content: systemPrompt },
            ...messages,
            userMsg,
          ],
          stream: true,
        }),
      });

      if (!resp.ok) {
        const errorData = await resp.json();
        throw new Error(errorData.error?.message || "فشل في الاتصال");
      }

      const reader = resp.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      if (!reader) throw new Error("No reader");

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "",
          sources: usedSources.length > 0 ? usedSources : undefined,
        },
      ]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        let newlineIndex: number;
        while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, newlineIndex);
          buffer = buffer.slice(newlineIndex + 1);

          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (line.startsWith(":") || line.trim() === "") continue;
          if (!line.startsWith("data: ")) continue;

          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;

          try {
            const parsed = JSON.parse(jsonStr);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) {
              assistantContent += content;
              setMessages((prev) => {
                const newMsgs = [...prev];
                newMsgs[newMsgs.length - 1] = {
                  role: "assistant",
                  content: assistantContent,
                  sources: usedSources.length > 0 ? usedSources : undefined,
                };
                return newMsgs;
              });
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }

      if (assistantContent) {
        speak(assistantContent);
      }
    } catch (error) {
      console.error("Chat error:", error);
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "فشل في الاتصال",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      setSearchStage("");
    }
  };

  const startListening = useCallback(() => {
    if (!("webkitSpeechRecognition" in window) && !("SpeechRecognition" in window)) {
      toast({
        title: "غير مدعوم",
        description: "المتصفح لا يدعم التعرف على الصوت",
        variant: "destructive",
      });
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.lang = "ar-SA";
    recognitionRef.current.continuous = false;
    recognitionRef.current.interimResults = false;

    recognitionRef.current.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInputText(transcript);
      streamChat(transcript);
    };

    recognitionRef.current.onerror = (event) => {
      console.error("Speech recognition error:", event.error);
      setIsListening(false);
    };

    recognitionRef.current.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current.start();
    setIsListening(true);
  }, [messages, toast]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || isLoading) return;
    const text = inputText;
    setInputText("");
    streamChat(text);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={() => setIsOpen(true)}
        className={`fixed bottom-6 left-6 z-50 w-14 h-14 rounded-full bg-gradient-to-br from-gold to-gold-dark shadow-lg flex items-center justify-center transition-all hover:scale-110 ${
          isOpen ? "hidden" : ""
        }`}
      >
        <Bot className="w-7 h-7 text-background" />
        <span className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full border-2 border-background animate-pulse" />
      </button>

      {/* Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-6 left-6 z-50 w-96 max-w-[calc(100vw-3rem)] bg-card border border-gold/30 rounded-2xl shadow-2xl overflow-hidden animate-scale-in">
          {/* Header */}
          <div className="bg-gradient-to-r from-gold/20 to-gold/10 p-4 flex items-center justify-between border-b border-gold/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gold/20 flex items-center justify-center">
                <Bot className="w-5 h-5 text-gold" />
              </div>
              <div>
                <h3 className="font-bold text-foreground">المساعد السينمائي</h3>
                <p className="text-xs text-muted-foreground">اسألني عن السينما العربية</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  onClick={() => setShowSettings(!showSettings)}
                  className="w-8 h-8 rounded-full hover:bg-gold/20 flex items-center justify-center transition-colors"
                >
                  <Settings className="w-5 h-5 text-muted-foreground" />
                </button>
              )}
              <button
                onClick={() => {
                  setIsOpen(false);
                  stopSpeaking();
                }}
                className="w-8 h-8 rounded-full hover:bg-gold/20 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5 text-muted-foreground" />
              </button>
            </div>
          </div>

          {/* Settings Panel - Admin Only */}
          {isAdmin && showSettings && (
            <div className="p-4 border-b border-gold/20 bg-gold/5">
              <p className="text-sm text-muted-foreground mb-2">إعدادت Gemini API Key</p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="أدخل مفتاح Gemini API..."
                  className="flex-1 bg-secondary border border-gold/20 rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-gold"
                />
                <button
                  onClick={() => saveApiKey(apiKey)}
                  className="px-4 py-2 bg-gold text-background rounded-lg text-sm font-medium hover:bg-gold-light transition-colors"
                >
                  حفظ
                </button>
              </div>
            </div>
          )}

          {/* Messages */}
          {!showSettings && (
          <div className="h-80 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground py-8">
                <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>مرحباً! اسألني أي سؤال عن السينما العربية</p>
              </div>
            )}
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 ${
                  msg.role === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                    msg.role === "user" ? "bg-gold/20" : "bg-secondary"
                  }`}
                >
                  {msg.role === "user" ? (
                    <User className="w-4 h-4 text-gold" />
                  ) : (
                    <Bot className="w-4 h-4 text-gold" />
                  )}
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2 ${
                    msg.role === "user"
                      ? "bg-gold text-background rounded-tr-sm"
                      : "bg-secondary text-foreground rounded-tl-sm"
                  }`}
                >
                  <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gold/10">
                      {msg.sources.map((src, si) => (
                        <span
                          key={si}
                          className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-gold/10 text-gold-dark"
                        >
                          {src.type === "movie" || src.type === "artist" ? (
                            <Database className="w-2.5 h-2.5" />
                          ) : (
                            <Globe className="w-2.5 h-2.5" />
                          )}
                          {src.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
                  <Bot className="w-4 h-4 text-gold" />
                </div>
                <div className="bg-secondary rounded-2xl rounded-tl-sm px-4 py-2">
                  {searchStage ? (
                    <div className="flex items-center gap-2">
                      <Search className="w-4 h-4 text-gold animate-pulse" />
                      <span className="text-xs text-muted-foreground">{searchStage}</span>
                    </div>
                  ) : (
                    <Loader2 className="w-4 h-4 animate-spin text-gold" />
                  )}
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          )}

          {/* Input */}
          <div className="p-4 border-t border-gold/20">
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <button
                type="button"
                onClick={isListening ? stopListening : startListening}
                disabled={isLoading}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                  isListening
                    ? "bg-destructive text-destructive-foreground animate-pulse"
                    : "bg-secondary hover:bg-gold/20 text-gold"
                }`}
              >
                {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="w-10 h-10 rounded-full bg-gold/20 flex items-center justify-center animate-pulse"
                >
                  <Volume2 className="w-5 h-5 text-gold" />
                </button>
              )}

              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="اكتب سؤالك هنا..."
                disabled={isLoading}
                className="flex-1 bg-secondary border border-gold/20 rounded-full px-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-gold transition-colors"
              />

              <button
                type="submit"
                disabled={!inputText.trim() || isLoading}
                className="w-10 h-10 rounded-full bg-gold text-background flex items-center justify-center hover:bg-gold-light transition-colors disabled:opacity-50"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default VoiceAssistant;
