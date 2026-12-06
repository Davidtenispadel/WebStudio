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

    if (!question) {
      return jsonResponse(400, { success: false, error: "No question provided." });
    }

    if (!env.PC_URL || !env.SHARED_SECRET) {
      return jsonResponse(500, { success: false, error: "Configuration Error: PC_URL or SHARED_SECRET is missing in Cloudflare." });
    }

    // Enviar a tu PC (server.mjs)
    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-db-secret': env.SHARED_SECRET
      },
      body: JSON.stringify({ question, history })
    });

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return jsonResponse(500, { success: false, error: "Your local PC returned an invalid response (is server.mjs running?)." });
    }
    
    return jsonResponse(res.status, data);

  } catch (error) {
    return jsonResponse(500, { success: false, error_details: "Connection error: " + error.message });
  }
}
