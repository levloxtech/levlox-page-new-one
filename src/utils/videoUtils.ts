/**
 * Utility functions for parsing and embedding video links (Google Drive, YouTube, Direct MP4)
 * and extracting direct image thumbnail URLs from Google Drive links.
 */

export interface ParsedVideo {
  type: 'gdrive' | 'youtube' | 'direct' | 'none';
  embedUrl: string;
  originalUrl: string;
  fileId?: string;
  thumbnailUrl?: string;
  directViewUrl?: string;
}

const VPS_CACHE_KEY = 'levlox_vps_base_url';

let activeVpsBaseUrl = (() => {
  try {
    return (typeof localStorage !== 'undefined' ? localStorage.getItem(VPS_CACHE_KEY) || '' : '')
      .trim()
      .replace(/\/+$/, '');
  } catch {
    return '';
  }
})();

export function setActiveVpsBaseUrl(url: string) {
  activeVpsBaseUrl = (url || '').trim().replace(/\/+$/, '');
  try {
    if (typeof localStorage !== 'undefined') {
      if (activeVpsBaseUrl) {
        localStorage.setItem(VPS_CACHE_KEY, activeVpsBaseUrl);
      } else {
        localStorage.removeItem(VPS_CACHE_KEY);
      }
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function getActiveVpsBaseUrl(): string {
  return activeVpsBaseUrl;
}

/**
 * Ensures the live VPS backend URL is discovered before any admin upload or save.
 * Checks both GitHub raw registry and local /vps-config.json by newest `updatedAt`
 * (so rotated Quick Tunnels work immediately even if CDN/static deploy skipped CI).
 */
export async function ensureVpsBaseUrl(forceRefresh = false): Promise<string> {
  if (activeVpsBaseUrl && !forceRefresh) return activeVpsBaseUrl;

  const cfgSources = [
    `https://raw.githubusercontent.com/levloxtech/levlox-page-new-one/main/public/vps-config.json?t=${Date.now()}`,
    `/vps-config.json?t=${Date.now()}`,
  ];

  const settled = await Promise.allSettled(
    cfgSources.map(async (cfgUrl) => {
      const res = await fetch(cfgUrl, { cache: 'no-store' });
      if (!res.ok) return null;
      const json = await res.json();
      const vpsUrl = typeof json?.vpsUrl === 'string' ? json.vpsUrl.trim().replace(/\/+$/, '') : '';
      if (!vpsUrl) return null;
      const updatedMs = Date.parse(String(json?.updatedAt || '')) || 0;
      return { vpsUrl, updatedMs };
    })
  );

  const candidates = settled
    .filter((r): r is PromiseFulfilledResult<{ vpsUrl: string; updatedMs: number } | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((v): v is { vpsUrl: string; updatedMs: number } => Boolean(v))
    .sort((a, b) => b.updatedMs - a.updatedMs);

  const uniqueUrls = [...new Set(candidates.map((c) => c.vpsUrl))];
  if (uniqueUrls.length === 0) return '';

  if (forceRefresh && uniqueUrls.length > 1) {
    for (const candidate of uniqueUrls) {
      try {
        const healthRes = await fetch(`${candidate}/api/health?t=${Date.now()}`, { cache: 'no-store' });
        if (healthRes.ok) {
          setActiveVpsBaseUrl(candidate);
          return candidate;
        }
      } catch {
        // Try next candidate
      }
    }
  }

  setActiveVpsBaseUrl(uniqueUrls[0]);
  return uniqueUrls[0];
}

/**
 * Resolves portable `/vps-uploads/<file>` or rotated `trycloudflare.com/uploads/<file>` URLs
 * against the active VPS HTTPS origin so uploaded media never breaks across devices or restarts.
 */
export function resolveVpsMediaUrl(url?: string, baseOverride?: string): string {
  if (!url) return '';
  const cleaned = url.trim();
  const base = (baseOverride ?? activeVpsBaseUrl).trim().replace(/\/+$/, '');

  if (cleaned.startsWith('/vps-uploads/')) {
    const filePart = cleaned.slice('/vps-uploads/'.length);
    return base ? `${base}/uploads/${filePart}` : cleaned;
  }

  const cfMatch = cleaned.match(/^https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com\/uploads\/(.+)$/);
  if (cfMatch && cfMatch[1] && base) {
    return `${base}/uploads/${cfMatch[1]}`;
  }

  return cleaned;
}

/**
 * Extracts a clean URL from a string that might be wrapped in quotes or an iframe tag.
 */
function extractRawUrl(input: string): string {
  let cleaned = input.trim();

  // If user pasted an iframe embed code, extract the src attribute
  const iframeMatch = cleaned.match(/src=["']([^"']+)["']/i);
  if (iframeMatch && iframeMatch[1]) {
    cleaned = iframeMatch[1].trim();
  }

  // Remove surrounding quotes if any
  cleaned = cleaned.replace(/^["']|["']$/g, '').trim();

  return cleaned;
}

/**
 * Parses any video URL (Google Drive, YouTube, or direct MP4/WebM) into a standardized embed format.
 */
export function parseVideoUrl(url?: string): ParsedVideo {
  if (!url || !url.trim() || url.includes('1demo-') || url.trim().startsWith('blob:')) {
    return { type: 'none', embedUrl: '', originalUrl: '' };
  }

  const cleaned = resolveVpsMediaUrl(extractRawUrl(url));
  if (!cleaned || cleaned.startsWith('blob:')) {
    return { type: 'none', embedUrl: '', originalUrl: '' };
  }

  // 1. Google Drive Links:
  // Examples:
  // https://drive.google.com/file/d/1a2b3c4d5e/view?usp=sharing
  // https://drive.google.com/file/d/1a2b3c4d5e/preview
  // https://drive.google.com/file/u/0/d/1a2b3c4d5e/view
  // https://drive.google.com/open?id=1a2b3c4d5e
  // https://drive.google.com/uc?id=1a2b3c4d5e
  // https://docs.google.com/file/d/1a2b3c4d5e/edit
  if (
    cleaned.includes('drive.google.com') ||
    cleaned.includes('docs.google.com') ||
    cleaned.includes('/file/d/')
  ) {
    const fileIdMatch =
      cleaned.match(/\/file(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleaned.match(/[?&]id=([a-zA-Z0-9_-]+)/i);

    if (fileIdMatch && fileIdMatch[1]) {
      const fileId = fileIdMatch[1];
      return {
        type: 'gdrive',
        embedUrl: `https://drive.google.com/file/d/${fileId}/preview`,
        originalUrl: cleaned,
        fileId,
        thumbnailUrl: `https://lh3.googleusercontent.com/d/${fileId}`,
        directViewUrl: `https://drive.google.com/file/d/${fileId}/view?usp=sharing`,
      };
    }
  }

  // 2. YouTube Links:
  // Examples:
  // https://www.youtube.com/watch?v=dQw4w9WgXcQ
  // https://youtu.be/dQw4w9WgXcQ
  // https://www.youtube.com/embed/dQw4w9WgXcQ
  // https://www.youtube.com/shorts/dQw4w9WgXcQ
  const ytMatch = cleaned.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/|watch\?.+&v=))([\w-]{11})/i
  );
  if (ytMatch && ytMatch[1]) {
    const ytId = ytMatch[1];
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`,
      originalUrl: cleaned,
      fileId: ytId,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      directViewUrl: `https://www.youtube.com/watch?v=${ytId}`,
    };
  }

  // 3. Direct Video URLs (MP4, WebM, OGG)
  if (/\.(mp4|webm|ogg)($|\?)/i.test(cleaned)) {
    return {
      type: 'direct',
      embedUrl: cleaned,
      originalUrl: cleaned,
      directViewUrl: cleaned,
    };
  }

  // Fallback direct
  return {
    type: 'direct',
    embedUrl: cleaned,
    originalUrl: cleaned,
    directViewUrl: cleaned,
  };
}

/**
 * Validates whether a URL is a valid video link.
 */
export function isValidVideoUrl(url?: string): boolean {
  if (!url || !url.trim() || url.includes('1demo-') || url.trim().startsWith('blob:')) return false;
  const parsed = parseVideoUrl(url);
  return parsed.type !== 'none' && !!parsed.embedUrl;
}

/**
 * Converts a Google Drive link, YouTube link, or direct image link into a valid browser image source URL.
 */
export function parseImageUrl(url?: string): string {
  if (!url || !url.trim() || url.includes('1demo-') || url.trim().startsWith('blob:')) {
    return '';
  }

  const cleaned = resolveVpsMediaUrl(extractRawUrl(url));
  if (!cleaned || cleaned.startsWith('blob:')) return '';

  // 1. Google Drive image link conversion:
  if (
    cleaned.includes('drive.google.com') ||
    cleaned.includes('docs.google.com') ||
    cleaned.includes('googleusercontent.com') ||
    cleaned.includes('/file/d/')
  ) {
    const fileIdMatch =
      cleaned.match(/\/file(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleaned.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleaned.match(/[?&]id=([a-zA-Z0-9_-]+)/i);

    if (fileIdMatch && fileIdMatch[1]) {
      const fileId = fileIdMatch[1];
      // Google's official fast CDN for image thumbnails
      return `https://lh3.googleusercontent.com/d/${fileId}`;
    }
  }

  // 2. YouTube link to thumbnail conversion:
  const ytMatch = cleaned.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/|watch\?.+&v=))([\w-]{11})/i
  );
  if (ytMatch && ytMatch[1]) {
    return `https://img.youtube.com/vi/${ytMatch[1]}/maxresdefault.jpg`;
  }

  return cleaned;
}

/**
 * Returns an alternate public Google Drive thumbnail endpoint when lh3 fails across different browser sessions.
 */
export function getGoogleDriveFallbackImageUrl(url?: string): string {
  if (!url || !url.trim()) return '';
  const cleaned = extractRawUrl(url);
  if (
    cleaned.includes('drive.google.com') ||
    cleaned.includes('docs.google.com') ||
    cleaned.includes('googleusercontent.com') ||
    cleaned.includes('/file/d/')
  ) {
    const fileIdMatch =
      cleaned.match(/\/file(?:\/u\/\d+)?\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleaned.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i) ||
      cleaned.match(/[?&]id=([a-zA-Z0-9_-]+)/i);

    if (fileIdMatch && fileIdMatch[1]) {
      return `https://drive.google.com/thumbnail?id=${fileIdMatch[1]}&sz=w1200`;
    }
  }
  return '';
}
