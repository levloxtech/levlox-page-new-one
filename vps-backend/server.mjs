import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '20025', 10);
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DIST_DIR = path.join(__dirname, 'dist');
const CONTENT_FILE = path.join(DATA_DIR, 'liveContent.json');
const TUNNEL_FILE = path.join(DATA_DIR, 'tunnel-url.txt');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB per video file (guarded by live free disk space)
const uploadSessions = new Map();

await fsp.mkdir(DATA_DIR, { recursive: true });
await fsp.mkdir(UPLOADS_DIR, { recursive: true });

// Remove stale incomplete chunk files older than 6 hours on startup
try {
  const existingFiles = await fsp.readdir(UPLOADS_DIR);
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const f of existingFiles) {
    if (f.startsWith('.part_')) {
      const st = await fsp.stat(path.join(UPLOADS_DIR, f)).catch(() => null);
      if (st && st.mtimeMs < cutoff) {
        await fsp.unlink(path.join(UPLOADS_DIR, f)).catch(() => {});
      }
    }
  }
} catch {}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.m4v': 'video/x-m4v',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, x-filename');
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Range, Accept-Ranges, Content-Length, X-Levlox-Storage, X-Levlox-Vps-Url'
  );
}

function sendJson(res, status, data, extraHeaders = {}) {
  setCorsHeaders(res);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

async function readCurrentTunnelUrl() {
  try {
    const raw = await fsp.readFile(TUNNEL_FILE, 'utf8');
    return raw.trim();
  } catch {
    return '';
  }
}

async function readContentFile() {
  try {
    const raw = await fsp.readFile(CONTENT_FILE, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeContentAtomic(data) {
  const tmpFile = `${CONTENT_FILE}.${Date.now()}.tmp`;
  await fsp.writeFile(tmpFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fsp.rename(tmpFile, CONTENT_FILE);
}

function extractUploadFilename(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const match = trimmed.match(/\/(?:vps-)?uploads\/([^/?#]+)/i);
  if (!match || !match[1]) return '';
  return path.basename(decodeURIComponent(match[1]));
}

function extractReferencedUploadFiles(content) {
  const files = new Set();
  if (!content || typeof content !== 'object') return files;

  const addIfUpload = (val) => {
    const fname = extractUploadFilename(val);
    if (fname) files.add(fname);
  };

  for (const trainer of Object.values(content)) {
    if (!trainer || typeof trainer !== 'object') continue;
    addIfUpload(trainer.heroVideoUrl);
    addIfUpload(trainer.heroThumbnailUrl);
    addIfUpload(trainer.previousWorkshop?.videoUrl);
    addIfUpload(trainer.previousWorkshop?.thumbnailUrl);
    if (Array.isArray(trainer.testimonials)) {
      for (const t of trainer.testimonials) {
        if (!t || typeof t !== 'object') continue;
        addIfUpload(t.imageUrl);
        addIfUpload(t.videoUrl);
        addIfUpload(t.linkedinUrl);
      }
    }
  }
  return files;
}

async function unlinkUploadIfExists(safeFile) {
  if (!safeFile) return false;
  const fullPath = path.join(UPLOADS_DIR, path.basename(safeFile));
  if (!fullPath.startsWith(UPLOADS_DIR)) return false;
  try {
    await fsp.unlink(fullPath);
    return true;
  } catch {
    return false;
  }
}

function sanitizeFilename(rawName) {
  const baseOnly = path.basename(rawName || `media_${Date.now()}.bin`);
  const dotIdx = baseOnly.lastIndexOf('.');
  const rawBase = dotIdx > 0 ? baseOnly.slice(0, dotIdx) : baseOnly;
  const rawExt = dotIdx > 0 ? baseOnly.slice(dotIdx) : '';
  const safeBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_') || 'media';
  const safeExt = rawExt.replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
  return `${safeBase}_${Date.now()}${safeExt}`;
}

async function readJsonBody(req, limitBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limitBytes) {
      throw new Error('JSON body too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);
  const tunnelUrl = await readCurrentTunnelUrl();

  // 1. Health & diagnostic status
  if (pathname === '/api/health' && req.method === 'GET') {
    let uploadFiles = [];
    try {
      uploadFiles = await fsp.readdir(UPLOADS_DIR);
    } catch {}
    sendJson(res, 200, {
      ok: true,
      service: 'levlox-academy-vps-backend',
      storage: 'vps',
      port: PORT,
      tunnelUrl: tunnelUrl || null,
      uploadsCount: uploadFiles.length,
    });
    return;
  }

  // 2. Content DB Read / Write
  if (pathname === '/api/content') {
    const extra = {
      'X-Levlox-Storage': 'vps',
      ...(tunnelUrl ? { 'X-Levlox-Vps-Url': tunnelUrl } : {}),
    };

    if (req.method === 'GET') {
      try {
        const data = await readContentFile();
        sendJson(res, 200, data, extra);
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err?.message || 'Failed to read content' }, extra);
      }
      return;
    }

    if (req.method === 'POST') {
      try {
        const incoming = await readJsonBody(req);
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
          sendJson(res, 400, { ok: false, error: 'Invalid content JSON payload' }, extra);
          return;
        }
        const existing = await readContentFile();
        const merged = { ...existing, ...incoming };
        await writeContentAtomic(merged);

        // Clean up uploaded media files on VPS disk that were deleted or replaced
        const oldFiles = extractReferencedUploadFiles(existing);
        const newFiles = extractReferencedUploadFiles(merged);
        const deletedFiles = [];
        for (const fname of oldFiles) {
          if (!newFiles.has(fname)) {
            const removed = await unlinkUploadIfExists(fname);
            if (removed) deletedFiles.push(fname);
          }
        }

        sendJson(res, 200, { ok: true, storage: 'vps', data: merged, deletedFiles }, extra);
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err?.message || 'Failed to save content' }, extra);
      }
      return;
    }

    sendJson(res, 405, { ok: false, error: 'Method not allowed' }, extra);
    return;
  }

  // 3. Direct Media Upload (Streams straight to VPS disk up to 500 MB)
  if (pathname === '/api/upload' && req.method === 'POST') {
    const headerFile = req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : '';
    const rawName = parsedUrl.searchParams.get('filename') || headerFile || `media_${Date.now()}.bin`;
    const safeName = sanitizeFilename(rawName);
    const destPath = path.join(UPLOADS_DIR, safeName);
    const contentLength = parseInt(req.headers['content-length'] || '0', 10);

    if (contentLength > MAX_UPLOAD_BYTES) {
      sendJson(res, 413, { success: false, error: 'File exceeds 500 MB server limit.' });
      return;
    }

    let uploadedBytes = 0;
    let aborted = false;
    const writeStream = fs.createWriteStream(destPath);

    req.on('data', (chunk) => {
      uploadedBytes += chunk.length;
      if (uploadedBytes > MAX_UPLOAD_BYTES && !aborted) {
        aborted = true;
        writeStream.destroy();
        fsp.unlink(destPath).catch(() => {});
        sendJson(res, 413, { success: false, error: 'File exceeds 500 MB server limit.' });
        req.destroy();
      }
    });

    req.on('error', () => {
      aborted = true;
      writeStream.destroy();
      fsp.unlink(destPath).catch(() => {});
    });

    writeStream.on('error', (err) => {
      if (!aborted) {
        aborted = true;
        sendJson(res, 500, { success: false, error: err?.message || 'Disk write error' });
      }
    });

    writeStream.on('finish', () => {
      if (aborted) return;
      if (uploadedBytes === 0) {
        fsp.unlink(destPath).catch(() => {});
        sendJson(res, 400, { success: false, error: 'Empty file upload' });
        return;
      }
      // Portable canonical URL stored in DB so files keep working even if tunnel domain rotates
      const canonicalUrl = `/vps-uploads/${safeName}`;
      const directUrl = tunnelUrl ? `${tunnelUrl}/uploads/${safeName}` : canonicalUrl;
      sendJson(res, 200, {
        success: true,
        url: canonicalUrl,
        directUrl,
        filename: safeName,
        size: uploadedBytes,
        storage: 'vps',
      });
    });

    req.pipe(writeStream);
    return;
  }

  // 3a. Chunked Upload Support (Bypasses Cloudflare 100 MB single-POST limit for huge VSL videos)
  if (pathname === '/api/upload/init' && req.method === 'POST') {
    const headerFile = req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : '';
    const rawName = parsedUrl.searchParams.get('filename') || headerFile || `video_${Date.now()}.mp4`;
    const totalSize = parseInt(parsedUrl.searchParams.get('size') || '0', 10);
    if (totalSize > MAX_UPLOAD_BYTES) {
      sendJson(res, 413, { success: false, error: 'File exceeds 10 GB server limit.' });
      return;
    }
    try {
      const diskStats = await fsp.statfs(UPLOADS_DIR);
      const freeBytes = Number(diskStats.bavail) * Number(diskStats.bsize);
      const minHeadroom = 512 * 1024 * 1024; // Keep at least 512 MB free for OS & Portal
      if (totalSize > 0 && freeBytes > 0 && totalSize + minHeadroom > freeBytes) {
        const freeGb = (freeBytes / (1024 ** 3)).toFixed(1);
        sendJson(res, 507, {
          success: false,
          error: `Not enough free disk space on VPS (${freeGb} GB available). Delete older unused videos or compress this video before uploading.`,
        });
        return;
      }
    } catch {}
    const safeName = sanitizeFilename(rawName);
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const partPath = path.join(UPLOADS_DIR, `.part_${uploadId}`);
    try {
      await fsp.writeFile(partPath, Buffer.alloc(0));
      uploadSessions.set(uploadId, { safeName, partPath, totalSize, createdAt: Date.now() });
      sendJson(res, 200, { success: true, uploadId, safeFilename: safeName });
    } catch (err) {
      sendJson(res, 500, { success: false, error: err?.message || 'Failed to initialize upload' });
    }
    return;
  }

  if (pathname === '/api/upload/chunk' && req.method === 'POST') {
    const uploadId = parsedUrl.searchParams.get('uploadId') || '';
    const offset = parseInt(parsedUrl.searchParams.get('offset') || '0', 10);
    const session = uploadSessions.get(uploadId);
    if (!session || Number.isNaN(offset) || offset < 0) {
      sendJson(res, 404, { success: false, error: 'Invalid or expired upload session' });
      return;
    }

    try {
      const chunks = [];
      let chunkBytes = 0;
      for await (const chunk of req) {
        chunkBytes += chunk.length;
        if (chunkBytes > 32 * 1024 * 1024) {
          sendJson(res, 413, { success: false, error: 'Chunk too large' });
          return;
        }
        chunks.push(chunk);
      }
      const buffer = Buffer.concat(chunks);
      const fh = await fsp.open(session.partPath, 'r+');
      try {
        await fh.write(buffer, 0, buffer.length, offset);
      } finally {
        await fh.close();
      }
      sendJson(res, 200, { success: true, received: buffer.length, offset });
    } catch (err) {
      sendJson(res, 500, { success: false, error: err?.message || 'Failed to write upload chunk' });
    }
    return;
  }

  if (pathname === '/api/upload/complete' && req.method === 'POST') {
    const uploadId = parsedUrl.searchParams.get('uploadId') || '';
    const session = uploadSessions.get(uploadId);
    if (!session) {
      sendJson(res, 404, { success: false, error: 'Invalid or expired upload session' });
      return;
    }

    try {
      const finalPath = path.join(UPLOADS_DIR, session.safeName);
      await fsp.rename(session.partPath, finalPath);
      const stat = await fsp.stat(finalPath);
      uploadSessions.delete(uploadId);

      const canonicalUrl = `/vps-uploads/${session.safeName}`;
      const directUrl = tunnelUrl ? `${tunnelUrl}/uploads/${session.safeName}` : canonicalUrl;
      sendJson(res, 200, {
        success: true,
        url: canonicalUrl,
        directUrl,
        filename: session.safeName,
        size: stat.size,
        storage: 'vps',
      });
    } catch (err) {
      uploadSessions.delete(uploadId);
      await fsp.unlink(session.partPath).catch(() => {});
      sendJson(res, 500, { success: false, error: err?.message || 'Failed to finalize upload' });
    }
    return;
  }

  // 3b. Delete unused uploaded media file from VPS disk
  if (pathname === '/api/upload' && req.method === 'DELETE') {
    const rawTarget =
      parsedUrl.searchParams.get('filename') ||
      parsedUrl.searchParams.get('url') ||
      (req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : '');
    const targetName = extractUploadFilename(rawTarget) || path.basename(rawTarget || '');
    if (!targetName) {
      sendJson(res, 400, { success: false, error: 'Missing filename or url parameter' });
      return;
    }
    const content = await readContentFile();
    const referenced = extractReferencedUploadFiles(content);
    if (referenced.has(targetName)) {
      sendJson(res, 200, { success: true, deleted: false, reason: 'still_referenced' });
      return;
    }
    const removed = await unlinkUploadIfExists(targetName);
    sendJson(res, 200, { success: true, deleted: removed, filename: targetName });
    return;
  }

  // 3c. List currently stored files on VPS disk
  if (pathname === '/api/uploads' && req.method === 'GET') {
    try {
      const names = (await fsp.readdir(UPLOADS_DIR)).filter((n) => !n.startsWith('.part_'));
      sendJson(res, 200, { ok: true, files: names });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err?.message || 'Failed to list uploads' });
    }
    return;
  }

  // 4. Uploaded Files Serving with Full HTTP Range Streaming (206 Partial Content for Video Seek)
  if ((pathname.startsWith('/uploads/') || pathname.startsWith('/vps-uploads/')) && (req.method === 'GET' || req.method === 'HEAD')) {
    const filePart = pathname.replace(/^\/(?:vps-)?uploads\//, '');
    const safeFile = path.basename(filePart);
    const fullPath = path.join(UPLOADS_DIR, safeFile);

    if (!safeFile || !fullPath.startsWith(UPLOADS_DIR)) {
      sendJson(res, 400, { error: 'Invalid file path' });
      return;
    }

    try {
      const stat = await fsp.stat(fullPath);
      if (!stat.isFile()) {
        sendJson(res, 404, { error: 'File not found' });
        return;
      }

      const ext = path.extname(safeFile).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const total = stat.size;
      const rangeHeader = req.headers.range;

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (!match) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= total || start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        fs.createReadStream(fullPath, { start, end }).pipe(res);
        return;
      }

      res.writeHead(200, {
        'Content-Length': total,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(fullPath).pipe(res);
      return;
    } catch {
      sendJson(res, 404, { error: 'File not found' });
      return;
    }
  }

  // 5. Serve built Vite SPA (dist/) when present — allows running full site directly on VPS too
  if ((req.method === 'GET' || req.method === 'HEAD') && !pathname.startsWith('/api/')) {
    const cleanRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const candidate = path.resolve(DIST_DIR, cleanRel);
    const hasExtension = path.extname(cleanRel) !== '';

    const serveStaticFile = async (targetPath) => {
      try {
        const stat = await fsp.stat(targetPath);
        if (!stat.isFile()) return false;
        const ext = path.extname(targetPath).toLowerCase();
        const ct = MIME_TYPES[ext] || 'application/octet-stream';
        const isImmutable = targetPath.includes(`${path.sep}assets${path.sep}`);
        res.writeHead(200, {
          'Content-Length': stat.size,
          'Content-Type': ct,
          'Cache-Control': isImmutable ? 'public, max-age=31536000, immutable' : 'no-cache',
        });
        if (req.method === 'HEAD') {
          res.end();
        } else {
          fs.createReadStream(targetPath).pipe(res);
        }
        return true;
      } catch {
        return false;
      }
    };

    if (candidate.startsWith(DIST_DIR) && (await serveStaticFile(candidate))) {
      return;
    }
    if (!hasExtension) {
      const spaIndex = path.join(DIST_DIR, 'index.html');
      if (await serveStaticFile(spaIndex)) {
        return;
      }
    }
  }

  sendJson(res, 404, { error: 'Not found' });
});

// Allow long-running streaming & chunked uploads without premature Node timeout resets
server.requestTimeout = 30 * 60 * 1000;
server.headersTimeout = 60 * 1000;
server.keepAliveTimeout = 65 * 1000;

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[levlox-academy-api] Listening on http://127.0.0.1:${PORT}`);
});
