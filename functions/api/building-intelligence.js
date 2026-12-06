// functions/api/building-intelligence.js
const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: CORS_HEADERS,
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const question = body.question;
    const history = body.history || [];

    if (!question) return jsonResponse(400, { success: false, error: "No question provided." });
    if (!env.PC_URL || !env.SHARED_SECRET) return jsonResponse(500, { success: false, error: "Missing PC_URL or SHARED_SECRET in Cloudflare." });

    // Hacemos la petición al túnel
    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-db-secret': env.SHARED_SECRET },
      body: JSON.stringify({ question, history })
    });

    const text = await res.text();
    
    // TRUCO: Si la respuesta empieza por "<" (es HTML), es que el túnel ha fallado
    if (text.trim().startsWith("<")) {
      return jsonResponse(502, { 
        success: false, 
        error: "The Cloudflare Tunnel is offline or the request timed out (>100s). Please check the tunnel window and try a shorter question." 
      });
    }

    // Si es JSON válido, lo devolvemos
    const data = JSON.parse(text);
    return jsonResponse(res.status, data);

  } catch (error) {
    return jsonResponse(500, { 
      success: false, 
      error: "Connection error. Is your tunnel running? Details: " + error.message 
    });
  }
}
