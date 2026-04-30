import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const AUTHORIZED_EMAIL = "michaelmounir396@gmail.com";
const MAX_RETRY_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 1500;
const MAX_RETRY_DELAY_MS = 10000;

const SYSTEM_PROMPT = `أنت خبير في استخراج النصوص من الصور (OCR) وتصحيح الأخطاء اللغوية العربية.

مهمتك:
1. استخراج كل النص الموجود في الصورة بدقة عالية
2. تصحيح أي أخطاء إملائية أو نحوية في النص المستخرج
3. الحفاظ على التنسيق الأصلي للنص (فقرات، عناوين)
4. إذا لم تجد نصاً في الصورة، أرجع رسالة توضح ذلك

أرجع النص المستخرج والمصحح فقط، بدون أي شرح إضافي.`;

const USER_PROMPT = "استخرج النص العربي من هذه الصورة وصححه لغوياً:";

class HttpError extends Error {
  status: number;
  retryAfterMs?: number;

  constructor(status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function parseRetryAfterMs(headers: Headers, errorText = ""): number | undefined {
  const retryAfterHeader = headers.get("retry-after");

  if (retryAfterHeader) {
    const retryAfterSeconds = Number(retryAfterHeader);
    if (Number.isFinite(retryAfterSeconds)) {
      return Math.max(retryAfterSeconds * 1000, 0);
    }

    const retryDate = Date.parse(retryAfterHeader);
    if (!Number.isNaN(retryDate)) {
      return Math.max(retryDate - Date.now(), 0);
    }
  }

  const match = errorText.match(/retry(?: in)?\s+([\d.]+)s/i) || errorText.match(/"retryDelay"\s*:\s*"([\d.]+)s"/i);
  if (!match) {
    return undefined;
  }

  const retryAfterSeconds = Number(match[1]);
  return Number.isFinite(retryAfterSeconds) ? Math.max(retryAfterSeconds * 1000, 0) : undefined;
}

function getRetryDelayMs(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs && retryAfterMs > 0) {
    return Math.min(retryAfterMs, MAX_RETRY_DELAY_MS);
  }

  return Math.min(DEFAULT_RETRY_DELAY_MS * 2 ** (attempt - 1), MAX_RETRY_DELAY_MS);
}

function fetchImageAsBase64(imageUrl: string): Promise<{ base64: string; mimeType: string }> {
  return new Promise(async (resolve, reject) => {
    const response = await fetch(imageUrl);
    if (!response.ok) {
      reject(new Error("فشل في تحميل الصورة"));
      return;
    }

    const buffer = await response.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
    const mimeType = response.headers.get("content-type") || "image/png";

    resolve({ base64, mimeType });
  });
}

async function callGroqOCR(apiUrl: string, apiKey: string, imageUrl: string): Promise<string> {
  if (!apiKey) {
    throw new Error("لم يتم تكوين مفتاح Groq");
  }

  const { base64, mimeType } = await fetchImageAsBase64(imageUrl);

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "llama-3.2-11b-vision-preview",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: USER_PROMPT },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("Groq OCR error:", response.status, errorText);

    if (response.status === 429) {
      throw new HttpError(429, "تم تجاوز حد الطلبات، يرجى المحاولة لاحقاً", parseRetryAfterMs(response.headers, errorText));
    }

    throw new Error(`Groq error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || "";
}

async function callOcrSpace(apiUrl: string, apiKey: string, imageUrl: string): Promise<string> {
  if (!apiKey) {
    throw new Error("لم يتم تكوين مفتاح OCR.space");
  }

  const endpoint = apiUrl || "https://api.ocr.space/parse/image";
  const formData = new FormData();
  formData.append("url", imageUrl);
  formData.append("language", "ara");
  formData.append("isOverlayRequired", "false");
  formData.append("OCREngine", "2");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { apikey: apiKey },
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error("OCR.space error:", response.status, errorText);

    if (response.status === 429) {
      throw new HttpError(429, "تم تجاوز حد الطلبات، يرجى المحاولة لاحقاً", parseRetryAfterMs(response.headers, errorText));
    }

    throw new Error(`OCR.space error: ${response.status} - ${errorText}`);
  }

  const data = await response.json();
  if (data.IsErroredOnProcessing) {
    throw new Error(data.ErrorMessage?.[0] || "OCR.space processing error");
  }

  return data.ParsedResults?.map((result: any) => result.ParsedText).join("\n") || "";
}

function isRateLimitError(error: unknown): error is HttpError {
  return error instanceof HttpError && error.status === 429;
}

async function withRateLimitRetry<T>(provider: string, callback: () => Promise<T>, maxAttempts = MAX_RETRY_ATTEMPTS): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await callback();
    } catch (error) {
      if (!isRateLimitError(error) || attempt === maxAttempts) {
        throw error;
      }

      const delay = getRetryDelayMs(attempt, error.retryAfterMs);
      console.warn(`Rate limit from ${provider}; retrying in ${delay}ms (attempt ${attempt}/${maxAttempts})`);
      await sleep(delay);
    }
  }

  throw new Error("OCR retry attempts exceeded");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "يجب تسجيل الدخول أولاً" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "جلسة غير صالحة، يرجى تسجيل الدخول مجدداً" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (user.email !== AUTHORIZED_EMAIL) {
      return new Response(JSON.stringify({ error: "غير مصرح لك باستخدام هذه الخاصية" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { imageUrl } = await req.json();
    if (!imageUrl || typeof imageUrl !== "string") {
      return new Response(JSON.stringify({ error: "Image URL is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: apiSettings } = await adminClient
      .from("site_content")
      .select("content_key, content_value")
      .in("content_key", ["api_key_groq", "api_key_ocr"]);

    const settingsMap: Record<string, string> = {};
    apiSettings?.forEach((setting: any) => {
      settingsMap[setting.content_key] = setting.content_value;
    });

    const groqKey = settingsMap["api_key_groq"];
    const ocrKey = settingsMap["api_key_ocr"];
    const apiKey = groqKey || ocrKey;
    const apiUrl = "https://api.groq.com/openai/v1/chat/completions";

    console.log(`OCR request: user=${user.email}, image=${imageUrl}, hasKey=${!!apiKey}, key=${apiKey?.slice(0,10)}...`);

    let extractedText = "";

    if (apiKey) {
      try {
        console.log("Calling Groq OCR...");
        extractedText = await withRateLimitRetry("groq", () => callGroqOCR(apiUrl, apiKey, imageUrl));
        console.log("Groq OCR success:", extractedText?.slice(0, 50));
      } catch (error) {
        console.error("Groq OCR error:", error);
        if (ocrKey && !isRateLimitError(error)) {
          try {
            console.log("Falling back to OCR.space...");
            extractedText = await withRateLimitRetry("ocrspace", () => callOcrSpace("", ocrKey, imageUrl));
          } catch (e) {
            console.error("OCR.space error:", e);
            throw error;
          }
        } else {
          throw error;
        }
      }
    } else {
      throw new Error("لم يتم تكوين مفتاح API للـ OCR");
    }

    console.log(`Text extracted successfully`);

    return new Response(JSON.stringify({ success: true, text: extractedText }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("OCR error:", error);

    if (error instanceof HttpError) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: error.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Failed to extract text",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});