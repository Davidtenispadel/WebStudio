import React, { useState, useEffect, useRef } from 'react';
import { X, Menu } from 'lucide-react';
import { CATEGORIES } from '../constants';
import { StudioSection } from '../types';

interface HeaderProps {
  onNavClick: (section: string) => void;
  onGoHomeClick: () => void;
  isDarkBackground: boolean;
}

const Header: React.FC<HeaderProps> = ({
  onNavClick,
  onGoHomeClick,
  isDarkBackground,
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isLandscape, setIsLandscape] = useState(false);

  const clickSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const checkOrientation = () => {
      setIsLandscape(window.innerWidth > window.innerHeight);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  const playClickSound = () => {
    // Sonido de clic desactivado
  };

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (!mobile && isMenuOpen) {
        setIsMenuOpen(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isMenuOpen]);

  const handleMenuItemClick = (section: string) => {
    playClickSound();
    onNavClick(section);
    setIsMenuOpen(false);
  };

  const handleMenuButtonClick = () => {
    playClickSound();
    setIsMenuOpen(!isMenuOpen);
  };

  const handleCloseMenuClick = () => {
    playClickSound();
    setIsMenuOpen(false);
  };

  const handleOverlayClick = () => {
    playClickSound();
    setIsMenuOpen(false);
  };

  const handleDbPlusLogoClick = () => {
    playClickSound();
    if (isMobile) {
      setIsMenuOpen((prev) => !prev);
    } else {
      onGoHomeClick();
    }
  };

  const handleMobileHeaderHome = () => {
    playClickSound();
    onGoHomeClick();
    setIsMenuOpen(false);
  };

  const navLinkColorClass = isDarkBackground
    ? 'text-white/70 hover:text-white'
    : 'text-gray-500 hover:text-red-600';

  const menuWidth = isLandscape ? '55%' : '75%';
  const menuMaxWidth = isLandscape ? '240px' : '280px';
  const buttonPadding = isLandscape ? 'py-1' : 'py-2';
  const buttonTextSize = isLandscape ? 'text-xs' : 'text-base';
  const buttonGap = isLandscape ? 'gap-0' : 'gap-1';
  const containerPadding = isLandscape ? 'p-2' : 'p-4';
  const navPadding = isLandscape ? 'p-2 pt-1' : 'p-4 pt-3';

  const isBuildingIntelligence = (name: string) =>
    name === 'Building Intelligence';

  return (
    <>
      {/* Pulso de Building Intelligence: escala + color rojo (sin desactivar en Reduce Motion) */}
      <style>{`
        @keyframes biPulse {
          0%, 100% { transform: scale(1); }
          50%      { transform: scale(1.10); color: #dc2626; }
        }
        @keyframes biPulseBg {
          0%, 100% { background-color: rgba(220,38,38,0); }
          50%      { background-color: rgba(220,38,38,0.10); }
        }
        .bi-pulse {
          transform-origin: center;
          border-radius: 6px;
          animation: biPulse 1.6s ease-in-out infinite, biPulseBg 1.6s ease-in-out infinite;
          will-change: transform, color, background-color;
        }
      `}</style>

      <header
        className={`fixed top-0 left-0 w-full backdrop-blur-md border-b transition-colors duration-500 ${
          isDarkBackground
            ? 'bg-black/50 border-white/10'
            : 'bg-white/40 border-black/[0.05]'
        }`}
        style={{ zIndex: 9999 }}
      >
        <div className="max-w-7xl mx-auto px-10 h-24 flex items-center justify-between">
          {/* LOGO */}
          <div
            className="flex items-center gap-1 cursor-pointer select-none active:scale-95 transition-transform duration-75"
            onClick={handleDbPlusLogoClick}
            aria-label="Go to home page"
          >
            <span className={`text-3xl font-light tracking-tighter transition-colors ${isDarkBackground ? 'text-white' : 'text-black'}`}>DB</span>
            <span className={`text-2xl font-thin transition-colors ${isDarkBackground ? 'text-white/50' : 'text-gray-400'}`}>+</span>
          </div>

          {/* DESKTOP NAV */}
          <nav className="hidden md:flex items-center gap-10 text-[12px] tracking-[0.15em] font-light">
            {CATEGORIES.map((category) => {
              const bi = isBuildingIntelligence(category.name);
              return (
                <button
                  key={category.id}
                  onClick={() => handleMenuItemClick(category.name)}
                  className={`${navLinkColorClass} ${
                    bi
                      ? 'bi-pulse'
                      : 'transition-all hover:scale-105 active:scale-95'
                  }`}
                >
                  {category.name === StudioSection.ENQUIRY ? 'Contact' : category.name}
                </button>
              );
            })}
          </nav>

          {/* Botón hamburguesa móvil */}
          <button
            className="md:hidden p-2 active:scale-90 transition-transform duration-75"
            onClick={handleMenuButtonClick}
            aria-label="Open menu"
          >
            <Menu className={`w-6 h-6 transition-colors ${isDarkBackground ? 'text-white' : 'text-black'}`} />
          </button>
        </div>
      </header>

      {/* MOBILE SIDE MENU */}
      <div
        className="fixed top-0 left-0 bg-white shadow-xl transition-transform duration-500 ease-in-out md:hidden"
        style={{
          zIndex: 10000,
          transform: isMenuOpen && isMobile ? 'translateX(0)' : 'translateX(-100%)',
          top: '96px',
          left: 0,
          right: 'auto',
          bottom: 0,
          width: menuWidth,
          maxWidth: menuMaxWidth,
          minWidth: '200px',
          backgroundColor: 'white',
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        <div className={`flex items-center justify-between gap-2 border-b border-black/5 ${containerPadding}`}>
          <button
            type="button"
            onClick={handleMobileHeaderHome}
            className={`text-left ${
              isLandscape ? 'text-xs' : 'text-sm'
            } font-light tracking-[0.03em] text-black leading-tight whitespace-normal hover:text-red-600 active:scale-95 transition-all`}
            aria-label="Go to home page"
          >
            DB<span className="text-black font-normal">+</span> Architecture · Planning · Design
          </button>
          <button
            onClick={handleCloseMenuClick}
            className="p-1.5 rounded-full hover:bg-gray-100 active:scale-90 transition-all duration-75 shrink-0"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className={`flex flex-col ${navPadding} ${buttonGap}`}>
          {CATEGORIES.map((category) => {
            const bi = isBuildingIntelligence(category.name);
            return (
              <button
                key={category.id}
                onClick={() => handleMenuItemClick(category.name)}
                className={`text-left ${buttonTextSize} tracking-[0.03em] ${buttonPadding} px-2 hover:text-red-600 active:scale-105 active:bg-gray-50 transition-all duration-75 rounded-md ${
                  bi ? 'bi-pulse' : ''
                }`}
                style={{ WebkitTapHighlightColor: 'rgba(0,0,0,0.05)' }}
              >
                {category.name === StudioSection.ENQUIRY ? 'Contact' : category.name}
              </button>
            );
          })}
          <div style={{ height: isLandscape ? 15 : 20 }} />
        </nav>
      </div>

      {/* OVERLAY MÓVIL */}
      <div
        className={`fixed left-0 right-0 bottom-0 bg-black/50 transition-opacity md:hidden ${
          isMenuOpen && isMobile ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        style={{ zIndex: 9000, top: '96px' }}
        onClick={handleOverlayClick}
        aria-hidden={!isMenuOpen}
      />
    </>
  );
};

export default Header;
