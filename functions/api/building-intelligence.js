export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  let pcUrl = env.PC_URL || "";
  
  // Limpiar barra final
  if (pcUrl.endsWith("/")) pcUrl = pcUrl.slice(0, -1);

  try {
    let targetUrl = "";
    let method = request.method;
    let body = null;

    if (method === "POST") {
      // Petición para preguntar (Ask)
      targetUrl = `${pcUrl}/ask`;
      body = await request.text();
    } else if (method === "GET") {
      // Petición para recoger el resultado (Polling)
      const jobId = url.searchParams.get("job_id");
      targetUrl = `${pcUrl}/result/${jobId}`;
    } else {
      return new Response("Method not allowed", { status: 405 });
    }

    // Hacemos la llamada a tu PC (enviando la contraseña correcta)
    const res = await fetch(targetUrl, {
      method: method,
      headers: {
        "Content-Type": "application/json",
        "x-db-secret": env.SHARED_SECRET // 🔑 ESTO ES LO QUE FALTABA
      },
      body: body
    });

    const text = await res.text();
    
    return new Response(text, {
      status: res.status,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*"
      }
    });

  } catch (error) {
    return new Response(JSON.stringify({ 
      success: false, 
      error: "Error de conexión con el túnel", 
      debug: error.message 
    }), {
      status: 502,
      headers: { "Content-Type": "application/json" }
    });
  }
}
