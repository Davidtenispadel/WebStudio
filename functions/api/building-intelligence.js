// functions/api/building-intelligence.js
// Puente entre la web (Cloudflare) y tu PC (server.mjs)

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
    const question = typeof body?.question === "string" ? body.question.trim() : "";

    if (!question) {
      return jsonResponse(400, { success: false, error: "Please enter a technical question." });
    }

    if (!env.PC_URL || !env.SHARED_SECRET) {
      return jsonResponse(500, { success: false, error: "Configuration Error: PC_URL or SHARED_SECRET is missing in Cloudflare settings." });
    }

    // Enviar la pregunta a tu ordenador a través del túnel de Cloudflare
    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-db-secret': env.SHARED_SECRET
      },
      body: JSON.stringify({ question })
    });

    const data = await res.json();
    
    if (!res.ok) {
      return jsonResponse(res.status, data);
    }

    return jsonResponse(200, data);

  } catch (error) {
    return jsonResponse(500, {
      success: false,
      error_details: "Error connecting to the local PC: " + (error instanceof Error ? error.message : String(error))
    });
  }
}
