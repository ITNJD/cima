import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_RETRY_ATTEMPTS = 5;
const DEFAULT_RETRY_DELAY_MS = 1500;
const MAX_RETRY_DELAY = 10000;

class HttpError extends Error {
  status: number;
  retryAfterMs?: number;
  constructor(status: number, message: string, retryAfterMs?: number) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function parseRetryAfter(headers: Headers, errorText = ""): number | undefined {
  const h = headers.get("retry-after");
  if (h) {
    const n = Number(h);
    if (Number.isFinite(n)) return Math.max(n * 1000, 0);
  }
  const m = errorText.match(/retry.*?(\d+)/i);
  return m ? Number(m[1]) * 1000 : undefined;
}

function retryDelay(attempt: number, ms?: number): number {
  return ms && ms > 0 ? Math.min(ms, MAX_RETRY_DELAY) : Math.min(DEFAULT_RETRY_DELAY_MS * (2 ** (attempt - 1)), MAX_RETRY_DELAY);
}

function isRateLimit(e: unknown): e is HttpError {
  return e instanceof HttpError && e.status === 429;
}

async function withRetry<T>(name: string, fn: () => Promise<T>): Promise<T> {
  for (let i = 1; i <= MAX_RETRY_ATTEMPTS; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!isRateLimit(e) || i === MAX_RETRY_ATTEMPTS) throw e;
      const d = retryDelay(i, e.retryAfterMs);
      console.warn(`${name} rate limit, retry in ${d}ms (${i}/${MAX_RETRY_ATTEMPTS})`);
      await sleep(d);
    }
  }
  throw new Error("Max retries exceeded");
}

async function callGoogleVisionOCR(apiKey: string, imageUrl: string): Promise<string> {
  const r = await fetch(imageUrl);
  if (!r.ok) throw new Error("Failed to fetch image");
  const buf = await r.arrayBuffer();
  const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));

  const res = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: [{ image: { content: b64 }, features: [{ type: "TEXT_DETECTION" }], imageContext: { languageHints: ["ar", "en"] } }]
    })
  });

  if (!res.ok) throw new Error(`Google error: ${res.status}`);
  const data = await res.json();
  return data.responses?.[0]?.fullTextAnnotation?.text || "";
}

async function callOcrSpaceOCR(apiKey: string, imageUrl: string): Promise<string> {
  const res = await fetch("https://api.ocr.space/parse/image", {
    method: "POST",
    headers: { apikey: apiKey, "Content-Type": "application/x-www-form-urlencoded" },
    body: `url=${encodeURIComponent(imageUrl)}&isOverlayRequired=false&OCREngine=2`
  });

  if (!res.ok) throw new Error(`OCR.space error: ${res.status}`);
  const data = await res.json();
  if (data.IsErroredOnProcessing) throw new Error(data.ErrorMessage?.[0] || "OCR error");
  return data.ParsedResults?.map((r: any) => r.ParsedText).join("\n") || "";
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const supaUrl = Deno.env.get("SUPABASE_URL")!;
    const supaAnon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supaSvc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supa = createClient(supaUrl, supaAnon, { global: { headers: { Authorization: auth } } });
    const { data: { user }, error: uerr } = await supa.auth.getUser();
    if (uerr || !user) return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers: corsHeaders });
    console.log("User:", user.email);

    const { imageUrl } = await req.json();
    if (!imageUrl) return new Response(JSON.stringify({ error: "Image URL required" }), { status: 400, headers: corsHeaders });
    console.log("Image URL:", imageUrl);

const admin = createClient(supaUrl, supaSvc);
    console.log("Querying settings...");
    const { data: settings } = await admin.from("site_content").select("content_key, content_value").in("content_key", ["api_key_google", "api_key_ocr"]);
    console.log("Settings found:", settings?.length);

    const map: Record<string, string> = {};
    settings?.forEach((s: any) => { map[s.content_key] = s.content_value; console.log("Loaded:", s.content_key); });

    const googleKey = map["api_key_google"];
    const ocrKey = map["api_key_ocr"];
    let text = "";

    if (googleKey) {
      console.log("Trying Google Vision...");
      try { text = await withRetry("google", () => callGoogleVisionOCR(googleKey, imageUrl)); console.log("Google result:", text?.slice(0,50)); }
      catch (e1) { console.log("Google failed:", e1.message); if (ocrKey) { try { text = await withRetry("ocrspace", () => callOcrSpaceOCR(ocrKey, imageUrl)); console.log("OCR.space result:", text?.slice(0,50)); } catch (e2) { throw e1; } } else throw e1; }
    } else if (ocrKey) {
      text = await withRetry("ocrspace", () => callOcrSpaceOCR(ocrKey, imageUrl));
    } else {
      return new Response(JSON.stringify({ error: "No API key configured" }), { status: 500, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ success: true, text }), { headers: corsHeaders });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unknown error";
    console.error("Error:", msg);
    return new Response(JSON.stringify({ error: msg }), { status: 500, headers: corsHeaders });
  }
});