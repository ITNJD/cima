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
    if (!imageUrl) {
      return new Response(JSON.stringify({ error: "Image URL required" }), { status: 400, headers: corsHeaders });
    }

    const apiKey = "K81767197388957";
    
    // Use GET method with query params
    const url = `https://api.ocr.space/parse/image?url=${encodeURIComponent(imageUrl)}&language=eng&apikey=${apiKey}&isOverlayRequired=false`;
    
    console.log("Calling OCR.space...");
    
    const res = await fetch(url, { method: "GET" });
    const data = await res.json();
    
    console.log("OCR response:", JSON.stringify(data));
    
    if (!res.ok || data.ErrorMessage) {
      return new Response(JSON.stringify({ error: data.ErrorMessage?.[0] || "OCR failed", details: data }), { status: 500, headers: corsHeaders });
    }

    const text = data.ParsedResults?.map((r: any) => r.ParsedText).join("\n") || "";
    
    if (!text.trim()) {
      return new Response(JSON.stringify({ error: "لم يتم العثور على نص", details: data }), { status: 400, headers: corsHeaders });
    }

    return new Response(JSON.stringify({ success: true, text }), { headers: corsHeaders });
  } catch (e) {
    console.error("Error:", e);
    return new Response(JSON.stringify({ error: e.message, stack: e.stack, name: e.name }), { status: 500, headers: corsHeaders });
  }
});