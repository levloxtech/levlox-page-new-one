import React, { useState, useEffect, useRef } from 'react';
import { Play, Users, X as CloseIcon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAdminContent } from '../context/AdminContentContext';
import { parseVideoUrl, parseImageUrl } from '../utils/videoUtils';
import { AdaptiveThumbnail } from './AdaptiveThumbnail';

interface PreviousWorkshopProps {
  onWatchVideo?: () => void;
}

export const PreviousWorkshop: React.FC<PreviousWorkshopProps> = () => {
  const { currentMember } = useTheme();
  const { getContent } = useAdminContent();
  const currentContent = getContent(currentMember.id);
  const prevWorkshop = currentContent.previousWorkshop;
  const parsedVideo = parseVideoUrl(prevWorkshop.videoUrl);
  const isEmbed = parsedVideo.type === 'gdrive' || parsedVideo.type === 'youtube';

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [isPortraitOrSquare, setIsPortraitOrSquare] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Responsive check
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Body scroll lock during full screen on mobile
  useEffect(() => {
    if (isPlaying && isMobile && isEmbed) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isPlaying, isMobile, isEmbed]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPlaying(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handlePlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!parsedVideo.embedUrl) return;

    setIsPlaying(true);

    if (!isEmbed && videoRef.current) {
      const p = videoRef.current.play();
      if (p !== undefined) p.catch(() => {});

      if (isMobile) {
        if (videoRef.current.requestFullscreen) {
          videoRef.current.requestFullscreen().catch(() => {});
        } else if ((videoRef.current as any).webkitEnterFullscreen) {
          try {
            (videoRef.current as any).webkitEnterFullscreen();
          } catch {}
        } else if ((videoRef.current as any).webkitRequestFullscreen) {
          try {
            (videoRef.current as any).webkitRequestFullscreen();
          } catch {}
        }
      }
    }
  };

  return (
    <section
      id="previous-workshop"
      className="py-20 sm:py-24 bg-theme-bg relative border-t border-theme-border transition-colors duration-300 overflow-hidden"
    >
      {/* Background ambient lighting */}
      <div
        className="absolute bottom-10 left-1/2 -translate-x-1/2 w-[500px] h-[300px] blur-[150px] rounded-full pointer-events-none -z-10 opacity-30"
        style={{
          background: `radial-gradient(circle, ${currentMember.colors.glow} 0%, transparent 70%)`,
        }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center mb-10 sm:mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono font-bold tracking-wider mb-3 bg-theme-surface border border-theme-border">
            <span
              className="w-2 h-2 rounded-full"
              style={{ backgroundColor: currentMember.colors.dominant }}
            />
            <span className="text-theme-typo">LIVE WORKSHOP ARCHIVE</span>
          </div>
          <h2 className="font-sans text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-theme-typo leading-tight">
            Previous Workshop
          </h2>
          <p className="mt-3 text-theme-textMuted text-sm sm:text-base max-w-2xl mx-auto">
            Missed {currentMember.memberName}&apos;s last live engineering masterclass? Watch the full recorded session breaking down industrial agent architecture.
          </p>
        </div>

        {/* Video Player Card (16:9 System View Card) */}
        <div className="relative max-w-[820px] mx-auto group">
          {/* Subtle Ambient Backlight Glow */}
          <div
            className="absolute -inset-1 sm:-inset-2 rounded-2xl sm:rounded-3xl blur-xl sm:blur-2xl opacity-40 group-hover:opacity-70 transition-opacity duration-500 -z-10"
            style={{
              background: `linear-gradient(135deg, ${currentMember.colors.dominant}, ${currentMember.colors.supporting})`,
            }}
          />

          {/* Video Player Card */}
          <div
            ref={containerRef}
            className="relative rounded-[22px] bg-[#0B0F19] shadow-[0_24px_60px_-12px_rgba(15,23,42,0.25),0_0_0_1px_rgba(226,232,240,0.15)] overflow-hidden border border-theme-border/60"
          >
            <div
              className={`relative w-full ${
                isPortraitOrSquare && parsedVideo.thumbnailUrl && !isPlaying
                  ? 'aspect-[4/3] sm:aspect-video'
                  : 'aspect-video'
              } bg-[#090D16] flex items-center justify-center overflow-hidden`}
            >
              {/* Direct MP4/Video Tag */}
              {parsedVideo.embedUrl && !isEmbed && (
                <video
                  ref={videoRef}
                  src={parsedVideo.embedUrl}
                  controls
                  playsInline
                  onEnded={() => setIsPlaying(false)}
                  className={`absolute top-0 left-0 w-full h-full object-contain bg-black ${
                    isPlaying ? 'opacity-100 z-10 pointer-events-auto' : 'opacity-0 z-0 pointer-events-none'
                  }`}
                />
              )}

              {/* Google Drive / YouTube Iframe on Desktop */}
              {isPlaying && isEmbed && !isMobile && parsedVideo.embedUrl && (
                <iframe
                  src={parsedVideo.embedUrl}
                  title="Previous Workshop Recording"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="absolute top-0 left-0 w-full h-full border-0 z-10"
                />
              )}

              {/* Preview Thumbnail and Frosted Play Button */}
              {!isPlaying && (
                <div
                  onClick={() => handlePlay()}
                  className="absolute inset-0 cursor-pointer flex flex-col items-center justify-center z-20 group p-4 text-center"
                  role="button"
                  tabIndex={0}
                  aria-label="Play recorded workshop"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handlePlay();
                    }
                  }}
                >
                  {(() => {
                    const workshopThumb = parseImageUrl(prevWorkshop.thumbnailUrl) || parsedVideo.thumbnailUrl;
                    return workshopThumb ? (
                      <AdaptiveThumbnail
                        src={workshopThumb}
                        alt="Workshop Recording Thumbnail"
                        tintColor={currentMember.colors.contrastBg}
                        onRatioDetected={setIsPortraitOrSquare}
                        bottomGradient
                      />
                    ) : (
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#1E293B_0%,#090D16_100%)]" />
                    );
                  })()}

                  {/* Frosted Play Button */}
                  <div
                    className="relative z-20 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#0F172A]/60 backdrop-blur-md border-[2.5px] border-white/95 text-white flex items-center justify-center pl-1 transition-all duration-200 hover:scale-110 active:scale-95 group-hover:scale-105 cursor-pointer mb-3"
                    style={{
                      boxShadow: `0 8px 32px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.25), 0 0 20px ${currentMember.colors.glow}`,
                    }}
                  >
                    <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-white text-white" />
                  </div>

                  {/* Workshop Title Preview Overlay */}
                  <div className="relative z-20 max-w-lg pointer-events-none">
                    <span
                      className="text-[10px] sm:text-xs font-mono uppercase tracking-widest block mb-1 font-bold"
                      style={{ color: currentMember.colors.dominant }}
                    >
                      FULL RECORDING ARCHIVE
                    </span>
                    <h3 className="text-xs sm:text-base md:text-lg font-bold text-white mb-2 leading-snug drop-shadow-md line-clamp-2">
                      {prevWorkshop.projectName || 'How We Built an Autonomous RAG Pipeline With Self-Correction'}
                    </h3>
                    <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] sm:text-xs text-slate-300">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/40 border border-white/10 backdrop-blur-xs">
                        <Users className="w-3 h-3" style={{ color: currentMember.colors.dominant }} />
                        {prevWorkshop.attendeesCount}+ Engineers Attended
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-black/40 border border-white/10 backdrop-blur-xs">
                        {prevWorkshop.duration}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Button */}
          <div className="text-center mt-6 sm:mt-8">
            <button
              onClick={() => handlePlay()}
              className="w-full sm:w-auto px-8 py-3.5 sm:py-4 rounded-xl text-white font-bold text-xs sm:text-sm tracking-wider uppercase transition-all shadow-xl hover:scale-[1.02] active:scale-[0.98] inline-flex items-center justify-center gap-3 cursor-pointer"
              style={{ backgroundColor: currentMember.colors.dominant }}
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Watch Previous Workshop</span>
            </button>
          </div>
        </div>
      </div>

      {/* Fallback Full-Screen Overlay for Google Drive iframes on mobile */}
      {isPlaying && isMobile && isEmbed && (
        <div className="fixed inset-0 z-[9999] w-full h-[100dvh] bg-black flex flex-col justify-center items-center overflow-hidden select-none animate-fade-in">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setIsPlaying(false);
            }}
            className="absolute top-4 right-4 z-50 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/80 hover:bg-black text-white text-xs font-bold backdrop-blur-md border border-white/25 shadow-2xl active:scale-95 transition-all cursor-pointer"
            aria-label="Close fullscreen video"
          >
            <CloseIcon className="w-4 h-4" />
            <span>Close</span>
          </button>

          <div className="w-full h-full relative bg-black flex items-center justify-center">
            {parsedVideo.embedUrl && (
              <iframe
                src={parsedVideo.embedUrl}
                title="Previous Workshop Recording"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0 absolute inset-0"
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
};
