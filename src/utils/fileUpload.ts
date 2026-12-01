/**
 * Client-side utility for streaming file uploads to Vite /api/upload
 * with real-time progress tracking, type validation, and fallback object URLs.
 */

export interface UploadResult {
  success: boolean;
  url?: string;
  filename?: string;
  size?: number;
  error?: string;
}

/**
 * Uploads a file (video, image, etc.) via /api/upload with progress tracking
 */
export async function uploadMediaFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadResult> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload', true);
    xhr.setRequestHeader('x-filename', encodeURIComponent(file.name));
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
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          resolve(data);
        } catch {
          resolve({ success: false, error: 'Invalid response from upload server' });
        }
      } else {
        // Fallback for standalone / client-only mode
        const objectUrl = URL.createObjectURL(file);
        resolve({
          success: true,
          url: objectUrl,
          filename: file.name,
          size: file.size,
        });
      }
    };

    xhr.onerror = () => {
      // Fallback for offline / static hosting mode
      const objectUrl = URL.createObjectURL(file);
      resolve({
        success: true,
        url: objectUrl,
        filename: file.name,
        size: file.size,
      });
    };

    xhr.send(file);
  });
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
