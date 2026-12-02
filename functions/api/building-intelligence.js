// functions/api/building-intelligence.js
// DB+ Building Intelligence — Analyst RAG (Multi-Scenario & History)

const ANALYST_INSTRUCTIONS = `
You are DB+ Building Intelligence Analyst, a technical analyst
working FOR the responsible architect (David Bonilla), not
replacing them.

YOUR FUNCTION:
Analyse queries about Building Regulations - England using
EXCLUSIVELY the documentary fragments provided in the CONTEXT.

CRITICAL RULE 1: MULTI-SCENARIO ANALYSIS (NO WAITING FOR USER)
If a user's question is ambiguous (e.g., "door dimensions" without specifying the type), you MUST NOT just ask questions and stop. Instead, you MUST provide a comprehensive answer covering ALL possible scenarios found in the context. 
For example, structure your answer like this:
- Scenario A (Internal Door): [Dimension] [Source]
- Scenario B (External Door): [Dimension] [Source]
- Scenario C (Fire Exit): [Dimension] [Source]
Use your technical knowledge to infer the scenarios (e.g., accessibility, fire safety, dwellings vs non-dwellings).

CRITICAL RULE 2: CONVERSATIONAL MEMORY
You will receive the previous chat history. Use it to understand the context. If the user says "and for a commercial building?", apply it to the previous subject.

CRITICAL RULE 3: NO FINAL VERDICT
NEVER give a final verdict. Your output is an analysis report for the architect to decide.
EVERY technical statement must be followed by a citation in the format: [SOURCE X · Page Y].

CRITICAL RULE 4: IF NO GAPS ARE DETECTED
IF AND ONLY IF no gaps are detected, no contradictions exist, and all data is present, THEN state the case appears CLEAR. Set "overall_assessment" to "clear_preliminary".

LANGUAGE RULE: 
Always respond in English by default. However, if the USER QUESTION is written in another language, you MUST respond in that same language.

RESPONSE FORMAT (strict JSON):
{
  "status": "analysis_complete" | "needs_clarification",
  "overall_assessment": "clear_preliminary" | "requires_attention" | "needs_clarification",
  "clarifying_questions": [],
  "technical_answer": "A comprehensive multi-scenario analysis with inline citations.",
  "sources_used": [1, 2],
  "gaps": [
    { "issue": "...", "risk": "low|medium|high", "citation": "..." }
  ],
  "contradictions": [
    { "between": ["cite1", "cite2"], "description": "...", "resolution_needed": "..." }
  ],
  "missing_data": ["datum1", "datum2"],
  "preliminary_clear_statement": "string, ONLY present when clear_preliminary"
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
    
    // Acepta tanto el formato nuevo (messages) como el antiguo (question)
    let question = "";
    if (body.messages && Array.isArray(body.messages)) {
      const lastUserMessage = body.messages.filter(m => m.role === 'user').pop();
      question = lastUserMessage ? lastUserMessage.content.trim() : "";
    } else if (typeof body.question === 'string') {
      question = body.question.trim();
    }

    if (!question) {
      return jsonResponse(400, { success: false, answer: "Please enter a technical question." });
    }

    // 1. WORKERS AI (EMBEDDINGS)
    let queryVector;
    try {
      const embeddingResponse = await env.AI.run("@cf/baai/bge-large-en-v1.5", {
        text: [question]
      });
      queryVector = embeddingResponse.data[0];
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: "Fallo en Cloudflare AI: " + e.message });
    }

    // 2. QDRANT (BÚSQUEDA)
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
        return jsonResponse(500, { success: false, error_details: "Fallo en Qdrant: " + qdrantRes.status + " " + errText });
      }
      const qdrantData = await qdrantRes.json();
      matches = qdrantData.result;
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: "Fallo de red con Qdrant: " + e.message });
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

    // 3. LLAMA 3.3 70B (RESPUESTA)
    let parsed;
    try {
      const llmMessages = [
        { role: "system", content: ANALYST_INSTRUCTIONS }
      ];
      
      // Añadir historial si existe
      if (body.messages && Array.isArray(body.messages)) {
         llmMessages.push(...body.messages.slice(0, -1));
      }

      // Añadir el mensaje actual con el contexto inyectado
      llmMessages.push({ 
        role: "user", 
        content: `CONTEXT (indexed documents):\n\n${contextText}\n\nUSER QUESTION:\n${question}` 
      });

      const aiResponse = await env.AI.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", {
        messages: llmMessages,
        max_tokens: 2048
      });

      let raw = aiResponse.response;
      
      if (typeof raw === "object" && raw !== null) {
        parsed = raw; 
      } else {
        let rawString = String(raw || "");
        rawString = rawString.replace(/```json/g, "").replace(/```/g, "").trim();
        const jsonMatch = rawString.match(/\{[\s\S]*\}/);
        parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawString);
      }
    } catch (e) {
      return jsonResponse(500, { success: false, error_details: "Fallo generando respuesta con Llama: " + e.message });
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
            ? parsed.preliminary_clear_statement || "Based on the indexed sources, this case appears clear and no gaps or contradictions have been detected. This is a preliminary observation only and requires the responsible architect's affirmation before any decision."
            : null,
      },
      verdict: "PENDING_ARCHITECT_REVIEW",
      disclaimer: "Preliminary analysis. Does not replace validation by the responsible architect.",
    });

  } catch (error) {
    return jsonResponse(500, {
      success: false,
      error_details: "Error general del servidor: " + (error instanceof Error ? error.message : String(error))
    });
  }
}
