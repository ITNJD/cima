import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface SearchResult {
  type: string;
  title: string;
  content: string;
  source: string;
}

async function searchDatabase(supabase: any, query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = [];
  const searchTerm = `%${query}%`;

  const [moviesRes, artistsRes] = await Promise.allSettled([
    supabase
      .from("movies")
      .select("*")
      .or(`title.ilike.${searchTerm},director.ilike.${searchTerm},synopsis.ilike.${searchTerm}`)
      .limit(5),
    supabase
      .from("artists")
      .select("*")
      .or(`name.ilike.${searchTerm},biography.ilike.${searchTerm}`)
      .limit(5),
  ]);

  if (moviesRes.status === "fulfilled" && moviesRes.value.data?.length) {
    for (const m of moviesRes.value.data) {
      results.push({
        type: "movie",
        title: m.title,
        content: `فيلم: ${m.title} (${m.year})\nالمخرج: ${m.director || "غير معروف"}\nالتصنيف: ${m.genre?.join("، ") || "غير محدد"}\nالتقييم: ${m.rating ? `${m.rating}/10` : "غير محدد"}\nالمدة: ${m.duration ? `${m.duration} دقيقة` : "غير محدد"}\nالملخص: ${m.synopsis || "لا يوجد ملخص"}`,
        source: "قاعدة بيانات الموقع",
      });
    }
  }

  if (artistsRes.status === "fulfilled" && artistsRes.value.data?.length) {
    for (const a of artistsRes.value.data) {
      results.push({
        type: "artist",
        title: a.name,
        content: `فنان: ${a.name}\nالأدوار: ${a.role?.join("، ") || "غير محدد"}\nسنة الميلاد: ${a.birth_year || "غير معروفة"}\nسنة الوفاة: ${a.death_year || "لا يزال على قيد الحياة"}\nالسيرة: ${a.biography || "لا توجد سيرة ذاتية"}`,
        source: "قاعدة بيانات الموقع",
      });
    }
  }

  return results;
}

async function searchWikipedia(query: string): Promise<SearchResult[]> {
  try {
    const lang = /[\u0600-\u06FF]/.test(query) ? "ar" : "en";
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query)}`;

    const res = await fetch(url, {
      headers: { "User-Agent": "CimaApp/1.0" },
    });

    if (!res.ok) {
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=2`;
      const searchRes = await fetch(searchUrl, {
        headers: { "User-Agent": "CimaApp/1.0" },
      });
      const searchData = await searchRes.json();
      const pages = searchData?.query?.search || [];

      const results: SearchResult[] = [];
      for (const page of pages.slice(0, 1)) {
        const pageRes = await fetch(
          `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page.title)}`,
          { headers: { "User-Agent": "CimaApp/1.0" } }
        );
        if (pageRes.ok) {
          const pageData = await pageRes.json();
          results.push({
            type: "web",
            title: pageData.title || page.title,
            content: pageData.extract || "لا يوجد ملخص",
            source: lang === "ar" ? "ويكيبيديا" : "Wikipedia",
          });
        }
      }
      return results;
    }

    const data = await res.json();
    if (data.extract) {
      return [{
        type: "web",
        title: data.title,
        content: data.extract,
        source: lang === "ar" ? "ويكيبيديا" : "Wikipedia",
      }];
    }

    return [];
  } catch {
    return [];
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages } = await req.json();
    const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
    
    if (!GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is not configured");
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
    const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    let contextText = "";

    if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY);

      const lastUserMsg = [...messages].reverse().find((m: any) => m.role === "user");
      const query = lastUserMsg?.content || "";

      if (query) {
        const dbResults = await searchDatabase(supabase, query);

        if (dbResults.length > 0) {
          contextText = dbResults
            .map((r, i) => `[مصدر ${i + 1} - ${r.source}]\n${r.content}`)
            .join("\n\n");
        } else {
          const webResults = await searchWikipedia(query);
          if (webResults.length > 0) {
            contextText = webResults
              .map((r, i) => `[مصدر ${i + 1} - ${r.source}]\n${r.content}`)
              .join("\n\n");
          }
        }
      }
    }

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

    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GEMINI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gemini-2.0-flash",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "تم تجاوز حد الطلبات، يرجى المحاولة لاحقاً" }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const t = await response.text();
      console.error("Gemini API error:", response.status, t);
      return new Response(JSON.stringify({ error: "خطأ في الخدمة" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (e) {
    console.error("chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "خطأ غير معروف" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
