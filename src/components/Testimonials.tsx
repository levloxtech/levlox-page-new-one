import React, { useState, useRef } from 'react';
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

  // Only one testimonial card plays inline at a time; auto-resets when switching trainer routes
  const [playingKey, setPlayingKey] = useState<string | null>(null);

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

        {/* Carousel Section: Inline Card Video Playback (no blocking popups) */}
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
                className="hidden md:flex absolute left-0 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full border border-theme-border bg-theme-surface/95 hover:bg-theme-surface text-theme-typo shadow-xl items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 backdrop-blur-md -translate-x-3 lg:-translate-x-5"
                aria-label="Scroll testimonials left"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* Center Carousel Track */}
            <div
              ref={scrollContainerRef}
              className={`flex gap-4 sm:gap-5 overflow-x-auto scroll-smooth pb-4 pt-1 select-none -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x ${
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
                const isCardPlaying = playingKey === cardSessionKey;

                const videoTarget =
                  item.videoUrl ||
                  (item.linkedinUrl && !item.linkedinUrl.includes('linkedin.com')
                    ? item.linkedinUrl
                    : '');
                const parsedVideo = parseVideoUrl(videoTarget);

                const itemThumbnail =
                  parseImageUrl(item.imageUrl) ||
                  (item.videoUrl ? parseVideoUrl(item.videoUrl).thumbnailUrl : '') ||
                  '';
                const fallbackDriveThumb = getGoogleDriveFallbackImageUrl(item.imageUrl || item.videoUrl);

                return (
                  <div
                    key={item.id}
                    className="w-[248px] sm:w-[272px] h-[400px] sm:h-[425px] flex-shrink-0 rounded-[24px] overflow-hidden shadow-[0_18px_45px_-12px_rgba(15,23,42,0.18)] border border-white/30 relative transition-all duration-300 group hover:-translate-y-1.5 hover:shadow-2xl bg-white/10 backdrop-blur-md"
                  >
                    {isCardPlaying ? (
                      /* Active Inline Video Playback Inside Card */
                      <div className="relative w-full h-full bg-black">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPlayingKey(null);
                          }}
                          aria-label={`Close ${item.name} video`}
                          className="absolute top-3 right-3 z-40 w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white border border-white/25 backdrop-blur-md flex items-center justify-center shadow-lg transition-transform hover:scale-105 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>

                        {parsedVideo.type === 'gdrive' || parsedVideo.type === 'youtube' ? (
                          <iframe
                            src={parsedVideo.embedUrl}
                            className="w-full h-full border-0 absolute inset-0 bg-black"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                            title={`${item.name} Testimonial Video`}
                          />
                        ) : parsedVideo.type === 'direct' &&
                          parsedVideo.embedUrl &&
                          (parsedVideo.embedUrl.startsWith('http') || parsedVideo.embedUrl.startsWith('/')) &&
                          !parsedVideo.embedUrl.includes('linkedin.com') ? (
                          <CleanVideoPlayer
                            src={parsedVideo.embedUrl}
                            accentColor={currentMember.colors.dominant}
                            autoPlay
                            compact
                            allowFullscreenButton={false}
                            objectFit="cover"
                            onEnded={() => setPlayingKey(null)}
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-5 text-center text-white bg-[#121324]">
                            <p className="text-xs font-semibold text-white">{item.name}</p>
                            <p className="text-[11px] text-slate-300 mt-2 italic leading-relaxed">
                              &ldquo;{item.feedback}&rdquo;
                            </p>
                            <span className="mt-3 text-[10px] font-mono text-slate-400">
                              No video uploaded for this story yet
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      /* Default Thumbnail & Info Card */
                      <>
                        {/* Top Duration Pill Badge */}
                        {item.videoDuration && (
                          <div className="absolute top-3.5 left-3.5 z-20 px-2.5 py-1 rounded-full bg-black/30 backdrop-blur-md border border-white/25 text-[10px] font-mono font-semibold text-white shadow-sm">
                            {item.videoDuration}
                          </div>
                        )}

                        {/* 1. Full-Card Background Video / Photo Thumbnail (top-aligned so heads are never clipped) */}
                        {itemThumbnail ? (
                          <img
                            src={itemThumbnail}
                            alt={item.name}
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
                              background: `linear-gradient(160deg, ${currentMember.colors.dominant}26 0%, rgba(15, 23, 42, 0.45) 100%)`,
                            }}
                          >
                            <div
                              className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-xl opacity-80"
                              style={{ backgroundColor: currentMember.colors.dominant }}
                            >
                              {item.initial || item.name.charAt(0) || 'S'}
                            </div>
                          </div>
                        )}

                        {/* 2. Subtle Transparent Frosted Bottom Scrim (keeps full portrait transparent & bright) */}
                        <div className="absolute inset-x-0 bottom-0 h-[52%] bg-gradient-to-t from-black/65 via-black/25 via-45% to-transparent pointer-events-none" />

                        {/* 3. Circular White Play Button on Right Side (Plays right inside card) */}
                        <button
                          type="button"
                          onClick={() => setPlayingKey(cardSessionKey)}
                          className="absolute right-3.5 top-[43%] -translate-y-1/2 w-10 h-10 rounded-full bg-white text-black shadow-xl flex items-center justify-center group-hover:scale-110 active:scale-95 transition-all duration-200 z-20 hover:bg-slate-100 cursor-pointer"
                          aria-label={`Play ${item.name} video review`}
                        >
                          <Play className="w-4 h-4 fill-black text-black translate-x-0.5" />
                        </button>

                        {/* 4. Layered Content Block */}
                        <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 z-20 flex flex-col justify-end text-white">
                          <h3 className="text-base sm:text-lg font-bold text-white tracking-tight leading-snug drop-shadow-sm">
                            {item.name}
                          </h3>

                          {item.role && (
                            <p className="text-[11px] sm:text-xs text-slate-300 line-clamp-1 mt-0.5 font-medium drop-shadow-sm">
                              {item.role}
                            </p>
                          )}

                          {/* Star Rating */}
                          <div className="flex items-center gap-1.5 mt-2">
                            <div className="flex items-center gap-0.5 text-amber-400">
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-3 h-3 fill-amber-400 text-amber-400" />
                              ))}
                            </div>
                            <span className="text-[11px] font-bold text-amber-400">
                              {item.rating.toFixed(1)}
                            </span>
                          </div>

                          {/* Feedback Quote */}
                          <p className="text-xs text-slate-200 leading-relaxed mt-2 line-clamp-3 font-normal drop-shadow">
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
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0A66C2] hover:bg-[#004182] text-white text-[10px] sm:text-[11px] font-bold transition-colors shadow-md"
                              >
                                <svg className="w-3 h-3 fill-white" viewBox="0 0 24 24">
                                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9h2.79v8.37H6.46v-8.37M7.86 6.3a1.63 1.63 0 0 0-1.63 1.62c0 .9.73 1.63 1.63 1.63.9 0 1.63-.73 1.63-1.63A1.63 1.63 0 0 0 7.86 6.3Z" />
                                </svg>
                                <span>LinkedIn</span>
                              </a>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-mono">
                                Verified Candidate
                              </span>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right Side Button - Only visible when scrollable on laptop/desktop */}
            {testimonials.length > 3 && (
              <button
                onClick={() => scroll('right')}
                className="hidden md:flex absolute right-0 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full border border-theme-border bg-theme-surface/95 hover:bg-theme-surface text-theme-typo shadow-xl items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95 backdrop-blur-md translate-x-3 lg:translate-x-5"
                aria-label="Scroll testimonials right"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
