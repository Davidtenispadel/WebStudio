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
    if (!env.PC_URL || !env.SHARED_SECRET) return jsonResponse(500, { success: false, error: "Missing PC_URL or SHARED_SECRET." });

    // Petición al túnel de tu PC
    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json', 
        'x-db-secret': env.SHARED_SECRET 
      },
      body: JSON.stringify({ question, history })
    });

    const text = await res.text();
    
    // 🛡️ TRUCO MAESTRO: Comprobar si la respuesta es un JSON válido antes de leerla
    try {
      const data = JSON.parse(text);
      return jsonResponse(res.status, data);
    } catch (parseError) {
      // Si el túnel devuelve un error de texto (como el 1016), lo atrapamos aquí
      return jsonResponse(502, { 
        success: false, 
        error: "The local PC tunnel is offline or unreachable. Please restart cloudflared and update PC_URL.",
        raw_response: text.slice(0, 100) // Nos muestra las primeras letras del error
      });
    }

  } catch (error) {
    return jsonResponse(500, { 
      success: false, 
      error: "Connection error: " + error.message 
    });
  }
}
