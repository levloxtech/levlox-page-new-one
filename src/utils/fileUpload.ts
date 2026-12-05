/**
 * Client-side utility for streaming file uploads to Vite /api/upload
 * with real-time progress tracking, type validation, and fallback object URLs.
 */

import { ensureVpsBaseUrl } from './videoUtils';

export interface UploadResult {
  success: boolean;
  url?: string;
  directUrl?: string;
  filename?: string;
  size?: number;
  error?: string;
}

const CHUNK_THRESHOLD_BYTES = 10 * 1024 * 1024; // Files > 10 MB upload in 8 MB chunks (bypasses Cloudflare 100 MB limit)
const CHUNK_SIZE_BYTES = 8 * 1024 * 1024;

function uploadSingleChunkXhr(
  url: string,
  blob: Blob,
  onChunkProgress: (loadedBytes: number) => void
): Promise<{ ok: boolean; status: number; error?: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');

    if (xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onChunkProgress(e.loaded);
        }
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ ok: true, status: xhr.status });
      } else {
        let msg = '';
        try {
          msg = JSON.parse(xhr.responseText)?.error || '';
        } catch {}
        resolve({ ok: false, status: xhr.status, error: msg || `Chunk failed (${xhr.status})` });
      }
    };

    xhr.onerror = () => {
      resolve({ ok: false, status: 0, error: 'Network interruption while uploading chunk' });
    };

    xhr.send(blob);
  });
}

async function uploadChunkedToVps(
  vpsBase: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  try {
    const initRes = await fetch(
      `${vpsBase}/api/upload/init?filename=${encodeURIComponent(file.name)}&size=${file.size}`,
      { method: 'POST' }
    );
    const initData = await initRes.json().catch(() => null);
    if (!initRes.ok || !initData?.uploadId) {
      return {
        success: false,
        error: initData?.error || 'Could not start chunked video upload on VPS.',
      };
    }

    const { uploadId } = initData;
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE_BYTES;
      const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
      const slice = file.slice(start, end);

      let chunkResult: { ok: boolean; status: number; error?: string } = { ok: false, status: 0 };
      for (let attempt = 0; attempt < 3; attempt++) {
        chunkResult = await uploadSingleChunkXhr(
          `${vpsBase}/api/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&offset=${start}&index=${i}`,
          slice,
          (loaded) => {
            if (onProgress) {
              const overall = Math.min(99, Math.round(((start + loaded) / file.size) * 100));
              onProgress(overall);
            }
          }
        );
        if (chunkResult.ok) break;
        await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      }

      if (!chunkResult.ok) {
        return {
          success: false,
          error: chunkResult.error || `Chunk ${i + 1}/${totalChunks} failed to upload.`,
        };
      }
    }

    const completeRes = await fetch(
      `${vpsBase}/api/upload/complete?uploadId=${encodeURIComponent(uploadId)}`,
      { method: 'POST' }
    );
    const completeData = await completeRes.json().catch(() => null);
    if (!completeRes.ok || !completeData?.success) {
      return {
        success: false,
        error: completeData?.error || 'Failed to finalize uploaded video on server.',
      };
    }

    if (onProgress) onProgress(100);
    return completeData;
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during large video upload.',
    };
  }
}

/**
 * Uploads a file (video, image, thumbnail, etc.) directly to the live VPS backend when available
 * (using automatic 8 MB chunked uploads for files > 10 MB to bypass Cloudflare's 100 MB request cap),
 * or falls back to /api/upload.
 */
export async function uploadMediaFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  const vpsBase = await ensureVpsBaseUrl();
  const isLocalDev =
    typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

  if (!vpsBase && !isLocalDev) {
    return {
      success: false,
      error: 'VPS upload server is unreachable right now. Please try again or paste a Google Drive / YouTube URL.',
    };
  }

  if (vpsBase && file.size > CHUNK_THRESHOLD_BYTES) {
    return uploadChunkedToVps(vpsBase, file, onProgress);
  }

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
              'Direct upload server is currently offline. Check that the VPS media backend is running, or paste a Google Drive / YouTube URL.',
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
            'File exceeds the upload limit on this connection. Upload via the VPS media server or paste a Google Drive / YouTube link.';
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
  const vpsBase = await ensureVpsBaseUrl();
  const isLocalDev =
    typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
  if (!vpsBase && !isLocalDev) return false;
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
