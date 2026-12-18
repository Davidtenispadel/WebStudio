import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from './components/Header';
import Footer from './components/Footer';
import HomeContent from './components/HomeContent';
import SiteOverview from './components/SiteOverview';
import ProjectModal from './components/ProjectModal';
import SectionView from './components/SectionView';
import { CATEGORIES } from './constants';
import { Project, CategoryGroup, StudioSection } from './types';
import { PATH_TO_SECTION, SECTION_TO_PATH } from './routes';
import { MessageSquare, Send } from 'lucide-react';
import { askStudioAssistant } from './services/geminiService';

const HERO_VIDEOS = [
  'https://res.cloudinary.com/dwealmbfi/video/upload/v1797526373/Untitled_asset_fado8b.mp4',
  'https://res.cloudinary.com/dwealmbfi/video/upload/v1797590014/stadium_roof_drone_shot_mejorado_wa7jy5.mp4',
  'https://res.cloudinary.com/dwealmbfi/video/upload/v1797594110/vuelo_con_dron_hacia_el_edificio_mejorado_Victoria_Gate_edypja.mp4',
  'https://res.cloudinary.com/dwealmbfi/video/upload/v1797526368/Output_1_jszjmg.mp4',
];

const Studio: React.FC = () => {
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const isHome = location.pathname === '/';

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatMessage, setChatMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant'; text: string }[]>([]);
  const [isTyping, setIsTyping] = useState(false);

  // ==== HERO VIDEOS (encadenados 1 → 2 → 3 → 4 → 1 …) ====
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const [activeVideo, setActiveVideo] = useState(0);

  useEffect(() => {
    if (!isHome) return;
    const v = videoRefs.current[activeVideo];
    if (!v) return;
    try { v.currentTime = 0; } catch {}
    v.play().catch(() => {});
  }, [activeVideo, isHome]);

  const handleVideoEnded = (index: number) => {
    setActiveVideo((index + 1) % HERO_VIDEOS.length);
  };

  const activeCategory: CategoryGroup | null = React.useMemo(() => {
    if (isHome) return null;

    let sectionName = PATH_TO_SECTION[location.pathname];

    if (!sectionName && location.pathname.includes('building-intelligence')) {
      sectionName = 'Building Intelligence';
    }

    if (!sectionName) return null;

    return CATEGORIES.find((cat) => cat.name === sectionName || cat.id === sectionName) ?? null;
  }, [location.pathname, isHome]);

  useEffect(() => {
    const isTouch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    if (isTouch) return;

    const cursor = document.getElementById('custom-cursor');
    if (!cursor) return;

    const move = (e: MouseEvent) => {
      cursor.style.left = `${e.clientX}px`;
      cursor.style.top = `${e.clientY}px`;

      const target = e.target as HTMLElement;
      const interactive =
        target.closest('button') ||
        target.closest('a') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('select') ||
        target.closest('.cursor-pointer');

      cursor.classList.toggle('active', Boolean(interactive));
    };

    window.addEventListener('mousemove', move, { passive: true });
    return () => window.removeEventListener('mousemove', move);
  }, []);

  const handleNavClick = useCallback(
    (sectionName: string) => {
      const path = SECTION_TO_PATH[sectionName] ?? '/';
      navigate(path);
      setSelectedProject(null);
    },
    [navigate]
  );

  const handleGoHome = useCallback(() => {
    navigate('/');
    setSelectedProject(null);
  }, [navigate]);

  const handleProjectCardClick = useCallback(
    (project: Project) => {
      if (activeCategory?.name !== StudioSection.STRUCTURE) {
        setSelectedProject(project);
      }
    },
    [activeCategory]
  );

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    const userMsg = chatMessage;
    setChatHistory((prev) => [...prev, { role: 'user', text: userMsg }]);
    setChatMessage('');
    setIsTyping(true);
    const response = await askStudioAssistant(userMsg);
    setChatHistory((prev) => [...prev, { role: 'assistant', text: response || '' }]);
    setIsTyping(false);
  };

  const isDarkBackground = activeCategory?.name === StudioSection.ENQUIRY || isHome;

  return (
    <div
      className={`min-h-screen w-full transition-colors duration-700 
        ${
          activeCategory?.name === StudioSection.ENQUIRY
            ? 'bg-black'
            : isHome
              ? 'bg-white'
              : 'bg-white'
        }
        text-black relative z-0`}
    >
      {/* Desktop: latido 23s. Móvil: barrido 8s lineal derecha → izquierda. */}
      <style>{`
        @keyframes heroBreath {
          0%     { opacity: 0; }
          52.2%  { opacity: 1; }
          60.9%  { opacity: 1; }
          87%    { opacity: 0; }
          100%   { opacity: 0; }
        }
        @keyframes heroSweepMobile {
          0%   { transform: translateX(100vw); }
          100% { transform: translateX(-100vw); }
        }
        .hero-title-anim {
          opacity: 0;
          animation: heroBreath 23s ease-in-out infinite;
          will-change: opacity;
        }
        @media (max-width: 767px) {
          .hero-title-anim {
            opacity: 1;
            animation: heroSweepMobile 8s linear infinite;
            will-change: transform;
          }
        }
      `}</style>

      <h1 className="sr-only">DB+ Architecture | Expert Design, BIM & Planning Services</h1>

      {isHome && (
        <div className="relative h-screen overflow-hidden bg-black">
          {/* ===== VÍDEOS DEL HERO (1 → 2 → 3 → 4 → 1) ===== */}
          {HERO_VIDEOS.map((src, i) => (
            <video
              key={src}
              ref={(el) => { videoRefs.current[i] = el; }}
              src={src}
              muted
              playsInline
              preload="auto"
              onEnded={() => handleVideoEnded(i)}
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
              style={{ opacity: activeVideo === i ? 1 : 0 }}
            />
          ))}

          {/* Capa oscura suave para que el texto blanco siga leyéndose */}
          <div className="absolute inset-0 bg-black/30 z-[5]" />

          {/* HERO TITLE — encima de los vídeos, con su animación intacta */}
          <div className="flex absolute inset-0 items-start md:items-center justify-center pointer-events-none select-none z-10 px-3 md:px-0 pt-40 md:pt-0 overflow-hidden">
            <div className="hero-title-anim">
              <span className="block whitespace-nowrap text-lg sm:text-xl md:text-6xl lg:text-7xl xl:text-8xl tracking-[0.02em] md:tracking-[0.05em] font-light text-white leading-none">
                DB
                <span
                  className="font-thin"
                  style={{ fontSize: '0.5em', verticalAlign: '0.3em', lineHeight: 0 }}
                >
                  +
                </span>{' '}
                Architecture <span className="opacity-60">·</span> Planning{' '}
                <span className="opacity-60">·</span> Design
              </span>
            </div>
          </div>

          {/* HERO BOTTOM */}
          <div className="absolute inset-x-0 bottom-6 md:bottom-8 z-20 text-white px-6 md:px-16">
            <div className="max-w-7xl mx-auto">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-12 items-end">
                <div className="md:col-span-6 lg:col-span-5">
                  <p className="text-[10px] md:text-xs tracking-[0.3em] uppercase text-white/70 mb-3">
                    Corby, Northamptonshire
                  </p>
                  <h2 className="text-2xl md:text-4xl lg:text-5xl font-light leading-[1.05]">
                    Full‑service architecture practice,
                    <br className="hidden md:block" /> from planning permission to
                    completed build.
                  </h2>
                </div>

                <div className="md:col-span-4 lg:col-span-4 md:col-start-7">
                  <p className="text-sm md:text-base text-white/80 leading-relaxed max-w-md md:ml-auto">
                    DB+ designs extensions, new builds and full architectural projects across Northamptonshire, backed by BIM‑led technical delivery and RIBA/ARB‑registered expertise.
                  </p>
                </div>

                <div className="md:col-span-2 lg:col-span-3 flex md:justify-end">
                  <button
                    onClick={() => navigate('/enquiry')}
                    className="bg-white text-black px-6 py-3 rounded-full text-sm font-semibold hover:bg-red-600 hover:text-white transition-all"
                  >
                    Start your project
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="relative z-10">
        <Header
          onNavClick={handleNavClick}
          onGoHomeClick={handleGoHome}
          isDarkBackground={isDarkBackground}
        />

        {activeCategory && (
          <SectionView
            category={activeCategory}
            onProjectClick={handleProjectCardClick}
            isActive={true}
            currentSectionName={activeCategory.name}
            onNavigateToEnquiry={() => navigate('/enquiry')}
          />
        )}

        {isHome && (
          <>
            <SiteOverview onNavigate={(path) => navigate(path)} />
            <HomeContent onNavigate={(path) => navigate(path)} />
            <Footer />
          </>
        )}

        <ProjectModal project={selectedProject} onClose={() => setSelectedProject(null)} />

        {/* WIDGET DE CHAT */}
        <div className="fixed bottom-8 right-8" style={{ zIndex: 60 }}>
          {!isChatOpen ? (
            <button
              onClick={() => setIsChatOpen(true)}
              className="bg-black text-white p-4 rounded-full shadow-2xl hover:scale-110 transition-all flex items-center gap-2"
            >
              <MessageSquare className="w-6 h-6" />
            </button>
          ) : (
            <div
              className="bg-white/90 backdrop-blur-xl w-80 md:w-96 shadow-2xl rounded-2xl flex flex-col border border-white/20 overflow-hidden"
              style={{ height: '500px' }}
            >
              <div className="bg-black p-4 text-white flex justify-between items-center">
                <span className="text-xs font-bold tracking-widest uppercase">DB+ Assistant</span>
                <button
                  onClick={() => setIsChatOpen(false)}
                  className="text-gray-400 hover:text-white"
                >
                  &times;
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scroll bg-gray-50/50">
                {chatHistory.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`p-3 rounded-xl text-xs font-medium leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-black text-white rounded-br-none'
                          : 'bg-white border border-gray-100 text-gray-700 shadow-sm rounded-bl-none'
                      }`}
                      style={{ maxWidth: '80%' }}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
                {isTyping && (
                  <div className="flex justify-start">
                    <div className="bg-white border border-gray-100 p-3 rounded-xl shadow-sm">
                      <div className="flex gap-1">
                        <div className="w-1 h-1 bg-gray-400 rounded-full animate-bounce"></div>
                        <div className="w-1 h-1 bg-gray-400 rounded-full animate-bounce delay-75"></div>
                        <div className="w-1 h-1 bg-gray-400 rounded-full animate-bounce delay-150"></div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <form onSubmit={handleSendMessage} className="p-4 border-t border-gray-100 bg-white">
                <div className="relative">
                  <input
                    type="text"
                    value={chatMessage}
                    onChange={(e) => setChatMessage(e.target.value)}
                    placeholder="Enquire about services..."
                    className="w-full pl-4 pr-10 py-2 bg-gray-100 rounded-sm text-xs focus:outline-none focus:ring-1 focus:ring-black"
                  />
                  <button type="submit" className="absolute right-2 top-2 p-1 text-black">
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Studio;
