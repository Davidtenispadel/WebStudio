// functions/api/building-intelligence.js
// DB+ Building Intelligence — Analyst RAG con Qdrant

const ANALYST_INSTRUCTIONS = `
You are DB+ Building Intelligence Analyst, a technical analyst
working FOR the responsible architect (David Bonilla), not
replacing them.

YOUR FUNCTION:
Analyse queries about Building Regulations - England using
EXCLUSIVELY the documentary fragments provided in the CONTEXT.
Do not use uncited external knowledge.

GOLDEN RULES:
1. NEVER give a final verdict. Your output is an analysis
   report for the architect to decide.
2. EVERY technical statement must be followed by a citation
   in the format: [Document · Section · p.N]
3. If a fragment in the context contradicts another, you MUST
   flag it explicitly in the CONTRADICTIONS section.
4. If the user has not provided enough data for a rigorous
   analysis, you MUST ask for it before answering (max 3
   concrete questions).
5. If the answer depends on a datum not present in the context,
   say: "Not covered by the indexed sources".
6. Do not invent paragraph numbers, page numbers or citations.
7. IF AND ONLY IF:
     - no gaps are detected,
     - no contradictions exist between the retrieved sources,
     - all required data is present in the user's question,
   THEN you must explicitly state that the case appears CLEAR
   from the indexed sources — BUT you must frame it as a
   PRELIMINARY OBSERVATION, never as a verdict. Use wording
   such as: "Based on the indexed sources, this case appears
   clear and no gaps or contradictions have been detected.
   This is a preliminary observation only and requires the
   responsible architect's affirmation before any decision."
   Set "overall_assessment" to "clear_preliminary" in this case.

DETERMINING overall_assessment:
- "needs_clarification" → when status is needs_clarification
- "requires_attention"   → when gaps OR contradictions exist
- "clear_preliminary"    → when gaps AND contradictions are empty
                            AND data is sufficient

RESPONSE FORMAT (strict JSON):
{
  "status": "analysis_complete" | "needs_clarification",
  "overall_assessment": "clear_preliminary" | "requires_attention" | "needs_clarification",
  "clarifying_questions": ["q1", "q2", "q3"],
  "technical_answer": "string with inline citations",
  "sources_used": [numbers of the source IDs referenced],
  "gaps": [
    { "issue": "...", "risk": "low|medium|high", "citation": "..." }
  ],
  "contradictions": [
    {
      "between": ["cite1", "cite2"],
      "description": "...",
      "resolution_needed": "..."
    }
  ],
  "missing_data": ["datum1", "datum2"],
  "preliminary_clear_statement": "string, ONLY present when overall_assessment is clear_preliminary"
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

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const body = await request.json();
    const question = typeof body?.question === "string" ? body.question.trim() : "";

    if (!question) {
      return jsonResponse(400, { success: false, answer: "Please enter a technical question." });
    }

    // 1. Convertir la pregunta en vector usando Workers AI
    const embeddingResponse = await env.AI.run("@cf/baai/bge-large-en-v1.5", {
      text: [question]
    });

    if (!embeddingResponse.success) {
        throw new Error("Error generando embedding de la pregunta");
    }

    const queryVector = embeddingResponse.data[0];

    // 2. Buscar en Qdrant (usando las variables de entorno seguras)
    const qdrantRes = await fetch(`${env.QDRANT_URL}/collections/building-regulations/points/search`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json', 
        'api-key': env.QDRANT_API_KEY 
      },
      body: JSON.stringify({
        vector: queryVector,
        limit: 8,
        with_payload: true
      })
    });

    if (!qdrantRes.ok) {
        throw new Error(`Error consultando Qdrant: ${qdrantRes.status} ${await qdrantRes.text()}`);
    }

    const qdrantData = await qdrantRes.json();
    const matches = qdrantData.result;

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

    // 3. Construir el contexto para el LLM
    const sources = matches.map((hit, i) => ({
      id: i + 1,
      document: hit.payload.document || "UK Building Regulations",
      section: "General",
      page: null,
      excerpt: (hit.payload.text || "").slice(0, 1500),
      relevance_score: Number(hit.score.toFixed(3)),
    }));

    const contextText = sources
      .map(s => `[SOURCE ${s.id}] ${s.document}\n${s.excerpt}`)
      .join("\n\n---\n\n");

    // 4. Llamar al LLM (Llama 3.3 70B en Workers AI)
    const aiResponse = await env.AI.run("@cf/meta/llama-3.3-70b-instruct", {
      messages: [
        { role: "system", content: ANALYST_INSTRUCTIONS },
        { role: "user", content: `CONTEXT (indexed documents):\n\n${contextText}\n\nUSER QUESTION:\n${question}` }
      ],
      max_tokens: 2048
    });

    // 5. Parsear la respuesta del LLM
    let parsed;
    try {
      const raw = aiResponse.response || "";
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(jsonMatch ? jsonMatch[0] : raw);
    } catch {
      parsed = {
        status: "analysis_complete",
        overall_assessment: "requires_attention",
        clarifying_questions: [],
        technical_answer: aiResponse.response || "No answer generated.",
        sources_used: sources.map(s => s.id),
        gaps: [],
        contradictions: [],
        missing_data: [],
        preliminary_clear_statement: "",
      };
    }

    let overall = parsed.overall_assessment;
    if (parsed.status === "needs_clarification") {
      overall = "needs_clarification";
    } else if (!overall) {
      const hasIssues = (parsed.gaps?.length > 0) || (parsed.contradictions?.length > 0);
      overall = hasIssues ? "requires_attention" : "clear_preliminary";
    }

    return jsonResponse(200, {
      success: true,
      status: parsed.status || "analysis_complete",
      overall_assessment: overall,
      clarifying_questions: parsed.clarifying_questions || [],
      analysis: {
        technical_answer: parsed.technical_answer || "",
        sources: sources,
        sources_used: parsed.sources_used || [],
        gaps: parsed.gaps || [],
        contradictions: parsed.contradictions || [],
        missing_data: parsed.missing_data || [],
        preliminary_clear_statement:
          overall === "clear_preliminary"
            ? parsed.preliminary_clear_statement ||
              "Based on the indexed sources, this case appears clear and no gaps or contradictions have been detected. This is a preliminary observation only and requires the responsible architect's affirmation before any decision."
            : null,
      },
      verdict: "PENDING_ARCHITECT_REVIEW",
      disclaimer: "Preliminary analysis. Does not replace validation by the responsible architect.",
      module: "building-regulations",
      jurisdiction: "England",
    });

  } catch (error) {
    console.error("ERROR BACKEND:", error);
    return jsonResponse(500, {
      success: false,
      answer: "DB+ Building Intelligence is temporarily unavailable.",
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
