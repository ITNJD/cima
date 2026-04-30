import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  console.log("Function started");
  
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  let imageUrl;
  try {
    const body = await req.json();
    imageUrl = body.imageUrl;
  } catch (e) {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400, headers: corsHeaders });
  }

  console.log("Image URL:", imageUrl);

  if (!imageUrl) {
    return new Response(JSON.stringify({ error: "Image URL required" }), { status: 400, headers: corsHeaders });
  }

  // Google Cloud Vision API
  const apiKey = "AIzaSyAfl-yugsM6x6MZYKMsEDy65UY_grxWJK4";
  const url = `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`;

  const requestBody = {
    requests: [{
      image: { source: { imageUri: imageUrl } },
      features: [{ type: "TEXT_DETECTION", maxResults: 10 }]
    }]
  };

  console.log("Calling Google Vision API...");

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody)
    });
    
    console.log("Google Vision Status:", response.status);
    
    const data = await response.json();
    console.log("Response:", JSON.stringify(data).substring(0, 500));

    if (data.error) {
      console.log("Google Vision Error:", data.error);
      return new Response(JSON.stringify({ 
        error: data.error.message,
        code: data.error.code
      }), { status: 500, headers: corsHeaders });
    }

    const ocrText = data.responses?.[0]?.textAnnotations?.[0]?.description || "";

    return new Response(JSON.stringify({ 
      success: true, 
      text: ocrText,
      hasText: !!ocrText
    }), { headers: corsHeaders });
    
  } catch (err) {
    console.log("Error:", err);
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: corsHeaders });
  }
});