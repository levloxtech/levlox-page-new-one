import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Play, ArrowDown, X as CloseIcon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAdminContent } from '../context/AdminContentContext';
import { parseVideoUrl, parseImageUrl } from '../utils/videoUtils';
import { AdaptiveThumbnail } from './AdaptiveThumbnail';
import { CleanVideoPlayer } from './CleanVideoPlayer';

interface HeroProps {
  onWatchWorkshopClick?: () => void;
  onBookSlotClick?: () => void;
}

export const Hero: React.FC<HeroProps> = () => {
  const { currentMember } = useTheme();
  const { getContent } = useAdminContent();
  const currentContent = getContent(currentMember.id);
  const parsedVideo = parseVideoUrl(currentContent.heroVideoUrl);
  const thumbnailUrl =
    parseImageUrl(currentContent.heroThumbnailUrl) || parsedVideo.thumbnailUrl || '/rise-above-the-crowd.png';

  const activeSessionKey = `${currentMember.id}:${parsedVideo.embedUrl}`;
  const [playingSessionKey, setPlayingSessionKey] = useState<string | null>(null);
  const isPlaying = Boolean(parsedVideo.embedUrl) && playingSessionKey === activeSessionKey;

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [isPortraitOrSquare, setIsPortraitOrSquare] = useState<boolean>(false);

  const isEmbed = parsedVideo.type === 'gdrive' || parsedVideo.type === 'youtube';

  // Responsive check (only mobile plays Hero video in full screen; desktop stays normal inline)
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Lock body scroll during full-screen Hero playback on mobile
  useEffect(() => {
    if (isPlaying && isMobile) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isPlaying, isMobile]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlayingSessionKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handlePlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!parsedVideo.embedUrl) return;
    setPlayingSessionKey(activeSessionKey);
  };

  const handleStop = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setPlayingSessionKey(null);
  };

  const scrollToCurriculum = () => {
    const el = document.getElementById('curriculum') || document.getElementById('projects');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="hero"
      className="relative pt-8 pb-16 sm:pt-12 sm:pb-20 md:pt-14 md:pb-24 overflow-hidden bg-theme-bg bg-grid-pattern transition-colors duration-300"
    >
      {/* Ambient background light radial glow */}
      <div
        className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[350px] sm:w-[600px] md:w-[850px] h-[300px] sm:h-[400px] blur-[120px] sm:blur-[160px] rounded-full pointer-events-none -z-10 opacity-60"
        style={{
          background: `radial-gradient(circle, ${currentMember.colors.glow} 0%, transparent 70%)`,
        }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Main Headline (Clean 2-Line Desktop + Balanced Mobile) */}
        <h1 className="font-sans text-[22px] min-[390px]:text-[25px] sm:text-[32px] md:text-[31px] lg:text-[41px] xl:text-[48px] font-extrabold tracking-tight text-theme-typo leading-[1.2] sm:leading-[1.15] max-w-6xl mx-auto mb-2.5 sm:mb-3 text-balance">
          <span className="block md:whitespace-nowrap">
            Become an{' '}
            <span style={{ color: currentMember.colors.dominant }}>
              Agentic AI Engineer
            </span>{' '}
            in 45 Days
          </span>
          <span className="block mt-1 sm:mt-1.5 md:whitespace-nowrap">
            with Industrial{' '}
            <span className="whitespace-nowrap">Automation Experience</span>
          </span>
        </h1>

        {/* Money-Back Guarantee Line */}
        <p
          className="font-sans text-[19px] min-[390px]:text-[21px] sm:text-2xl md:text-[28px] lg:text-[34px] font-extrabold tracking-tight mb-4 sm:mb-5 leading-snug"
          style={{ color: currentMember.colors.dominant }}
        >
          Or Get Your Money Back.
        </p>

        {/* Supporting Headline */}
        <p className="font-sans text-sm sm:text-lg md:text-xl font-medium text-theme-textMuted max-w-xl mx-auto mb-8 sm:mb-10 leading-relaxed text-balance">
          Just by spending{' '}
          <span className="font-semibold text-theme-typo">
            2 hours a day
          </span>{' '}
          after work.
        </p>

        {/* VSL Video Container */}
        <div className="relative max-w-[820px] mx-auto group">
          {/* Subtle Ambient Backlight Glow */}
          <div
            className="absolute -inset-1 sm:-inset-2 rounded-2xl sm:rounded-3xl blur-xl sm:blur-2xl opacity-40 group-hover:opacity-70 transition-opacity duration-500 -z-10"
            style={{
              background: `linear-gradient(135deg, ${currentMember.colors.dominant}, ${currentMember.colors.supporting})`,
            }}
          />

          {/* Video Player Card (Desktop plays inline here; Mobile opens full-screen player) */}
          <div className="relative rounded-[22px] bg-[#0B0F19] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25),0_0_0_1px_rgba(226,232,240,0.15)] overflow-hidden border border-theme-border/60">
            <div
              className={`relative w-full ${
                isPortraitOrSquare && !isPlaying ? 'aspect-[4/3] sm:aspect-video' : 'aspect-video'
              } bg-[#090D16] flex items-center justify-center overflow-hidden`}
            >
              {/* Desktop Normal Inline Player */}
              {isPlaying && !isMobile && parsedVideo.embedUrl && (
                <div className="relative w-full h-full z-10">
                  <button
                    type="button"
                    onClick={handleStop}
                    aria-label="Close video"
                    className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-black/70 hover:bg-black/90 text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer"
                  >
                    <CloseIcon className="w-4 h-4" />
                  </button>

                  {isEmbed ? (
                    <iframe
                      src={parsedVideo.embedUrl}
                      title="Levlox Engineering Masterclass"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      className="absolute top-0 left-0 w-full h-full border-0"
                    />
                  ) : (
                    <CleanVideoPlayer
                      src={parsedVideo.embedUrl}
                      accentColor={currentMember.colors.dominant}
                      autoPlay
                      onEnded={() => setPlayingSessionKey(null)}
                    />
                  )}
                </div>
              )}

              {/* Preview Thumbnail & Frosted Play Button */}
              {(!isPlaying || isMobile) && (
                <div
                  onClick={parsedVideo.embedUrl ? () => handlePlay() : undefined}
                  className={`absolute inset-0 flex items-center justify-center z-20 group ${
                    parsedVideo.embedUrl ? 'cursor-pointer' : 'cursor-default'
                  }`}
                  role={parsedVideo.embedUrl ? 'button' : undefined}
                  tabIndex={parsedVideo.embedUrl ? 0 : undefined}
                  aria-label={parsedVideo.embedUrl ? 'Play video' : undefined}
                  onKeyDown={
                    parsedVideo.embedUrl
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handlePlay();
                          }
                        }
                      : undefined
                  }
                >
                  <AdaptiveThumbnail
                    src={thumbnailUrl}
                    alt="Levlox Engineering Masterclass"
                    tintColor={currentMember.colors.contrastBg}
                    onRatioDetected={setIsPortraitOrSquare}
                  />

                  {/* Frosted Play Button (Only when video URL is ready) */}
                  {parsedVideo.embedUrl ? (
                    <div
                      className={`relative z-20 ${
                        isPortraitOrSquare ? 'w-14 h-14 sm:w-[72px] sm:h-[72px]' : 'w-16 h-16 sm:w-20 sm:h-20'
                      } rounded-full bg-[#0F172A]/60 backdrop-blur-md border-[2.5px] border-white/95 text-white flex items-center justify-center pl-1 transition-all duration-200 hover:scale-110 active:scale-95 group-hover:scale-105 cursor-pointer`}
                      style={{
                        boxShadow: `0 8px 32px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.25), 0 0 22px ${currentMember.colors.glow}`,
                      }}
                    >
                      <Play
                        className={`${
                          isPortraitOrSquare ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
                        } fill-white text-white`}
                      />
                    </div>
                  ) : (
                    <div className="relative z-20 px-4 py-1.5 rounded-full bg-black/70 backdrop-blur-md border border-white/25 text-white text-xs font-mono uppercase tracking-wider shadow-lg">
                      Masterclass Video Coming Soon
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* "Explore the Program ↓" Pill Action Button */}
          <div className="flex justify-center mt-6 mb-2">
            <button
              type="button"
              onClick={scrollToCurriculum}
              className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full text-white font-bold text-sm sm:text-base transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-lg cursor-pointer"
              style={{
                backgroundColor: currentMember.colors.dominant,
                boxShadow: `0 10px 25px -4px ${currentMember.colors.glow}, 0 4px 12px rgba(0, 0, 0, 0.1)`,
              }}
            >
              <span>Explore the Program</span>
              <ArrowDown className="w-4 h-4 stroke-[2.5] animate-bounce" />
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated Full-Screen Overlay ONLY for Hero Video on Mobile View */}
      {isPlaying && isMobile && parsedVideo.embedUrl && typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[9999] w-full h-[100dvh] bg-black flex flex-col justify-center items-center overflow-hidden select-none animate-fade-in">
            <button
              type="button"
              onClick={handleStop}
              className="absolute top-4 right-4 z-50 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/80 hover:bg-black text-white text-xs font-bold backdrop-blur-md border border-white/25 shadow-2xl active:scale-95 transition-all cursor-pointer"
              aria-label="Close fullscreen video"
            >
              <CloseIcon className="w-4 h-4" />
              <span>Close</span>
            </button>

            <div className="w-full h-full relative bg-black flex items-center justify-center">
              {isEmbed ? (
                <iframe
                  src={parsedVideo.embedUrl}
                  title="Levlox Engineering Masterclass"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  className="w-full h-full border-0 absolute inset-0"
                />
              ) : (
                <CleanVideoPlayer
                  src={parsedVideo.embedUrl}
                  accentColor={currentMember.colors.dominant}
                  autoPlay
                  allowFullscreenButton={false}
                  onEnded={() => setPlayingSessionKey(null)}
                />
              )}
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
