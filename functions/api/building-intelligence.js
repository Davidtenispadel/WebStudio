// functions/api/building-intelligence.js
// Reenvía la pregunta (y el historial reciente) a tu PC a través del túnel. Sin Gemini.
// Variables de entorno: PC_URL (https://xxxx..., sin barra final), SHARED_SECRET
// Opcionales: DEBUG=1 (solo mientras depuras), KV enlazado como RATE (límite por IP)
const ALLOWED = [
  'https://dbsdesigner.com',
  'https://www.dbsdesigner.com',
  'http://localhost:5173', // desarrollo local
];

const cors = (req) => {
  const o = req.headers.get('Origin');
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': ALLOWED.includes(o) ? o : ALLOWED[0],
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
};

export async function onRequestOptions({ request }) {
  return new Response(null, { status: 204, headers: cors(request) });
}

async function limited(env, ip) {
  if (!env.RATE) return false;
  const key = `rl:${ip}:${Math.floor(Date.now() / 3600000)}`;
  const n = parseInt((await env.RATE.get(key)) || '0', 10);
  if (n >= 20) return true;
  await env.RATE.put(key, String(n + 1), { expirationTtl: 3700 });
  return false;
}

function cleanHistory(h) {
  if (!Array.isArray(h)) return [];
  return h
    .slice(-4)
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map((m) => ({ role: m.role, content: m.content.slice(0, 400) }));
}

export async function onRequestPost({ request, env }) {
  const headers = cors(request);
  const reply = (status, payload) => new Response(JSON.stringify(payload), { status, headers });

  if (!env.PC_URL || !env.SHARED_SECRET)
    return reply(500, { success: false, error: 'Server configuration error.' });

  // Normaliza PC_URL: quita espacios y barras finales (error de configuración muy común)
  const base = String(env.PC_URL).trim().replace(/\/+$/, '');
  if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)/.test(base)) {
    console.error('PC_URL no válida (debe empezar por https://):', base);
    return reply(500, { success: false, error: 'Server configuration error.' });
  }

  if (await limited(env, request.headers.get('CF-Connecting-IP') || 'x'))
    return reply(429, { success: false, error: 'Too many questions. Please try again later.' });

  const body = await request.json().catch(() => ({}));
  const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
  if (!question) return reply(400, { success: false, error: 'Please enter a question.' });
  const history = cleanHistory(body.history);

  const offline = (extra) =>
    reply(503, {
      success: false,
      error: 'The assistant is offline at the moment. Please try again later or contact us directly.',
      ...(env.DEBUG === '1' ? { debug: extra } : {}),
    });

  try {
    const res = await fetch(`${base}/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-db-secret': env.SHARED_SECRET },
      body: JSON.stringify({ question, history }),
      signal: AbortSignal.timeout(95000),
    });

    const text = await res.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      // El túnel devolvió HTML/texto (p. ej. error 1016 o 1033 de Cloudflare)
      console.error('Respuesta no JSON del túnel:', res.status, text.slice(0, 200));
      return offline({ status: res.status, body: text.slice(0, 120) });
    }
    return reply(res.ok ? 200 : res.status === 503 ? 503 : 502, data);
  } catch (e) {
    console.error('Fallo al contactar con el PC:', e?.message);
    return offline({ error: String(e?.message || e) });
  }
}
