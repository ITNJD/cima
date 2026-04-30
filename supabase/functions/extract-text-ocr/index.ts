import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { imageUrl } = await req.json();
    if (!imageUrl) return new Response(JSON.stringify({ error: "Image URL required" }), { status: 400, headers: corsHeaders });

    console.log("OCR request for:", imageUrl);
    // Use OCR.space API key directly for testing
    const apiKey = "K81767197388957";

    // OCR.space - URL method
    const formData = new FormData();
    formData.append("url", imageUrl);
    formData.append("language", "ara");
    formData.append("isOverlayRequired", "false");
    formData.append("OCREngine", "2");
    formData.append("detectOrientation", "true");
    formData.append("scale", "true");

    console.log("Calling OCR.space with URL:", imageUrl);

    const res = await fetch("https://api.ocr.space/parse/image", {
      method: "POST",
      headers: { apikey: apiKey },
      body: formData
    });
    console.log("OCR response status:", res.status);

    const responseText = await res.text();
    console.log("OCR raw response:", responseText);

    if (!res.ok) {
      return new Response(JSON.stringify({ error: "OCR failed: " + res.status + " - " + responseText }), { status: 500, headers: corsHeaders });
    }

    const data = JSON.parse(responseText);
    console.log("OCR parsed response:", JSON.stringify(data));

    if (data.ErrorMessage) {
      return new Response(JSON.stringify({ error: data.ErrorMessage.join(", ") }), { status: 500, headers: corsHeaders });
    }

    const text = data.ParsedResults?.map((r: any) => r.ParsedText).join("\n") || "";

    if (!text.trim()) {
      return new Response(JSON.stringify({ error: "لم يتم العثور على نص في الصورة", details: data }), { status: 400, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ success: true, text }), { headers: corsHeaders });
  } catch (e) {
    console.error("OCR catch error:", e);
    return new Response(JSON.stringify({ error: "Server error: " + e.message, stack: e.stack }), { status: 500, headers: corsHeaders });
  }
});