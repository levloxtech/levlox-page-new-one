import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getGoogleDriveFallbackImageUrl } from '../utils/videoUtils';

interface AdaptiveThumbnailProps {
  src: string;
  alt: string;
  fallbackSrc?: string;
  tintColor: string;
  onRatioDetected?: (isPortraitOrSquare: boolean) => void;
  bottomGradient?: boolean;
}

/**
 * Renders video thumbnails cleanly regardless of source aspect ratio:
 * - Landscape (16:9 / wide): edge-to-edge cover at full brightness.
 * - Portrait / Square (9:16 / 1:1): floating uncropped showcase card over a luminous
 *   ambient blurred backdrop so faces, badges, and text are never clipped or obscured.
 */
export const AdaptiveThumbnail: React.FC<AdaptiveThumbnailProps> = ({
  src,
  alt,
  fallbackSrc = '/rise-above-the-crowd.png',
  tintColor,
  onRatioDetected,
  bottomGradient = false,
}) => {
  const [failedPrimaryForSrc, setFailedPrimaryForSrc] = useState<string | null>(null);
  const [failedDriveForSrc, setFailedDriveForSrc] = useState<string | null>(null);
  const [imageRatio, setImageRatio] = useState<'landscape' | 'portrait' | 'square'>('landscape');
  const imgRef = useRef<HTMLImageElement>(null);

  const driveFallback = getGoogleDriveFallbackImageUrl(src);
  const resolvedSrc =
    failedPrimaryForSrc !== src
      ? src
      : driveFallback && failedDriveForSrc !== src && driveFallback !== src
      ? driveFallback
      : fallbackSrc;

  const detectRatio = useCallback(
    (img: HTMLImageElement) => {
      const { naturalWidth, naturalHeight } = img;
      if (!naturalWidth || !naturalHeight) return;

      let ratio: 'landscape' | 'portrait' | 'square' = 'landscape';
      if (naturalHeight > naturalWidth * 1.1) {
        ratio = 'portrait';
      } else if (naturalWidth > naturalHeight * 1.1) {
        ratio = 'landscape';
      } else {
        ratio = 'square';
      }

      setImageRatio(ratio);
      onRatioDetected?.(ratio !== 'landscape');
    },
    [onRatioDetected]
  );

  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      const id = requestAnimationFrame(() => {
        if (imgRef.current) detectRatio(imgRef.current);
      });
      return () => cancelAnimationFrame(id);
    }
  }, [resolvedSrc, detectRatio]);

  const isPortraitOrSquare = imageRatio !== 'landscape';

  return (
    <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
      {isPortraitOrSquare && (
        <>
          <img
            src={resolvedSrc}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover blur-2xl scale-125 brightness-95 saturate-125 opacity-90"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,0.06) 0%, ${tintColor}80 100%)`,
            }}
          />
        </>
      )}

      <div
        className={
          isPortraitOrSquare
            ? 'relative z-10 h-[90%] max-w-[92%] rounded-2xl overflow-hidden shadow-[0_22px_55px_rgba(15,23,42,0.45)] ring-1 ring-white/60 transition-transform duration-700 ease-out group-hover:scale-[1.03]'
            : 'absolute inset-0 w-full h-full'
        }
      >
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={alt}
          onLoad={(e) => detectRatio(e.currentTarget)}
          onError={() => {
            if (failedPrimaryForSrc !== src) {
              setFailedPrimaryForSrc(src);
            } else if (driveFallback && failedDriveForSrc !== src) {
              setFailedDriveForSrc(src);
            }
          }}
          className={
            isPortraitOrSquare
              ? 'h-full w-auto max-w-full object-contain block'
              : 'w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105'
          }
        />
      </div>

      {!isPortraitOrSquare && (
        <div
          className={`absolute inset-0 transition-opacity ${
            bottomGradient
              ? 'bg-gradient-to-t from-black/75 via-black/30 to-black/15'
              : 'bg-gradient-to-t from-black/25 via-transparent to-black/10 group-hover:opacity-60'
          }`}
        />
      )}
    </div>
  );
};
