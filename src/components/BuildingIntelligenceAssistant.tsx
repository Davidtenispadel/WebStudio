import React, { useRef, useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";

const API_ENDPOINT = "/api/building-intelligence";

type ChatMessage = { role: "user" | "assistant"; text?: string; data?: any; type?: "chat" | "report"; };
type Jurisdiction = "auto" | "uk" | "es" | "sco" | "wal" | "nir";

const MAX_VISIBLE_MESSAGES = 4;

const clampStyle = (lines: number): React.CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const BuildingIntelligenceAssistant: React.FC = () => {
  const navigate = useNavigate();

  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [jurisdiction, setJurisdiction] = useState<Jurisdiction>("auto");
  const [expandedReports, setExpandedReports] = useState<Set<number>>(new Set());

  const rootRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const guardRef = useRef<{
    el: HTMLElement;
    top: number;
    winY: number;
    handler: () => void;
    prevBehavior: string;
    intervalId: number | null;
  } | null>(null);

  useEffect(() => {
    console.log("%c[BI Chat] v15 — chat + tools section", "color:#e11d48;font-weight:bold;font-size:12px");
  }, []);

  const findScrollableAncestor = (el: HTMLElement | null): HTMLElement | null => {
    let node = el?.parentElement ?? null;
    while (node) {
      const style = window.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY)) return node;
      node = node.parentElement;
    }
    return null;
  };

  useEffect(() => {
    const ancestor = findScrollableAncestor(rootRef.current);
    if (!ancestor) return;
    const prev = ancestor.style.overflowAnchor;
    ancestor.style.overflowAnchor = "none";
    return () => {
      ancestor.style.overflowAnchor = prev;
    };
  }, []);

  const startScrollGuard = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const ancestor = findScrollableAncestor(rootRef.current);
    if (!ancestor) return;

    const top = ancestor.scrollTop;
    const winY = window.scrollY;
    const prevBehavior = ancestor.style.scrollBehavior;

    ancestor.style.scrollBehavior = "auto";
    ancestor.style.overflowAnchor = "none";

    const handler = () => {
      if (ancestor.scrollTop !== top) ancestor.scrollTop = top;
      if (window.scrollY !== winY) window.scrollTo(0, winY);
    };
    ancestor.addEventListener("scroll", handler, { passive: true });
    window.addEventListener("scroll", handler, { passive: true });

    const intervalId = window.setInterval(() => {
      if (ancestor.scrollTop !== top) ancestor.scrollTop = top;
      if (window.scrollY !== winY) window.scrollTo(0, winY);
    }, 80);

    guardRef.current = { el: ancestor, top, winY, handler, prevBehavior, intervalId };
  }, []);

  const stopScrollGuard = useCallback(() => {
    const g = guardRef.current;
    if (!g) return;
    g.el.removeEventListener("scroll", g.handler);
    window.removeEventListener("scroll", g.handler);
    if (g.intervalId !== null) clearInterval(g.intervalId);
    g.el.style.scrollBehavior = g.prevBehavior;
    g.el.scrollTop = g.top;
    window.scrollTo(0, g.winY);
    guardRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopScrollGuard();
    };
  }, [stopScrollGuard]);

  useEffect(() => {
    const c = messagesContainerRef.current;
    if (c) c.scrollTop = c.scrollHeight;
  }, [history, loading]);

  const toggleReport = (idx: number) => {
    setExpandedReports((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const pollResult = async (jobId: string, isReport: boolean) => {
    try {
      const res = await fetch(`${API_ENDPOINT}?job_id=${jobId}`, { method: "GET" });

      const rawText = await res.text();
      let data: any = null;
      try { data = rawText ? JSON.parse(rawText) : null; } catch { data = null; }

      if (!data) {
        setError("Error 502: El túnel de Cloudflare está caído o la URL (PC_URL) es incorrecta.");
        setLoading(false);
        stopScrollGuard();
        return;
      }

      if (data.state === "pending") {
        setLoadingStage(data.stage === "searching" ? "Searching PDFs..." : "Writing response...");
        setTimeout(() => pollResult(jobId, isReport), 2000);
      } else if (data.state === "done") {
        const result = data.result;
        if (result.type === "chat") {
          setHistory((prev) => [...prev, { role: "assistant", type: "chat", text: result.text }]);
        } else {
          setHistory((prev) => [...prev, { role: "assistant", type: "report", data: result.data }]);
        }
        setLoading(false);
        setTimeout(() => stopScrollGuard(), 900);
      } else if (data.state === "error") {
        setError(`Error del servidor local: ${data.result?.error || "Desconocido"}`);
        setLoading(false);
        setTimeout(() => stopScrollGuard(), 300);
      } else {
        setError(`Estado inesperado de la IA: ${data.state}`);
        setLoading(false);
        setTimeout(() => stopScrollGuard(), 300);
      }
    } catch (err) {
      setError("Conexión perdida con el servidor local.");
      setLoading(false);
      stopScrollGuard();
    }
  };

  const ask = async (isFinalReport = false) => {
    const trimmed = question.trim();
    if ((!trimmed && !isFinalReport) || loading) return;

    startScrollGuard();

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
          jurisdiction,
          history: newHistory.map((m) => ({ role: m.role, content: m.text || "Report generated." })),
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
      stopScrollGuard();
    }
  };

  const jurisdictionLabel: Record<Jurisdiction, string> = {
    auto: "Auto",
    uk: "UK",
    es: "Spain",
    sco: "Scotland",
    wal: "Wales",
    nir: "NI",
  };

  const jurisdictions: Jurisdiction[] = ["auto", "uk", "es"];

  const visibleHistory = history.slice(-MAX_VISIBLE_MESSAGES);
  const firstVisibleIndex = Math.max(0, history.length - visibleHistory.length);

  const scrollToGuides = () => {
    const el = document.getElementById("green-energy-guides");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="w-full">
      {/* ============ BLOQUE INTRO ============ */}
      <div className="max-w-4xl mb-12">
        <p className="text-[10px] uppercase tracking-[0.3em] text-black/50 mb-3">
          Building Intelligence
        </p>
        <h2 className="text-2xl md:text-3xl font-light leading-tight mb-5">
          An AI-powered assistant for homeowners, developers, architects and construction professionals
        </h2>
        <p className="text-base md:text-lg text-black/70 leading-relaxed">
          Ask questions about house extensions, loft conversions, new-build homes, planning
          permission, permitted development rights, fire safety, drainage, ventilation, structural
          design, energy systems, materials, sustainability and construction technology.
        </p>
      </div>

      {/* ============ SECCIÓN NORMATIVA ============ */}
      <div className="max-w-4xl mb-12 pt-8 border-t border-black/10">
        <h3 className="text-xl md:text-2xl font-light leading-tight mb-4">
          An AI assistant that answers from the actual building regulations
        </h3>
        <p className="text-sm md:text-base text-black/70 leading-relaxed">
          Ask a question about building regulations and get the correct answer — with the exact
          document, page and quote. Designed for homeowners, architects, building technicians and
          developers, it covers extensions, new builds, accessibility, fire safety, energy
          efficiency and more, straight from the official codes.
        </p>
      </div>

      {/* ============ DOS COLUMNAS: FIABILIDAD / ACTUALIZACIÓN ============ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 max-w-4xl mb-12">
        <div className="border-l-2 border-red-600 pl-4">
          <p className="text-black font-medium mb-2 text-sm">Why it is reliable</p>
          <p className="text-sm text-black/70 leading-relaxed">
            The knowledge base is classified by <strong className="text-black">jurisdiction</strong>{" "}
            (UK, EU, Spain, …). The assistant searches only within the regulations of the selected
            country, so codes from different countries are never mixed. Every answer quotes the
            exact article and verifies the quote against the loaded PDFs — if the code does not
            cover the question, the assistant says so instead of inventing an answer.
          </p>
        </div>

        <div className="border-l-2 border-black/20 pl-4">
          <p className="text-black font-medium mb-2 text-sm">Regulations, continuously updated</p>
          <p className="text-sm text-black/70 leading-relaxed">
            More countries and national codes are added continuously to the knowledge base. Use
            the <strong className="text-black">Regulations</strong> selector below the chat title
            to choose the jurisdiction the answer should come from, or leave it on{" "}
            <strong className="text-black">Auto</strong>.
          </p>
        </div>
      </div>

      {/* ============ FUTURO / RAZONAMIENTO ============ */}
      <div className="max-w-4xl mb-12">
        <p className="text-sm md:text-base text-black/70 leading-relaxed mb-4">
          The goal is not only to provide answers, but to explain the reasoning behind them. The
          system is being developed to analyse technical guidance, regulations, standards and
          building knowledge while identifying the sources used to support every response.
        </p>
        <p className="text-sm md:text-base text-black/70 leading-relaxed">
          Future versions of the assistant will provide references to building regulations,
          planning guidance, approved documents, technical standards and source documentation,
          enabling users to understand the basis of every recommendation and identify potential
          risks, uncertainties and areas requiring professional judgement.
        </p>
      </div>

      {/* ============ PREGUNTAS TÍPICAS ============ */}
      <div className="max-w-4xl mb-12">
        <p className="text-black font-medium mb-4 text-sm">Typical questions may include:</p>
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2 text-sm text-black/70 leading-relaxed">
          {[
            "Can I build a 3 metre rear extension?",
            "Do I need planning permission?",
            "What insulation thickness should I use?",
            "Should I install an air source heat pump?",
            "What fire separation is required?",
            "Can I convert my loft?",
            "What ventilation strategy is most appropriate?",
            "Which construction system is best for my project?",
          ].map((q) => (
            <li key={q} className="flex items-start gap-2">
              <span className="text-red-600 leading-none mt-1">·</span>
              <span>{q}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* ============ CHAT BOX ============ */}
      <div
        ref={rootRef}
        className="bg-white text-black rounded-2xl p-3 shadow-2xl border border-black/10 flex flex-col"
        style={{
          height: 320,
          maxHeight: 320,
          overflow: "hidden",
          overflowAnchor: "none",
          overscrollBehavior: "contain",
        }}
      >
        <div className="mb-2" style={{ flexShrink: 0 }}>
          <h2 className="text-lg font-light mb-0.5">DB+ Analyst Chat</h2>
        </div>

        {/* Selector de jurisdicción */}
        <div className="mb-2 flex items-center gap-1.5 flex-wrap" style={{ flexShrink: 0 }}>
          <span className="text-[10px] uppercase tracking-[0.15em] text-black/50">Regulations</span>
          <div className="flex gap-1">
            {jurisdictions.map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setJurisdiction(j)}
                className={`px-2.5 py-1 text-[11px] rounded-full transition-all ${
                  jurisdiction === j
                    ? "bg-red-600 text-white"
                    : "bg-black/5 text-black/70 hover:bg-black/10"
                }`}
              >
                {jurisdictionLabel[j]}
              </button>
            ))}
          </div>
          <span className="text-[10px] text-black/40 ml-1 truncate">
            {jurisdiction === "auto"
              ? "auto · UK default · more countries coming"
              : jurisdiction === "uk"
                ? "EU + UK · more countries coming"
                : jurisdiction === "es"
                  ? "EU + Spain · more countries coming"
                  : `EU + ${jurisdictionLabel[jurisdiction]}`}
          </span>
        </div>

        {/* Lista de mensajes */}
        <div
          ref={messagesContainerRef}
          className="pr-2 space-y-1.5 custom-scroll mb-2"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            overflowAnchor: "none",
            overscrollBehavior: "contain",
          }}
        >
          {visibleHistory.map((msg, i) => {
            const realIndex = firstVisibleIndex + i;
            if (msg.role === "user") {
              return (
                <div key={realIndex} className="flex justify-end">
                  <div
                    className="bg-red-600 text-white px-3 py-1.5 rounded-xl rounded-br-none max-w-[85%] font-medium text-[12px]"
                    style={clampStyle(1)}
                    title={msg.text}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.type === "chat") {
              return (
                <div key={realIndex} className="flex justify-start">
                  <div
                    className="bg-black/5 border border-black/10 rounded-xl rounded-bl-none p-2.5 max-w-[90%] text-black/90 leading-snug text-[12px]"
                    style={clampStyle(2)}
                    title={msg.text}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            }

            const isExpanded = expandedReports.has(realIndex);
            const scenarios = msg.data?.scenarios || [];

            return (
              <div key={realIndex} className="flex justify-start">
                <div className="bg-black/5 border border-black/10 rounded-xl rounded-bl-none p-3 w-full max-w-[95%] text-[12px]">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-red-600 font-semibold text-[12px]">Comprehensive Report</h3>
                    <button
                      type="button"
                      onClick={() => toggleReport(realIndex)}
                      className="text-[11px] px-2 py-0.5 rounded bg-black/5 hover:bg-black/10 text-black/70"
                    >
                      {isExpanded ? "Hide" : "Show full report"}
                    </button>
                  </div>

                  <p
                    className="text-black/90 leading-snug text-[12px] mt-1"
                    style={clampStyle(isExpanded ? 99 : 2)}
                  >
                    {msg.data?.summary}
                  </p>

                  {isExpanded && scenarios.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {scenarios.map((s: any, idx: number) => (
                        <div key={idx} className="bg-black/5 rounded-md p-2 border border-black/5">
                          <h4 className="text-red-600 font-bold text-[12px] mb-1">{s.scenario}</h4>
                          <p className="text-[11px] text-black/60 mb-1">Applies when: {s.applies_when}</p>
                          <p className="text-black font-medium text-[12px] mb-1">{s.requirement}</p>
                          <blockquote className="text-[11px] text-black/50 border-l-2 border-red-500 pl-2 italic">
                            "{s.quote}"
                          </blockquote>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-black/5 border border-black/10 rounded-xl rounded-bl-none p-2.5 flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-red-500 border-t-transparent rounded-full animate-spin"></div>
                <span className="text-black/70 text-[12px]">{loadingStage}</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mb-2 p-2 bg-red-500/10 text-red-700 text-[11px] rounded-md text-center" style={{ flexShrink: 0 }}>
            {error}
          </div>
        )}

        <div className="pt-2 border-t border-black/10 flex flex-col gap-2" style={{ flexShrink: 0 }}>
          <div className="flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && ask(false)}
              placeholder="Ask a quick question..."
              className="flex-1 p-2 rounded-lg bg-black/5 border border-black/20 text-black placeholder-black/40 outline-none focus:ring-2 focus:ring-red-500/50 text-[12px]"
              disabled={loading}
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ask(false)}
              disabled={loading || !question.trim()}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition font-medium disabled:opacity-50 text-[12px]"
            >
              Send
            </button>
          </div>

          {history.filter((m) => m.role === "user").length >= 1 && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => ask(true)}
              disabled={loading}
              className="w-full py-1.5 bg-black/5 hover:bg-black/10 border border-black/20 rounded-lg transition text-[12px] font-medium flex items-center justify-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Generate Comprehensive Final Report
            </button>
          )}
        </div>
      </div>

      {/* ============ HERRAMIENTAS PARA SISTEMAS ENERGÉTICOS ============ */}
      <div className="max-w-4xl mt-12 pt-8 border-t border-black/10">
        <p className="text-[10px] uppercase tracking-[0.3em] text-black/50 mb-3">
          Tools
        </p>
        <h3 className="text-xl md:text-2xl font-light leading-tight mb-4">
          Tools to plan and study your own energy systems
        </h3>
        <p className="text-sm md:text-base text-black/70 leading-relaxed mb-6">
          Interactive calculators and technical guides to help you size and understand your own
          energy systems — solar PV, battery storage, wind and home energy management — before
          committing to a design or a purchase. Run the numbers, check the options, and gather
          information at your own pace.
        </p>

        {/* Calculadora principal */}
        <button
          type="button"
          onClick={() => navigate("/solar-calculator")}
          className="group w-full md:w-auto text-left bg-black/[0.03] hover:bg-black/[0.06] border border-black/10 hover:border-red-600 rounded-xl p-4 md:p-5 transition-all mb-4"
        >
          <p className="text-black font-medium text-base mb-1 flex items-center justify-between gap-3">
            Solar Panel Layout Calculator
            <span className="text-red-600 text-lg group-hover:translate-x-1 transition-transform">→</span>
          </p>
          <p className="text-sm text-black/60 leading-relaxed">
            Design your solar array, calculate ROI and check how many panels fit on your roof.
          </p>
        </button>

        {/* Guías disponibles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { title: "Solar Panels", desc: "Photovoltaic technology guide" },
            { title: "Batteries", desc: "Energy storage systems" },
            { title: "Home Energy Management", desc: "Digital Twin, monitoring and intelligent control" },
            { title: "Wind Turbines", desc: "Wind energy generation" },
          ].map((g) => (
            <button
              key={g.title}
              type="button"
              onClick={scrollToGuides}
              className="group text-left bg-black/[0.03] hover:bg-black/[0.06] border border-black/10 hover:border-red-600 rounded-xl p-3 transition-all"
            >
              <p className="text-black font-medium text-sm mb-0.5 flex items-center justify-between gap-2">
                {g.title}
                <span className="text-black/30 text-sm group-hover:text-red-600 transition-colors">↓</span>
              </p>
              <p className="text-xs text-black/60 leading-relaxed">{g.desc}</p>
            </button>
          ))}
        </div>

        <p className="text-xs text-black/40 leading-relaxed mt-4">
          The full guides and technical detail are available below in the{" "}
          <span className="text-black/60">Green Energy</span> section.
        </p>
      </div>
    </div>
  );
};

export default BuildingIntelligenceAssistant;
