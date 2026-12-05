// DB+ Building Intelligence — Qdrant + Gemini (multi-query + verificación de citas)
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const EMBED_MODEL = 'gemini-embedding-001';
const DIM = 768; // debe coincidir con el índice (ingest.py)
const ALLOWED = ['https://dbsdesigner.com', 'https://www.dbsdesigner.com'];

const EXPAND_INSTRUCTIONS = `Turn the user's question about Building Regulations (England)
into up to 6 short search queries. Each query must target a DIFFERENT scenario, building type,
room type, dimension or Approved Document that could change the answer. Do NOT answer the
question. Return JSON only: {"queries":["...","..."]}`;

const ANALYST_INSTRUCTIONS = `You are DB+ Building Intelligence Analyst, assisting the responsible
architect (David Bonilla). Use ONLY the CONTEXT. Never use outside knowledge.

1. Build "scenarios": one row for EVERY distinct scenario in the CONTEXT that could apply to the
   question (e.g. each door type, room type, building type, Approved Document). If the question is
   vague, cover all of them so the client sees every possible answer.
2. Each row needs: scenario, applies_when (the project detail that selects this row), requirement
   (copy numbers exactly as written), source_id, and quote = text copied VERBATIM from that
   source (max 40 words). No verbatim quote = no row.
3. "not_found": scenarios that normally matter for this question but are NOT in the CONTEXT.
   Name the scenario only. NEVER give a value for them.
4. "decision_questions": the questions the client must answer to know which rows apply.
5. "contradictions": conflicting requirements between sources, if any.
6. No final verdict. Reply in the language of the question (English by default).

Return JSON only:
{"overall_assessment":"requires_attention",
 "summary":"2-3 sentence overview",
 "scenarios":[{"scenario":"","applies_when":"","requirement":"","source_id":1,"quote":""}],
 "not_found":[""],"decision_questions":[""],"contradictions":[""]}`;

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

const gem = (env, path, body) =>
  fetch(`${GEMINI}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify(body),
  });

const l2 = (v) => { const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1; return v.map((x) => x / n); };
const squash = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

async function geminiJson(env, system, user, maxTokens) {
  const r = await gem(env, `models/${env.GEMINI_MODEL}:generateContent`, {
    system_instruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: maxTokens, responseMimeType: 'application/json' },
  });
  if (r.status === 429) { const e = new Error('rate'); e.rate = true; throw e; }
  if (!r.ok) throw new Error(`Gemini ${r.status} ${await r.text()}`);
  const d = await r.json();
  return JSON.parse(d.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
}

async function expandQuery(env, question) {
  try {
    const { queries } = await geminiJson(env, EXPAND_INSTRUCTIONS, question, 1024);
    const extra = Array.isArray(queries) ? queries.filter((q) => typeof q === 'string') : [];
    return [question, ...extra].slice(0, 7);
  } catch (e) {
    if (e.rate) throw e;
    return [question]; // si falla la expansión, seguimos con la pregunta original
  }
}

async function embedQueries(env, texts) {
  const r = await gem(env, `models/${EMBED_MODEL}:batchEmbedContents`, {
    requests: texts.map((t) => ({
      model: `models/${EMBED_MODEL}`,
      content: { parts: [{ text: t }] },
      taskType: 'RETRIEVAL_QUERY',
      outputDimensionality: DIM,
    })),
  });
  if (r.status === 429) { const e = new Error('rate'); e.rate = true; throw e; }
  if (!r.ok) throw new Error(`Embedding ${r.status} ${await r.text()}`);
  return (await r.json()).embeddings.map((e) => l2(e.values));
}

async function retrieve(env, vectors) {
  const col = env.QDRANT_COLLECTION || 'building-regulations-v2';
  const r = await fetch(`${env.QDRANT_URL}/collections/${col}/points/search/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': env.QDRANT_API_KEY },
    body: JSON.stringify({ searches: vectors.map((v) => ({ vector: v, limit: 5, with_payload: true })) }),
  });
  if (!r.ok) throw new Error(`Qdrant ${r.status} ${await r.text()}`);
  const best = new Map();
  for (const hits of (await r.json()).result || [])
    for (const h of hits) {
      const p = best.get(h.id);
      if (!p || h.score > p.score) best.set(h.id, h);
    }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 20).map((h, i) => ({
    id: i + 1, document: h.payload.document, page: h.payload.page,
    text: h.payload.text || '', score: +h.score.toFixed(3),
  }));
}

async function limited(env, ip) {
  if (!env.RATE) return false; // KV opcional
  const key = `rl:${ip}:${Math.floor(Date.now() / 3600000)}`;
  const n = parseInt((await env.RATE.get(key)) || '0', 10);
  if (n >= 15) return true;
  await env.RATE.put(key, String(n + 1), { expirationTtl: 3700 });
  return false;
}

export async function onRequestPost({ request, env }) {
  const headers = cors(request);
  const reply = (status, payload) => new Response(JSON.stringify(payload), { status, headers });
  try {
    for (const k of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'QDRANT_URL', 'QDRANT_API_KEY'])
      if (!env[k]) return reply(500, { success: false, error: `Server configuration error (${k}).` });

    if (await limited(env, request.headers.get('CF-Connecting-IP') || 'x'))
      return reply(429, { success: false, error: 'Too many questions. Please try again later.' });

    const body = await request.json().catch(() => ({}));
    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 500) : '';
    if (!question) return reply(400, { success: false, error: 'Please enter a question.' });

    const queries = await expandQuery(env, question);
    const sources = await retrieve(env, await embedQueries(env, queries));
    if (!sources.length)
      return reply(200, { success: true, status: 'no_sources', scenarios: [],
        message: 'No relevant documents found in the indexed library.' });

    const context = sources.map((s) => `[SOURCE ${s.id}] ${s.document} · p.${s.page}\n${s.text}`).join('\n\n---\n\n');
    const parsed = await geminiJson(env, ANALYST_INSTRUCTIONS,
      `CONTEXT:\n\n${context}\n\nUSER QUESTION:\n${question}`, 8192);

    // Verificación en código: la cita debe existir literalmente en la fuente
    const verified = [], rejected = [];
    for (const row of parsed.scenarios || []) {
      const s = sources.find((x) => x.id === row.source_id);
      (s && row.quote && squash(s.text).includes(squash(row.quote)) ? verified : rejected)
        .push({ ...row, document: s?.document, page: s?.page });
    }
    const cited = new Set(verified.map((r) => r.source_id));

    return reply(200, {
      success: true, status: 'analysis_complete',
      overall_assessment: parsed.overall_assessment || 'requires_attention',
      summary: parsed.summary || '',
      scenarios: verified,
      rejected_count: rejected.length,
      not_found: parsed.not_found || [],
      decision_questions: parsed.decision_questions || [],
      contradictions: parsed.contradictions || [],
      sources: sources.filter((s) => cited.has(s.id)).map(({ id, document, page, text }) => ({ id, document, page, excerpt: text })),
      searched_scenarios: queries.slice(1),
      verdict: 'PENDING_ARCHITECT_REVIEW',
      disclaimer: 'Preliminary information only. It does not replace the advice of the responsible architect or the official documents.',
    });
  } catch (e) {
    if (e.rate) return reply(429, { success: false, error: 'The service is busy. Please try again in a minute.' });
    return reply(500, { success: false, error: 'Something went wrong. Please try again.' });
  }
}
