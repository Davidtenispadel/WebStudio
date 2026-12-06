import React, { useRef, useState, useEffect } from "react";

const API_ENDPOINT = "/api/building-intelligence";

type Scenario = { scenario: string; applies_when: string; requirement: string; source_id: number; quote: string; document?: string; page?: number | null; };
type Source = { id: number; document: string; page: number | null; excerpt: string; };
type AnalysisResponse = { success: boolean; status: string; summary?: string; scenarios: Scenario[]; not_found?: string[]; decision_questions?: string[]; contradictions?: string[]; sources?: Source[]; disclaimer?: string; };
type ChatMessage = { role: "user"; text: string } | { role: "assistant"; data: AnalysisResponse };

const FRIENDLY_ERROR = "The service is temporarily unavailable.";

const BuildingIntelligenceAssistant: React.FC = () => {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history, loading]);

  const ask = async () => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setError(null);

    const newHistory = [...history, { role: "user", text: trimmed } as ChatMessage];
    setHistory(newHistory);
    setQuestion("");

    try {
      const response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          question: trimmed,
          // 👇 LA MAGIA: Solo enviamos las últimas 3 interacciones y resumidas 👇
          history: newHistory.slice(-3).map(m => ({ 
            role: m.role, 
            content: m.role === 'user' ? m.text : (m.data.summary || "Detailed analysis provided.") 
          }))
        }),
      });

      const rawText = await response.text();
      let data: any = null;
      try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }

      if (!data) throw new Error("The server returned an invalid response. Check your tunnel and PC_URL.");
      if (!response.ok || !data.success) throw new Error(data.error || FRIENDLY_ERROR);

      setHistory([...newHistory, { role: "assistant", data: data as AnalysisResponse }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : FRIENDLY_ERROR);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#111] text-white rounded-3xl p-4 md:p-8 shadow-2xl border border-white/10 flex flex-col h-[800px]">
      <div className="mb-4">
        <h2 className="text-2xl md:text-4xl font-light mb-2">DB+ Analyst Chat</h2>
        <p className="text-white/60 text-sm">Every answer provides a comprehensive, multi-scenario regulatory report.</p>
      </div>

      <div className="flex-1 overflow-y-auto pr-4 space-y-8 custom-scroll mb-4">
        {history.length === 0 && (
          <div className="text-center text-white/40 mt-10">
            <p>Ask about building regulations (e.g. "minimum door width in disability houses").</p>
          </div>
        )}

        {history.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'user' ? (
              <div className="bg-red-600 text-white px-5 py-3 rounded-2xl rounded-br-none max-w-[80%] shadow-md font-medium">
                {msg.text}
              </div>
            ) : (
              <div className="bg-white/5 border border-white/10 rounded-2xl rounded-bl-none p-6 w-full max-w-[95%]">
                
                {/* Resumen Profesional */}
                {msg.data.summary && (
                  <div className="mb-6 pb-6 border-b border-white/10">
                    <h3 className="text-red-400 font-semibold mb-2">Technical Overview</h3>
                    <p className="text-white/90 leading-relaxed">{msg.data.summary}</p>
                  </div>
                )}
                
                {/* Tabla de Escenarios Exhaustiva */}
                {msg.data.scenarios && msg.data.scenarios.length > 0 && (
                  <div className="space-y-6">
                    <h3 className="text-white/50 text-xs tracking-[0.25em] uppercase mb-4">Regulatory Scenarios</h3>
                    {msg.data.scenarios.map((s, idx) => (
                      <div key={idx} className="bg-black/30 rounded-xl p-5 border border-white/5">
                        <h4 className="text-red-400 font-bold mb-2">{s.scenario}</h4>
                        <p className="text-sm text-white/70 mb-3"><strong className="text-white/90">Applies when:</strong> {s.applies_when}</p>
                        <div className="text-white mb-4 text-lg" dangerouslySetInnerHTML={{ __html: s.requirement }} />
                        
                        <details className="text-sm group">
                          <summary className="cursor-pointer text-white/50 hover:text-white flex items-center gap-2">
                            <svg className="w-4 h-4 transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                            <span>View Source: {s.document} (Page {s.page})</span>
                          </summary>
                          <blockquote className="mt-3 border-l-2 border-red-500 pl-4 py-2 text-white/80 italic bg-white/5 text-sm leading-relaxed">
                            "<span dangerouslySetInnerHTML={{ __html: s.quote }} />"
                          </blockquote>
                        </details>
                      </div>
                    ))}
                  </div>
                )}

                {/* Preguntas para el cliente */}
                {!!msg.data.decision_questions?.length && (
                  <div className="mt-6 p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-amber-300 font-medium text-sm mb-2">Project Data Required:</p>
                    <ul className="text-sm text-amber-100/70 list-disc pl-5 space-y-1">
                      {msg.data.decision_questions.map((q, idx) => <li key={idx}>{q}</li>)}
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
              <div className="w-10 h-10 border-4 border-red-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-white/70 font-medium">Analysing regulations & generating report...</span>
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {error && <div className="mb-4 p-3 bg-red-500/20 text-red-200 text-sm rounded-lg text-center font-medium">{error}</div>}

      {/* INPUT */}
      <div className="pt-4 border-t border-white/10 flex gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ask()}
          placeholder="Ask a question or add a project detail..."
          className="flex-1 p-4 rounded-xl bg-white/5 border border-white/20 text-white outline-none focus:ring-2 focus:ring-red-500/50"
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
    </div>
  );
};

export default BuildingIntelligenceAssistant;
