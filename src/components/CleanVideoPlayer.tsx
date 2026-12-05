import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize2, Minimize2, AlertCircle } from 'lucide-react';

interface CleanVideoPlayerProps {
  src: string;
  accentColor?: string;
  autoPlay?: boolean;
  compact?: boolean;
  allowFullscreenButton?: boolean;
  objectFit?: 'contain' | 'cover';
  onEnded?: () => void;
  className?: string;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const CleanVideoPlayer: React.FC<CleanVideoPlayerProps> = ({
  src,
  accentColor = '#8B5CF6',
  autoPlay = true,
  compact = false,
  allowFullscreenButton = true,
  objectFit = 'contain',
  onEnded,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);

  const scheduleHideControls = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 2400);
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    const resetTimer = setTimeout(() => {
      setHasError(false);
      setCurrentTime(0);
      setDuration(0);
    }, 0);

    if (autoPlay) {
      const p = vid.play();
      if (p !== undefined) {
        p.then(() => {
          setIsPlaying(true);
          scheduleHideControls();
        }).catch(() => {
          // If browser blocks unmuted autoplay, fallback silently to paused ready state
          setIsPlaying(false);
          setShowControls(true);
        });
      }
    }

    return () => {
      clearTimeout(resetTimer);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [src, autoPlay, scheduleHideControls]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const togglePlay = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;

    setShowControls(true);
    if (vid.paused) {
      vid.play().catch(() => {});
      setIsPlaying(true);
      scheduleHideControls();
    } else {
      vid.pause();
      setIsPlaying(false);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = !vid.muted;
    setIsMuted(vid.muted);
    setShowControls(true);
    scheduleHideControls();
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    const next = parseFloat(e.target.value);
    vid.currentTime = next;
    setCurrentTime(next);
    scheduleHideControls();
  };

  const toggleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={() => {
        setShowControls(true);
        scheduleHideControls();
      }}
      onClick={togglePlay}
      className={`relative w-full h-full bg-black select-none overflow-hidden group ${className}`}
    >
      <video
        ref={videoRef}
        src={src}
        playsInline
        disablePictureInPicture
        controlsList="nodownload noplaybackrate"
        preload="metadata"
        onTimeUpdate={() => {
          if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (videoRef.current) setDuration(videoRef.current.duration || 0);
        }}
        onPlay={() => {
          setIsPlaying(true);
          scheduleHideControls();
        }}
        onPause={() => {
          setIsPlaying(false);
          setShowControls(true);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setShowControls(true);
          onEnded?.();
        }}
        onError={() => setHasError(true)}
        className={`w-full h-full ${objectFit === 'cover' ? 'object-cover' : 'object-contain'} bg-black`}
      />

      {/* Fallback message if stream fails */}
      {hasError && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-0 z-30 bg-[#0B0F19]/95 flex flex-col items-center justify-center p-4 text-center text-white"
        >
          <AlertCircle className="w-7 h-7 text-rose-400 mb-2" />
          <p className="text-xs font-semibold">Unable to play video stream</p>
          <p className="text-[11px] text-slate-400 mt-1 max-w-xs">
            Please verify the video URL or re-upload the MP4 in Admin Panel.
          </p>
        </div>
      )}

      {/* Center Play Indicator when paused */}
      {!isPlaying && !hasError && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label="Play video"
          className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 ${
            compact ? 'w-12 h-12' : 'w-16 h-16'
          } rounded-full bg-black/60 backdrop-blur-md border border-white/80 text-white flex items-center justify-center pl-0.5 shadow-2xl transition-transform hover:scale-110 active:scale-95 cursor-pointer`}
          style={{ boxShadow: `0 8px 30px rgba(0,0,0,0.45), 0 0 18px ${accentColor}66` }}
        >
          <Play className={`${compact ? 'w-5 h-5' : 'w-7 h-7'} fill-white text-white`} />
        </button>
      )}

      {/* Minimalist Clean Control Bar (Play/Pause, Timeline, Time, Mute, Optional Fullscreen) */}
      {!hasError && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent transition-opacity duration-300 ${
            compact ? 'px-3 pt-6 pb-2.5' : 'px-4 sm:px-5 pt-8 pb-3'
          } ${showControls || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        >
          {/* Thin Interactive Progress Scrubber */}
          <div className="relative w-full h-3 flex items-center mb-1.5 group/seek">
            <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-100"
                style={{ width: `${progressPct}%`, backgroundColor: accentColor }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              aria-label="Seek video"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-white text-white`} />
                ) : (
                  <Play className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-white text-white`} />
                )}
              </button>

              <span className="text-[11px] font-mono text-white/90 tabular-nums">
                {formatTime(currentTime)}
                {duration > 0 ? ` / ${formatTime(duration)}` : ''}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                ) : (
                  <Volume2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
                )}
              </button>

              {allowFullscreenButton && !compact && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="p-1.5 rounded-full hover:bg-white/15 transition-colors cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
