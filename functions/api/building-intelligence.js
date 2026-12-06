const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(status, payload) {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

// 1. Petición POST: Inicia el trabajo y devuelve un ID
export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const body = await request.json();
    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-db-secret': env.SHARED_SECRET },
      body: JSON.stringify(body)
    });
    const text = await res.text();
    try { return jsonResponse(res.status, JSON.parse(text)); } 
    catch { return jsonResponse(502, { success: false, error: "Tunnel offline (POST)." }); }
  } catch (error) {
    return jsonResponse(500, { success: false, error: error.message });
  }
}

// 2. Petición GET: Consulta el estado del trabajo (Polling)
export async function onRequestGet(context) {
  const { request, env } = context;
  try {
    const url = new URL(request.url);
    const jobId = url.searchParams.get("job_id");
    if (!jobId) return jsonResponse(400, { success: false, error: "Missing job_id" });

    const res = await fetch(`${env.PC_URL}/result/${jobId}`, {
      method: 'GET',
      headers: { 'x-db-secret': env.SHARED_SECRET }
    });
    const text = await res.text();
    try { return jsonResponse(res.status, JSON.parse(text)); } 
    catch { return jsonResponse(502, { success: false, error: "Tunnel offline (GET)." }); }
  } catch (error) {
    return jsonResponse(500, { success: false, error: error.message });
  }
}
