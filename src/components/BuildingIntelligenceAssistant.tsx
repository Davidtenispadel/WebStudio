import React, { useRef, useState, useEffect } from "react";

const API_ENDPOINT = "/api/building-intelligence";
const MAX_LEN = 500;

type Scenario = {
  scenario: string;
  applies_when: string;
  requirement: string;
  source_id: number;
  quote: string;
  document?: string;
  page?: number | null;
};
type AnalysisResponse = {
  success: boolean;
  status: string;
  summary?: string;
  scenarios: Scenario[];
  rejected_count?: number;
  not_found?: string[];
  decision_questions?: string[];
  contradictions?: string[];
  message?: string;
  disclaimer?: string;
};
type ChatMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; data: AnalysisResponse };

const FRIENDLY_ERROR =
  "The service is temporarily unavailable. Please try again later or contact us directly.";

// El texto viene de un modelo y de PDF: se muestra SIEMPRE como texto plano (React lo escapa).
// Nunca uses dangerouslySetInnerHTML con estos datos: permitiría inyectar HTML/JS en tu web.
const STAGE_TEXT: Record<string, string> = {
  queued: "Waiting for your turn",
  understanding: "Understanding your question",
  searching: "Searching the documents",
  writing: "Writing the report",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const plain = (t: unknown) =>
  String(t ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/\*\*/g, "")
    .trim();

const BuildingIntelligenceAssistant: React.FC = () => {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("queued");
  const [ahead, setAhead] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, loading]);

  // Espera el informe: el servidor lo genera en segundo plano y aquí se consulta cada 3 s
  const waitForReport = async (jobId: string, signal: AbortSignal): Promise<AnalysisResponse> => {
    const started = Date.now();
    let failures = 0;
    while (Date.now() - started < 10 * 60 * 1000) {
      await sleep(3000);
      if (signal.aborted) throw new DOMException("aborted", "AbortError");
      let data: any = null;
      try {
        const r = await fetch(`${API_ENDPOINT}?id=${encodeURIComponent(jobId)}`, { signal });
        const text = await r.text();
        data = text ? JSON.parse(text) : null;
        if (r.status === 404) throw new Error(data?.error || FRIENDLY_ERROR);
        if (!data) throw new Error("bad response");
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        if ((e as Error).message === FRIENDLY_ERROR || /expired/i.test((e as Error).message)) throw e;
        failures++;
        if (failures >= 4) throw new Error(FRIENDLY_ERROR);
        continue;
      }
      failures = 0;
      if (!data.success) throw new Error(data.error || FRIENDLY_ERROR);
      if (data.state === "pending") {
        setStage(data.stage || "queued");
        setAhead(Number(data.ahead) || 0);
        continue;
      }
      if (data.state === "error") throw new Error(data.error || FRIENDLY_ERROR);
      return data.result as AnalysisResponse;
    }
    throw new Error("The report is taking too long. Please try a shorter question.");
  };

  const ask = async () => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);
    setStage("queued");
    setAhead(0);

    // Contexto: SOLO los mensajes anteriores (la pregunta actual va aparte)
    const context = history.slice(-4).map((m) => ({
      role: m.role,
      content: m.role === "user" ? m.text : m.data.summary || "Analysis provided.",
    }));

    const newHistory: ChatMessage[] = [...history, { role: "user", text: trimmed }];
    setHistory(newHistory);
    setQuestion("");

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      // 1) Enviar la pregunta: responde al instante con un job_id
      const response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed, history: context }),
        signal: ctrl.signal,
      });
      const rawText = await response.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      if (!data) {
        console.error("Building Intelligence: invalid response", response.status, rawText.slice(0, 200));
        throw new Error(FRIENDLY_ERROR);
      }
      if (!response.ok || !data.success || !data.job_id) throw new Error(data.error || FRIENDLY_ERROR);

      // 2) Esperar el informe completo
      const report = await waitForReport(data.job_id, ctrl.signal);
      setHistory([...newHistory, { role: "assistant", data: report }]);
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setError(err instanceof Error ? err.message : FRIENDLY_ERROR);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#111] text-white rounded-3xl p-4 md:p-8 shadow-2xl border border-white/10 flex flex-col h-[800px]">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-4xl font-light mb-2">DB+ Analyst Chat</h2>
          <p className="text-white/70 text-sm">
            Building Regulations (England). Preliminary information, not a review by an architect.
          </p>
        </div>
        {history.length > 0 && !loading && (
          <button
            onClick={() => {
              setHistory([]);
              setError(null);
            }}
            className="shrink-0 text-sm text-white/70 hover:text-white border border-white/20 rounded-full px-4 py-1.5"
          >
            New conversation
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pr-4 space-y-8 custom-scroll mb-4" aria-live="polite">
        {history.length === 0 && (
          <div className="text-center text-white/60 mt-10">
            <p>Ask about the Building Regulations. You can add project details in follow-up messages.</p>
          </div>
        )}

        {history.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "user" ? (
              <div className="bg-red-600 text-white px-5 py-3 rounded-2xl rounded-br-none max-w-[80%] shadow-md font-medium">
                {msg.text}
              </div>
            ) : (
              <div className="bg-white/5 border border-white/10 rounded-2xl rounded-bl-none p-6 w-full max-w-[95%]">
                {msg.data.status === "no_sources" && (
                  <p className="text-white/80">
                    {plain(msg.data.message) || "We found nothing relevant in the documents we have loaded."} Try
                    rephrasing your question.
                  </p>
                )}

                {msg.data.summary && (
                  <div className="mb-6 pb-6 border-b border-white/10">
                    <h3 className="text-red-400 font-semibold mb-2">Overview</h3>
                    <p className="text-white/90 leading-relaxed">{plain(msg.data.summary)}</p>
                  </div>
                )}

                {msg.data.status === "analysis_complete" && msg.data.scenarios.length === 0 && (
                  <p className="text-white/80 text-sm">
                    We could not match an answer to a verifiable passage in our documents
                    {msg.data.rejected_count ? ` (${msg.data.rejected_count} possible answers were discarded)` : ""}.
                    Please rephrase your question or contact us.
                  </p>
                )}

                {msg.data.scenarios.length > 0 && (
                  <div className="space-y-6">
                    <h3 className="text-white/70 text-sm mb-2">
                      {msg.data.scenarios.length} {msg.data.scenarios.length === 1 ? "case" : "cases"} found
                    </h3>
                    {msg.data.scenarios.map((s, idx) => (
                      <div key={idx} className="bg-black/30 rounded-xl p-5 border border-white/5">
                        <h4 className="text-red-400 font-bold mb-2">{plain(s.scenario)}</h4>
                        <p className="text-sm text-white/80 mb-3">
                          <strong className="text-white">Applies when:</strong> {plain(s.applies_when)}
                        </p>
                        <p className="text-white mb-4 text-lg">{plain(s.requirement)}</p>

                        <details className="text-sm group">
                          <summary className="cursor-pointer text-white/70 hover:text-white">
                            Source: {s.document}
                            {s.page ? `, page ${s.page}` : ""}
                          </summary>
                          <blockquote className="mt-3 border-l-2 border-red-500 pl-4 py-2 text-white/80 italic bg-white/5 leading-relaxed">
                            “{plain(s.quote)}”
                          </blockquote>
                        </details>
                      </div>
                    ))}
                  </div>
                )}

                {!!msg.data.decision_questions?.length && (
                  <div className="mt-6 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-amber-300 font-medium text-sm mb-2">What decides which case applies to you:</p>
                    <ul className="text-sm text-amber-100/80 list-disc pl-5 space-y-1">
                      {msg.data.decision_questions.map((q, idx) => (
                        <li key={idx}>{plain(q)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!!msg.data.not_found?.length && (
                  <div className="mt-4 p-4 rounded-lg bg-white/5 border border-white/10">
                    <p className="text-white/80 font-medium text-sm mb-1">Not found in our documents:</p>
                    <p className="text-white/60 text-xs mb-2">
                      This does not mean no requirement exists. Check the official documents.
                    </p>
                    <ul className="text-sm text-white/80 list-disc pl-5 space-y-1">
                      {msg.data.not_found.map((q, idx) => (
                        <li key={idx}>{plain(q)}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {!!msg.data.contradictions?.length && (
                  <div className="mt-4 p-4 rounded-lg bg-purple-500/10 border border-purple-500/30">
                    <p className="text-purple-200 font-medium text-sm mb-2">Conflicting information:</p>
                    <ul className="text-sm text-white/90 list-disc pl-5 space-y-1">
                      {msg.data.contradictions.map((q, idx) => (
                        <li key={idx}>{plain(q)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-white/5 border border-white/10 rounded-2xl rounded-bl-none p-6 flex flex-col items-center gap-4 w-full max-w-[95%]">
              <div className="w-10 h-10 border-4 border-red-500 border-t-transparent rounded-full animate-spin motion-reduce:animate-none"></div>
              <span className="text-white/80 font-medium">
                {stage === "queued" && ahead > 0
                  ? `${STAGE_TEXT.queued}: ${ahead} ahead of you`
                  : STAGE_TEXT[stage] || STAGE_TEXT.queued}
                ...
              </span>
              <span className="text-white/50 text-sm text-center">
                A full report can take a few minutes. Please keep this page open.
              </span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div role="alert" className="mb-4 p-3 bg-red-500/20 text-red-200 text-sm rounded-lg text-center font-medium">
          {error}
        </div>
      )}

      <div className="pt-4 border-t border-white/10 flex gap-2">
        <label htmlFor="bi-input" className="sr-only">
          Your question
        </label>
        <input
          id="bi-input"
          type="text"
          value={question}
          maxLength={MAX_LEN}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask()}
          placeholder="Ask a question or add a project detail..."
          className="flex-1 p-4 rounded-xl bg-white/5 border border-white/20 text-white outline-none focus:ring-2 focus:ring-red-500/50 placeholder-white/40"
          disabled={loading}
        />
        <button
          onClick={ask}
          disabled={loading || !question.trim()}
          className="px-8 py-3 bg-red-600 rounded-xl hover:bg-red-700 transition disabled:opacity-50 font-medium"
        >
          Send
        </button>
      </div>
      <p className="mt-3 text-xs text-white/50">
        Preliminary information only. It does not replace the advice of the responsible architect or the official
        documents.
      </p>
    </div>
  );
};

export default BuildingIntelligenceAssistant;
