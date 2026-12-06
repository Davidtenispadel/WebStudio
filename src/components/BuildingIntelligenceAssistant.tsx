// src/components/BuildingIntelligenceAssistant.tsx
import React, { useRef, useState } from "react";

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

type Source = {
  id: number;
  document: string;
  page: number | null;
  excerpt: string;
};

type AnalysisResponse = {
  success: boolean;
  status: "analysis_complete" | "no_sources";
  summary?: string;
  scenarios: Scenario[];
  rejected_count?: number;
  not_found?: string[];
  decision_questions?: string[];
  contradictions?: string[];
  sources?: Source[];
  searched_scenarios?: string[];
  message?: string;
  disclaimer?: string;
};

const FRIENDLY_ERROR =
  "The service is temporarily unavailable. Please try again in a few minutes or contact us directly.";

const BuildingIntelligenceAssistant: React.FC = () => {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;

    setLoading(true); // <--- AQUÍ ACTIVAMOS EL RELOJ
    setError(null);
    setResult(null);

    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timer = setTimeout(() => ctrl.abort(), 120000); // Aumentado a 2 min por si tarda

    try {
      const response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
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
        console.error("Building Intelligence: invalid response", response.status, rawText.slice(0, 300));
        throw new Error(FRIENDLY_ERROR);
      }
      if (!response.ok || !data.success) {
        throw new Error(data.error || FRIENDLY_ERROR);
      }
      setResult(data as AnalysisResponse);
    } catch (err) {
      if ((err as Error).name === "AbortError") {
        setError("The search took too long. Please try a shorter question.");
      } else {
        setError(err instanceof Error ? err.message : FRIENDLY_ERROR);
      }
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask(question);
    }
  };

  const sourceFor = (id: number) => result?.sources?.find((s) => s.id === id);
  const scenarios = result?.scenarios ?? [];

  return (
    <div className="bg-black text-white rounded-3xl p-8 md:p-12 shadow-2xl">
      <h2 className="text-3xl md:text-5xl font-light mb-6">Building Regulations finder</h2>

      <p className="text-white/80 mb-3 max-w-3xl leading-relaxed">
        Ask about the Building Regulations for England. If your question is general, you will see every case we
        found in the documents we have loaded, each with its source and page.
      </p>
      <p className="text-white/60 text-sm mb-8 max-w-3xl">
        Preliminary information, not a review by an architect. It does not cover planning permission or product
        recommendations.
      </p>

      <label htmlFor="bi-question" className="block text-sm text-white/70 mb-2">
        Your question
      </label>
      <textarea
        id="bi-question"
        value={question}
        maxLength={MAX_LEN}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Type your question about the Building Regulations"
        className="w-full p-4 rounded-xl bg-white/10 border border-white/20 text-white min-h-[120px] outline-none focus:ring-2 focus:ring-red-500/60 placeholder-white/40"
        disabled={loading}
      />

      <div className="mt-4 flex flex-wrap items-center gap-4">
        {/* BOTÓN CON EL RELOJ DE ARENA */}
        <button
          onClick={() => ask(question)}
          disabled={loading || !question.trim()}
          className="flex items-center justify-center gap-3 px-6 py-3 bg-red-600 rounded-xl hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Analysing...
            </>
          ) : (
            "Find requirements"
          )}
        </button>

        {question && !loading && (
          <button
            onClick={() => {
              setQuestion("");
              setResult(null);
              setError(null);
            }}
            className="text-white/70 hover:text-white text-sm transition"
          >
            Clear
          </button>
        )}
      </div>

      <div aria-live="polite">
        {/* PANTALLA DE CARGA (ESQUELETO) */}
        {loading && (
          <div className="mt-8 p-6 rounded-xl bg-white/5 border border-white/10 animate-pulse">
            <div className="flex items-center gap-3 mb-4">
              <svg className="animate-spin h-6 w-6 text-red-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span className="text-white font-medium text-lg">Searching regulations and drafting the analysis...</span>
            </div>
            <div className="space-y-3">
              <div className="h-4 bg-white/10 rounded w-3/4"></div>
              <div className="h-4 bg-white/10 rounded w-1/2"></div>
              <div className="h-4 bg-white/10 rounded w-5/6"></div>
            </div>
            <p className="mt-6 text-sm text-white/50 italic">
              Because this is running on a local machine, complex analyses can take 30-60 seconds. Thank you for your patience.
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-sm">
            {error}
          </div>
        )}

        {result && result.status === "no_sources" && (
          <div className="mt-8 p-6 rounded-xl bg-white/10 border border-white/10 text-white/80 text-sm">
            {result.message || "We found nothing relevant in the documents we have loaded."} Try rephrasing your
            question, or contact us directly.
          </div>
        )}

        {result && result.status === "analysis_complete" && (
          <div className="mt-8 space-y-6">
            {result.summary && (
              <p className="text-lg font-light leading-relaxed text-white/90 max-w-3xl">{result.summary}</p>
            )}

            <section className="p-6 rounded-xl bg-white/5 border border-white/10">
              <h3 className="text-xl font-light mb-4">
                {scenarios.length > 0
                  ? `${scenarios.length} ${scenarios.length === 1 ? "case" : "cases"} found`
                  : "No verified cases found"}
              </h3>

              {scenarios.length === 0 && (
                <p className="text-white/70 text-sm">
                  We could not match an answer to a verifiable passage in our documents
                  {result.rejected_count ? ` (${result.rejected_count} possible ${result.rejected_count === 1 ? "answer was" : "answers were"} discarded)` : ""}
                  . Please rephrase your question or contact us.
                </p>
              )}

              <ul className="divide-y divide-white/10">
                {scenarios.map((s, i) => {
                  const src = sourceFor(s.source_id);
                  return (
                    <li key={i} className="py-5 grid gap-3 md:grid-cols-[1fr_1fr_1.4fr]">
                      <h4 className="font-medium text-white">{s.scenario}</h4>
                      <div>
                        <p className="text-xs text-white/60 mb-1">Applies when</p>
                        <p className="text-sm text-white/90">{s.applies_when}</p>
                      </div>
                      <div>
                        <p className="text-xs text-white/60 mb-1">Requirement</p>
                        <p className="text-sm text-white">{s.requirement}</p>
                        <details className="mt-3 text-sm group">
                          <summary className="cursor-pointer text-white/70 hover:text-white flex items-center gap-1">
                            <span>Source: {s.document}</span>
                            {s.page ? <span className="text-white/50">, page {s.page}</span> : ""}
                            <svg className="w-4 h-4 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                          </summary>
                          <blockquote className="mt-3 border-l-2 border-red-500 pl-4 py-1 text-white/90 italic bg-white/5 rounded-r-md">
                            "{s.quote}"
                          </blockquote>
                          {src && <p className="mt-3 text-xs text-white/50 leading-relaxed bg-black/20 p-2 rounded">{src.excerpt.slice(0, 300)}...</p>}
                        </details>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>

            {!!result.decision_questions?.length && (
              <section className="p-6 rounded-xl bg-white/5 border border-white/10">
                <h3 className="text-xl font-light mb-4">What decides which case applies to you</h3>
                <ul className="space-y-2 text-sm text-white/85">
                  {result.decision_questions.map((q, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-amber-400">•</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!!result.not_found?.length && (
              <section className="p-6 rounded-xl bg-white/5 border border-white/10">
                <h3 className="text-xl font-light mb-2">Not found in our documents</h3>
                <p className="text-white/70 text-sm mb-4">
                  These cases may matter for your project, but we did not find them in the documents we have loaded.
                  That does not mean no requirement exists.
                </p>
                <ul className="space-y-2 text-sm text-white/85">
                  {result.not_found.map((q, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-white/50">•</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!!result.contradictions?.length && (
              <section className="p-6 rounded-xl bg-purple-500/10 border border-purple-500/30">
                <h3 className="text-xl font-light mb-4">Conflicting information</h3>
                <ul className="space-y-2 text-sm text-white/90">
                  {result.contradictions.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </section>
            )}

            {!!result.searched_scenarios?.length && (
              <p className="text-xs text-white/60 max-w-3xl">
                We also searched for: {result.searched_scenarios.join("; ")}.
              </p>
            )}
          </div>
        )}

        {result && (
          <section className="mt-6 p-6 rounded-xl bg-red-500/10 border border-red-500/30">
            <h3 className="text-red-200 font-medium mb-2">Preliminary information</h3>
            <p className="text-white/85 text-sm leading-relaxed">
              {result.disclaimer ||
                "Preliminary information only. It does not replace the advice of the responsible architect or the official documents."}{" "}
              Always check the official document before making a project decision. We can review your project if you
              contact us.
            </p>
          </section>
        )}
      </div>
    </div>
  );
};

export default BuildingIntelligenceAssistant;
