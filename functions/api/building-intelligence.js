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
      targetUrl = `${pcUrl}/ask`;
      body = await request.text();
    } else if (method === "GET") {
      const jobId = url.searchParams.get("job_id");
      targetUrl = `${pcUrl}/result/${jobId}`;
    } else {
      return new Response("Method not allowed", { status: 405 });
    }

    const res = await fetch(targetUrl, {
      method: method,
      headers: {
        "Content-Type": "application/json",
        "x-db-secret": env.SHARED_SECRET,
        "ngrok-skip-browser-warning": "true", // Cabecera 1
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) DB-Bridge" // Cabecera 2 (Añadida)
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
      error: "Error en el puente de Cloudflare", 
      debug: error.message 
    }), {
      status: 502,
      headers: { "Content-Type": "application/json" }
    });
  }
}
