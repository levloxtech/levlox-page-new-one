import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Play, Star, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAdminContent } from '../context/AdminContentContext';
import { parseVideoUrl, parseImageUrl, getGoogleDriveFallbackImageUrl } from '../utils/videoUtils';
import { CleanVideoPlayer } from './CleanVideoPlayer';

export const Testimonials: React.FC = () => {
  const { currentMember } = useTheme();
  const { getContent } = useAdminContent();
  const currentContent = getContent(currentMember.id);
  const testimonials = currentContent.testimonials;
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const [playingId, setPlayingId] = useState<string | null>(null);
  const activeSessionId = playingId;
  const selectedItem = testimonials.find((t) => `${currentMember.id}:${t.id}` === activeSessionId) || null;

  useEffect(() => {
    if (!selectedItem) {
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPlayingId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedItem]);

  const scroll = (direction: 'left' | 'right') => {
    if (!scrollContainerRef.current) return;
    const scrollAmount = 290;
    scrollContainerRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth',
    });
  };

  return (
    <section id="testimonials" className="py-16 sm:py-20 bg-theme-bg relative border-t border-theme-border transition-colors duration-300 overflow-hidden">
      {/* Background ambient lighting */}
      <div
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] blur-[140px] rounded-full pointer-events-none -z-10 opacity-50"
        style={{ background: currentMember.colors.glow }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header - Centered */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          <h2 className="font-sans text-2xl sm:text-4xl md:text-5xl font-extrabold text-theme-typo tracking-tight leading-tight">
            Can I Become an{' '}
            <span style={{ color: currentMember.colors.dominant }}>
              Agentic AI Engineer?
            </span>
          </h2>
          <p className="mt-2 text-theme-textMuted text-sm sm:text-base font-normal max-w-xl mx-auto">
            Real student video stories &amp; reviews &bull; Swipe or scroll sideways to view all
          </p>
        </div>

        {/* Carousel Section: Crisp Full-View Thumbnails (Zero bottom black shadow) */}
        {testimonials.length === 0 ? (
          <div className="max-w-xl mx-auto py-12 px-6 rounded-3xl bg-theme-surface/70 border border-theme-border/80 backdrop-blur-md text-center shadow-lg">
            <div
              className="w-14 h-14 rounded-2xl mx-auto mb-4 flex items-center justify-center shadow-md"
              style={{
                backgroundColor: `${currentMember.colors.dominant}18`,
                color: currentMember.colors.dominant,
              }}
            >
              <Play className="w-6 h-6 fill-current translate-x-0.5" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-theme-typo">
              Student Testimonials &amp; Video Reviews
            </h3>
            <p className="mt-2 text-xs sm:text-sm text-theme-textMuted max-w-md mx-auto leading-relaxed">
              Student video reviews and outcome case studies for {currentMember.memberName}&rsquo;s cohort will be uploaded and displayed here.
            </p>
          </div>
        ) : (
          <div className="relative px-0 md:px-12">
            {/* Left Side Button - Only visible when scrollable on laptop/desktop */}
            {testimonials.length > 3 && (
              <button
                onClick={() => scroll('left')}
                className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full border border-theme-border bg-theme-surface/95 hover:bg-theme-surface text-theme-typo shadow-xl items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 backdrop-blur-md -translate-x-3 lg:-translate-x-5 cursor-pointer"
                aria-label="Scroll testimonials left"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* Carousel Track */}
            <div
              ref={scrollContainerRef}
              className={`flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth pb-4 pt-1 select-none px-1 touch-pan-x ${
                testimonials.length === 1
                  ? 'justify-center'
                  : testimonials.length <= 3
                  ? 'md:justify-center'
                  : ''
              }`}
              style={{
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                WebkitOverflowScrolling: 'touch',
              }}
            >
              {testimonials.map((item) => {
                const cardSessionKey = `${currentMember.id}:${item.id}`;
                const itemThumbnail =
                  parseImageUrl(item.imageUrl) ||
                  (item.videoUrl ? parseVideoUrl(item.videoUrl).thumbnailUrl : '') ||
                  '';
                const fallbackDriveThumb = getGoogleDriveFallbackImageUrl(item.imageUrl || item.videoUrl);

                return (
                  <div
                    key={item.id}
                    onClick={() => setPlayingId(cardSessionKey)}
                    className="w-[248px] sm:w-[272px] h-[400px] sm:h-[425px] flex-shrink-0 rounded-[24px] overflow-hidden shadow-[0_14px_35px_-10px_rgba(15,23,42,0.16)] border border-white/35 relative transition-all duration-300 group hover:-translate-y-1.5 hover:shadow-2xl bg-transparent cursor-pointer"
                  >
                    {/* Top Duration Pill Badge */}
                    {item.videoDuration && (
                      <div className="absolute top-3.5 left-3.5 z-20 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/30 text-[10px] font-mono font-semibold text-white shadow-sm [text-shadow:0_1px_2px_rgba(0,0,0,0.4)]">
                        {item.videoDuration}
                      </div>
                    )}

                    {/* Full-Card Background Photo Thumbnail (100% clear, zero black shadow scrim) */}
                    {itemThumbnail ? (
                      <img
                        src={itemThumbnail}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700 ease-out"
                        onError={(e) => {
                          const imgEl = e.currentTarget;
                          if (fallbackDriveThumb && !imgEl.dataset.fallbackTried) {
                            imgEl.dataset.fallbackTried = 'true';
                            imgEl.src = fallbackDriveThumb;
                            return;
                          }
                          imgEl.style.display = 'none';
                        }}
                      />
                    ) : (
                      <div
                        className="absolute inset-0 backdrop-blur-md flex items-center justify-center"
                        style={{
                          background: `linear-gradient(160deg, ${currentMember.colors.dominant}28 0%, rgba(15, 23, 42, 0.4) 100%)`,
                        }}
                      >
                        <div
                          className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-xl opacity-85"
                          style={{ backgroundColor: currentMember.colors.dominant }}
                        >
                          {item.initial || item.name.charAt(0) || 'S'}
                        </div>
                      </div>
                    )}

                    {/* Circular White Play Button on Right Side */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlayingId(cardSessionKey);
                      }}
                      className="absolute right-3.5 top-[43%] -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black shadow-xl flex items-center justify-center group-hover:scale-110 active:scale-95 transition-all duration-200 z-20 hover:bg-slate-100 cursor-pointer"
                      aria-label={`Play ${item.name} video review`}
                    >
                      <Play className="w-4 h-4 fill-black text-black translate-x-0.5" />
                    </button>

                    {/* Crisp Info Block (no black shadow overlay covering portrait) */}
                    <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 z-20 flex flex-col justify-end text-white [text-shadow:0_1px_8px_rgba(0,0,0,0.75)]">
                      <h3 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug">
                        {item.name}
                      </h3>

                      {item.role && (
                        <p className="text-[11px] sm:text-xs text-slate-100 line-clamp-1 mt-0.5 font-medium">
                          {item.role}
                        </p>
                      )}

                      {/* Star Rating */}
                      <div className="flex items-center gap-1.5 mt-2">
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {[...Array(5)].map((_, i) => (
                            <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400 drop-shadow" />
                          ))}
                        </div>
                        <span className="text-[11px] font-bold text-amber-400">
                          {item.rating.toFixed(1)}
                        </span>
                      </div>

                      {/* Feedback Quote */}
                      <p className="text-xs text-white/95 leading-relaxed mt-2 line-clamp-3 font-normal">
                        &ldquo;{item.feedback}&rdquo;
                      </p>

                      {/* LinkedIn Verification Pill Button */}
                      <div className="mt-3">
                        {item.linkedinUrl && item.linkedinUrl.includes('linkedin.com') ? (
                          <a
                            href={item.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0A66C2] hover:bg-[#004182] text-white text-[10px] sm:text-[11px] font-bold transition-colors shadow-md [text-shadow:none]"
                          >
                            <svg className="w-3 h-3 fill-white" viewBox="0 0 24 24">
                              <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9h2.79v8.37H6.46v-8.37M7.86 6.3a1.63 1.63 0 0 0-1.63 1.62c0 .9.73 1.63 1.63 1.63.9 0 1.63-.73 1.63-1.63A1.63 1.63 0 0 0 7.86 6.3Z" />
                            </svg>
                            <span>LinkedIn</span>
                          </a>
                        ) : (
                          <span className="text-[10px] text-white/80 font-mono">
                            Verified Candidate
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Right Side Button - Only visible when scrollable on laptop/desktop */}
            {testimonials.length > 3 && (
              <button
                onClick={() => scroll('right')}
                className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full border border-theme-border bg-theme-surface/95 hover:bg-theme-surface text-theme-typo shadow-xl items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 backdrop-blur-md translate-x-3 lg:translate-x-5 cursor-pointer"
                aria-label="Scroll testimonials right"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Full-Frame Uncropped Video Player Overlay (Portal above Header & Mobile Nav) */}
        {selectedItem && typeof document !== 'undefined' && (() => {
          const videoTarget =
            selectedItem.videoUrl ||
            (selectedItem.linkedinUrl && !selectedItem.linkedinUrl.includes('linkedin.com')
              ? selectedItem.linkedinUrl
              : '');
          const parsedVideo = parseVideoUrl(videoTarget);

          return createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fade-in"
              onClick={() => setPlayingId(null)}
            >
              <div
                className="relative w-full max-w-4xl bg-black rounded-2xl sm:rounded-3xl overflow-hidden border border-white/15 shadow-2xl flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Clean Top Bar: Name & Close Button */}
                <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#0B0F19] border-b border-white/10 text-white flex-shrink-0">
                  <div className="min-w-0 pr-3 space-y-0.5">
                    <h4 className="text-sm sm:text-base font-bold leading-snug truncate">{selectedItem.name}</h4>
                    {selectedItem.role && (
                      <p className="text-xs text-slate-300 leading-snug truncate">{selectedItem.role}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPlayingId(null)}
                    aria-label="Close testimonial video"
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors flex-shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Full Uncropped 16:9 / Portrait Video Area */}
                <div className="relative aspect-video w-full bg-black flex items-center justify-center">
                  {parsedVideo.type === 'gdrive' || parsedVideo.type === 'youtube' ? (
                    <iframe
                      src={parsedVideo.embedUrl}
                      className="w-full h-full border-0 absolute inset-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                      title={`${selectedItem.name} Testimonial Video`}
                    />
                  ) : parsedVideo.type === 'direct' &&
                    parsedVideo.embedUrl &&
                    (parsedVideo.embedUrl.startsWith('http') || parsedVideo.embedUrl.startsWith('/')) &&
                    !parsedVideo.embedUrl.includes('linkedin.com') ? (
                    <CleanVideoPlayer
                      src={parsedVideo.embedUrl}
                      accentColor={currentMember.colors.dominant}
                      autoPlay
                      allowFullscreenButton
                      objectFit="contain"
                      onEnded={() => setPlayingId(null)}
                    />
                  ) : (
                    <div className="p-8 text-center text-white max-w-md">
                      <p className="text-sm font-bold">{selectedItem.name}</p>
                      <p className="text-xs text-slate-300 mt-3 italic leading-relaxed">
                        &ldquo;{selectedItem.feedback}&rdquo;
                      </p>
                      <p className="mt-4 text-[11px] font-mono text-slate-400">
                        No video uploaded for this testimonial yet
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>,
            document.body
          );
        })()}
      </div>
    </section>
  );
};
