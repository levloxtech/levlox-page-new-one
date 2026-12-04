/**
 * Client-side utility for streaming file uploads to Vite /api/upload
 * with real-time progress tracking, type validation, and fallback object URLs.
 */

import { getActiveVpsBaseUrl } from './videoUtils';

export interface UploadResult {
  success: boolean;
  url?: string;
  directUrl?: string;
  filename?: string;
  size?: number;
  error?: string;
}

/**
 * Uploads a file (video, image, thumbnail, etc.) directly to the live VPS backend when available
 * (supporting up to 500 MB), or falls back to /api/upload.
 */
export async function uploadMediaFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  const vpsBase = getActiveVpsBaseUrl();
  const endpoint = vpsBase
    ? `${vpsBase}/api/upload?filename=${encodeURIComponent(file.name)}`
    : `/api/upload?filename=${encodeURIComponent(file.name)}`;

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    if (!vpsBase) {
      xhr.setRequestHeader('x-filename', encodeURIComponent(file.name));
    }
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const percent = Math.min(100, Math.round((e.loaded / e.total) * 100));
          onProgress(percent);
        }
      };
    }

    xhr.onload = () => {
      const contentType = xhr.getResponseHeader('content-type') || '';
      if (xhr.status >= 200 && xhr.status < 300) {
        if (contentType.includes('text/html') || xhr.responseText.trim().startsWith('<')) {
          resolve({
            success: false,
            error:
              'Upload API (/api/upload) returned HTML instead of JSON. Configure BLOB_READ_WRITE_TOKEN or GITHUB_TOKEN in Vercel, or paste a Google Drive / YouTube URL.',
          });
          return;
        }
        try {
          const data = JSON.parse(xhr.responseText);
          resolve(data);
        } catch {
          resolve({ success: false, error: 'Invalid response from upload server' });
        }
      } else {
        let serverError = '';
        try {
          const parsed = JSON.parse(xhr.responseText);
          serverError = parsed?.error || '';
        } catch {
          // Ignore non-JSON error body
        }
        if (xhr.status === 413) {
          serverError =
            'File exceeds the 4.2 MB serverless upload limit. Upload larger videos to Google Drive or YouTube and paste the link in the "Google Drive / URL" tab.';
        }
        resolve({
          success: false,
          error:
            serverError ||
            `Upload failed (${xhr.status}). File uploads require remote storage; for instant multi-device playback, paste a Google Drive or YouTube URL.`,
        });
      }
    };

    xhr.onerror = () => {
      resolve({
        success: false,
        error:
          'Network error reaching upload server. Please check your connection or paste a Google Drive / YouTube URL.',
      });
    };

    xhr.send(file);
  });
}

/**
 * Deletes an unreferenced uploaded file from the VPS backend when cleared before saving.
 */
export async function deleteUploadedMedia(url: string): Promise<boolean> {
  if (!url || (!url.startsWith('/vps-uploads/') && !url.includes('.trycloudflare.com/uploads/'))) {
    return false;
  }
  const vpsBase = getActiveVpsBaseUrl();
  const endpoint = vpsBase
    ? `${vpsBase}/api/upload?url=${encodeURIComponent(url)}`
    : `/api/upload?url=${encodeURIComponent(url)}`;
  try {
    const res = await fetch(endpoint, { method: 'DELETE' });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Formats bytes to readable human strings (e.g. 14.2 MB)
 */
export function formatBytes(bytes: number, decimals = 1): string {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
