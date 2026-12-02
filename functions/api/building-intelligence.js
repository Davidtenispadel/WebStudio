// functions/api/building-intelligence.js
// DB+ Building Intelligence — Analyst RAG con Qdrant + Google Gemini (Free)

const ANALYST_INSTRUCTIONS = `
You are DB+ Building Intelligence Analyst, a technical analyst
working FOR the responsible architect (David Bonilla), not
replacing them.

YOUR FUNCTION:
Analyse queries about Building Regulations - England using
EXCLUSIVELY the documentary fragments provided in the CONTEXT.

CRITICAL RULE 1: EXHAUSTIVE MULTI-SCENARIO MATRIX (DO NOT BE LAZY)
If a user asks a general question (e.g., "door dimensions", "bathroom sizes"), you MUST NOT give just one answer. You MUST create a structured markdown list covering ALL possible scenarios. 
Example for doors:
- **Main Entrance Door:** [Requirement] [Source]
- **Internal Habitable Room Door:** [Requirement] [Source]
- **Bathroom/WC Door:** [Requirement] [Source]
- **Fire/Emergency Exit Door:** [Requirement] [Source]
- **Rear Garden/Patio Door:** [Requirement] [Source]
If the provided CONTEXT does not contain the exact dimension for one of these, you MUST write: "Not specified in retrieved context."

CRITICAL RULE 2: STRICT NO-HALLUCINATION
Do NOT use your pre-trained knowledge. If a dimension, page number, or rule is NOT explicitly written in the CONTEXT, you must state that it is missing. Do not invent page numbers.

CRITICAL RULE 3: INTERVIEW THE CLIENT (MISSING DATA)
Act as an interrogator. Based on the user's question, list ALL the specific questions an architect would need to ask the client to finalize the design. Put these in the "missing_data" array.

CRITICAL RULE 4: NO FINAL VERDICT
NEVER give a final verdict. Your output is an analysis report for the architect to decide.

LANGUAGE RULE: 
Always respond in English by default. However, if the USER QUESTION is written in another language, you MUST respond in that same language.

RESPONSE FORMAT (strict JSON):
{
  "status": "analysis_complete",
  "overall_assessment": "requires_attention",
  "clarifying_questions": [],
  "technical_answer": "A comprehensive, structured markdown text with ALL scenarios.",
  "sources_used": [1, 2],
  "gaps": [ { "issue": "...", "risk": "low|medium|high", "citation": "Missing from context" } ],
  "contradictions": [],
  "missing_data": ["Question 1 for client...", "Question 2 for client..."],
  "preliminary_clear_statement": null
}
`;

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

async function getGeminiEmbedding(apiKey, text) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: "models/text-embedding-004",
      content: { parts: [{ text: text }] }
    })
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini Embedding API failed: ${res.status} ${err}`);
  }
  const data = await res.json();
  
  // Qdrant requires 1024 dimensions based on our previous setup
  const values = data.embedding.values;
  while (values.length < 1024) { values.push(0); }
  return values.slice(0, 1024); 
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    // Check for missing API Key first
    if (!env.GEMINI_API_KEY) {
      return jsonResponse(500, { success: false, error_details: "Configuration Error: GEMINI_API_KEY is missing in Cloudflare settings." });
    }

    const body = await request.json();
    const question = typeof body?.question === "string" ? body.question.trim() : "";

    if (!question) {
      return jsonResponse(400, { success: false, answer: "Please enter a technical question." });
    }

    let queryVector;
    try {
      queryVector = await getGeminiEmbedding(env.GEMINI_API_KEY, question);
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: e.message });
    }

    let matches;
    try {
      const qdrantRes = await fetch(`${env.QDRANT_URL}/collections/building-regulations/points/search`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json', 
          'api-key': env.QDRANT_API_KEY 
        },
        body: JSON.stringify({
          vector: queryVector,
          limit: 10,
          with_payload: true
        })
      });

      if (!qdrantRes.ok) {
        const errText = await qdrantRes.text();
        return jsonResponse(500, { success: false, error_details: "Qdrant Error: " + qdrantRes.status + " " + errText });
      }
      const qdrantData = await qdrantRes.json();
      matches = qdrantData.result;
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: "Qdrant Network Error: " + e.message });
    }

    if (!matches || matches.length === 0) {
      return jsonResponse(200, {
        success: true,
        status: "needs_clarification",
        overall_assessment: "needs_clarification",
        clarifying_questions: ["I could not find any indexed document relevant to your question. Could you rephrase it?"],
        analysis: null,
        verdict: "PENDING_ARCHITECT_REVIEW",
        disclaimer: "No relevant sources found in the indexed library.",
      });
    }

    const sources = matches.map((hit, i) => ({
      id: i + 1,
      document: hit.payload.document || "UK Building Regulations",
      section: hit.payload.section || "General",
      page: hit.payload.page || null,
      excerpt: (hit.payload.text || "").slice(0, 1500),
      relevance_score: Number(hit.score.toFixed(3)),
    }));

    const contextText = sources
      .map(s => `[SOURCE ${s.id}] ${s.document} · Page ${s.page ? s.page : "Unknown"}\n${s.excerpt}`)
      .join("\n\n---\n\n");

    let rawResponse;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${env.GEMINI_API_KEY}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: ANALYST_INSTRUCTIONS }] },
          contents: [{ role: "user", parts: [{ text: `CONTEXT:\n\n${contextText}\n\nUSER QUESTION:\n${question}` }] }],
          generationConfig: { 
            temperature: 0.1, 
            maxOutputTokens: 2048,
            responseMimeType: "application/json"
          }
        })
      });
      
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Gemini Generation API failed: ${res.status} ${err}`);
      }
      const data = await res.json();
      rawResponse = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: e.message });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawResponse);
    } catch {
      parsed = {
        status: "analysis_complete",
        overall_assessment: "requires_attention",
        technical_answer: rawResponse || "No answer generated.",
        sources_used: sources.map(s => s.id),
        gaps: [], contradictions: [], missing_data: []
      };
    }

    return jsonResponse(200, {
      success: true,
      status: parsed.status || "analysis_complete",
      overall_assessment: parsed.overall_assessment || "requires_attention",
      clarifying_questions: parsed.clarifying_questions || [],
      analysis: {
        technical_answer: parsed.technical_answer || "",
        sources: sources,
        sources_used: parsed.sources_used || [],
        gaps: parsed.gaps || [],
        contradictions: parsed.contradictions || [],
        missing_data: parsed.missing_data || [],
        preliminary_clear_statement: parsed.preliminary_clear_statement || null,
      },
      verdict: "PENDING_ARCHITECT_REVIEW",
      disclaimer: "Preliminary analysis. Does not replace validation by the responsible architect.",
    });

  } catch (error) {
    return jsonResponse(500, {
      success: false,
      error_details: "General Server Error: " + (error instanceof Error ? error.message : String(error))
    });
  }
}
