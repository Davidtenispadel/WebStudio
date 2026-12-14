import React, { useRef, useState, useEffect } from "react";

const API_ENDPOINT = "/api/building-intelligence";

type ChatMessage = { role: "user" | "assistant"; text?: string; data?: any; type?: "chat" | "report"; };

const BuildingIntelligenceAssistant: React.FC = () => {
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("");
  const [error, setError] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  // Bloqueo de scroll del contenedor padre (la "página")
  const pageScrollLockRef = useRef<{ el: HTMLElement; top: number } | null>(null);

  const findScrollableAncestor = (el: HTMLElement | null): HTMLElement | null => {
    let node = el?.parentElement ?? null;
    while (node) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY)) return node;
      node = node.parentElement;
    }
    return null;
  };

  const lockPageScroll = () => {
    const ancestor = findScrollableAncestor(rootRef.current);
    if (ancestor) {
      pageScrollLockRef.current = { el: ancestor, top: ancestor.scrollTop };
    }
  };

  const releasePageScroll = () => {
    // Dejamos el bloqueo unos ms para absorber los renders finales
    setTimeout(() => {
      pageScrollLockRef.current = null;
    }, 700);
  };

  // Efecto: si hay bloqueo, restauramos el scroll del padre; además, scroll interno del chat
  useEffect(() => {
    const lock = pageScrollLockRef.current;
    if (lock) {
      lock.el.scrollTop = lock.top;
      const raf = requestAnimationFrame(() => {
        lock.el.scrollTop = lock.top;
      });
      const t = setTimeout(() => {
        lock.el.scrollTop = lock.top;
      }, 150);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(t);
      };
    }
  }, [history, loading, error]);

  // Scroll interno del chat (solo dentro del contenedor de mensajes)
  useEffect(() => {
    const c = messagesContainerRef.current;
    if (c) c.scrollTop = c.scrollHeight;
  }, [history, loading]);

  const pollResult = async (jobId: string, isReport: boolean) => {
    try {
      const res = await fetch(`${API_ENDPOINT}?job_id=${jobId}`, { method: 'GET' });

      const rawText = await res.text();
      let data: any = null;
      try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }

      if (!data) {
        setError("Error 502: El túnel de Cloudflare está caído o la URL (PC_URL) es incorrecta.");
        setLoading(false);
        releasePageScroll();
        return;
      }

      if (data.state === 'pending') {
        setLoadingStage(data.stage === 'searching' ? 'Searching PDFs...' : 'Writing response...');
        setTimeout(() => pollResult(jobId, isReport), 2000);
      } else if (data.state === 'done') {
        const result = data.result;
        if (result.type === 'chat') {
          setHistory(prev => [...prev, { role: "assistant", type: "chat", text: result.text }]);
        } else {
          setHistory(prev => [...prev, { role: "assistant", type: "report", data: result.data }]);
        }
        setLoading(false);
        releasePageScroll();
      } else if (data.state === 'error') {
        setError(`Error del servidor local: ${data.result?.error || "Desconocido"}`);
        setLoading(false);
        releasePageScroll();
      } else {
        setError(`Estado inesperado de la IA: ${data.state}`);
        setLoading(false);
        releasePageScroll();
      }
    } catch (err) {
      setError("Conexión perdida con el servidor local.");
      setLoading(false);
      releasePageScroll();
    }
  };

  const ask = async (isFinalReport = false) => {
    const trimmed = question.trim();
    if ((!trimmed && !isFinalReport) || loading) return;

    lockPageScroll();

    setLoading(true);
    setLoadingStage("Sending to local AI...");
    setError(null);

    const newHistory = isFinalReport
      ? [...history, { role: "user", text: "Generate Final Report" } as ChatMessage]
      : [...history, { role: "user", text: trimmed } as ChatMessage];
    if (!isFinalReport) { setHistory(newHistory); setQuestion(""); }

    try {
      const response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: isFinalReport ? "Generate a comprehensive report based on our conversation." : trimmed,
          mode: isFinalReport ? "report" : "chat",
          history: newHistory.map(m => ({ role: m.role, content: m.text || "Report generated." }))
        }),
      });

      const rawText = await response.text();
      let data: any = null;
      try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }

      if (!data || !data.success || !data.job_id) {
        throw new Error(data?.error || "Fallo de conexión (502). Revisa tu túnel y PC_URL.");
      }

      pollResult(data.job_id, isFinalReport);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
      setLoading(false);
      releasePageScroll();
    }
  };

  return (
    <div
      ref={rootRef}
      className="bg-white text-black rounded-3xl p-4 md:p-8 shadow-2xl border border-black/10 flex flex-col h-[800px] overflow-hidden"
      style={{ overflowAnchor: "none" }}
    >
      <div className="mb-4">
        <h2 className="text-2xl md:text-4xl font-light mb-2">DB+ Analyst Chat</h2>
        <p className="text-black/60 text-sm">Discuss your requirements quickly. Generate a formal report at the end.</p>
      </div>

      {/* Contenedor de mensajes: min-h-0 + overflow para que nunca expanda el chat */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-0 overflow-y-auto pr-4 space-y-6 custom-scroll mb-4"
        style={{ overflowAnchor: "none" }}
      >
        {history.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'user' ? (
              <div className="bg-red-600 text-white px-5 py-3 rounded-2xl rounded-br-none max-w-[80%] font-medium">{msg.text}</div>
            ) : msg.type === 'chat' ? (
              <div className="bg-black/5 border border-black/10 rounded-2xl rounded-bl-none p-4 max-w-[80%] text-black/90 leading-relaxed">
                {msg.text}
              </div>
            ) : (
              <div className="bg-black/5 border border-black/10 rounded-2xl rounded-bl-none p-6 w-full max-w-[95%]">
                <div className="mb-4 pb-4 border-b border-black/10">
                  <h3 className="text-red-600 font-semibold mb-2">Comprehensive Report</h3>
                  <p className="text-black/90 leading-relaxed text-sm">{msg.data?.summary}</p>
                </div>
                {msg.data?.scenarios?.map((s: any, idx: number) => (
                  <div key={idx} className="bg-black/5 rounded-xl p-4 mb-4 border border-black/5">
                    <h4 className="text-red-600 font-bold mb-1">{s.scenario}</h4>
                    <p className="text-xs text-black/60 mb-2">Applies when: {s.applies_when}</p>
                    <p className="text-black font-medium mb-2">{s.requirement}</p>
                    <blockquote className="text-xs text-black/50 border-l-2 border-red-500 pl-3 italic">"{s.quote}"</blockquote>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-black/5 border border-black/10 rounded-2xl rounded-bl-none p-4 flex items-center gap-3">
              <div className="w-5 h-5 border-2 border-red-500 border-t-transparent rounded-full animate-spin"></div>
              <span className="text-black/70 text-sm">{loadingStage}</span>
            </div>
          </div>
        )}
      </div>

      {error && <div className="mb-3 p-3 bg-red-500/10 text-red-700 text-xs rounded-lg text-center">{error}</div>}

      <div className="pt-4 border-t border-black/10 flex flex-col gap-3">
        <div className="flex gap-2">
          <input
            type="text" value={question} onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && ask(false)}
            placeholder="Ask a quick question..."
            className="flex-1 p-3 rounded-xl bg-black/5 border border-black/20 text-black placeholder-black/40 outline-none focus:ring-2 focus:ring-red-500/50"
            disabled={loading}
          />
          <button onClick={() => ask(false)} disabled={loading || !question.trim()} className="px-6 py-3 bg-red-600 text-white rounded-xl hover:bg-red-700 transition font-medium disabled:opacity-50">Send</button>
        </div>

        {history.filter(m => m.role === 'user').length >= 1 && (
          <button
            onClick={() => ask(true)} disabled={loading}
            className="w-full py-3 bg-black/5 hover:bg-black/10 border border-black/20 rounded-xl transition text-sm font-medium flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
            Generate Comprehensive Final Report
          </button>
        )}
      </div>
    </div>
  );
};

export default BuildingIntelligenceAssistant;
