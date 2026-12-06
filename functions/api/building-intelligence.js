// functions/api/building-intelligence.js
export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    // Ahora aceptamos 'question' y 'history'
    const question = body.question;
    const history = body.history || [];

    if (!question) return jsonResponse(400, { success: false, error: "No question provided." });
    if (!env.PC_URL || !env.SHARED_SECRET) return jsonResponse(500, { success: false, error: "Server config missing." });

    const res = await fetch(`${env.PC_URL}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-db-secret': env.SHARED_SECRET },
      body: JSON.stringify({ question, history }) // Enviamos el historial a tu PC
    });

    const data = await res.json();
    return jsonResponse(res.status, data);

  } catch (error) {
    return jsonResponse(500, { success: false, error: "Connection error." });
  }
}
// (No olvides mantener las funciones onRequestOptions y jsonResponse arriba)
