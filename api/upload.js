import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_GITHUB_REPO = 'levloxtech/levlox-page-new-one';
const DEFAULT_GITHUB_BRANCH = 'main';
const DEFAULT_SUPABASE_BUCKET = 'levlox-media';
const VPS_CONFIG_PATH = 'public/vps-config.json';
const MAX_SERVERLESS_BYTES = 4.2 * 1024 * 1024;

function setHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-filename');
}

async function readRawBody(req) {
  if (req.body && Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function getRawInputName(req) {
  const url = new URL(req.url || '/api/upload', 'http://localhost');
  const headerName = req.headers['x-filename'] ? decodeURIComponent(String(req.headers['x-filename'])) : '';
  return url.searchParams.get('filename') || headerName || `media_${Date.now()}.bin`;
}

function getSafeFileName(rawName) {
  const dotIdx = rawName.lastIndexOf('.');
  const baseRaw = dotIdx > 0 ? rawName.slice(0, dotIdx) : rawName;
  const extRaw = dotIdx > 0 ? rawName.slice(dotIdx) : '';
  const baseName = baseRaw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_') || 'media';
  const ext = extRaw.replace(/[^a-zA-Z0-9.]/g, '') || '';
  return `${baseName}_${Date.now()}${ext}`;
}

function getContentType(fileName, req) {
  const headerType = req.headers['content-type'];
  if (headerType && !headerType.includes('application/octet-stream')) {
    return headerType;
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

async function resolveVpsUrl() {
  if (process.env.VPS_BACKEND_URL) {
    return process.env.VPS_BACKEND_URL.replace(/\/+$/, '');
  }
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH;

  if (token) {
    try {
      const apiUrl = `https://api.github.com/repos/${repo}/contents/${VPS_CONFIG_PATH}?ref=${encodeURIComponent(branch)}`;
      const res = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'levlox-vercel-upload-proxy',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const meta = await res.json();
        const decoded = Buffer.from(meta.content || '', 'base64').toString('utf8');
        const parsed = decoded.trim() ? JSON.parse(decoded) : {};
        if (parsed?.vpsUrl) return String(parsed.vpsUrl).replace(/\/+$/, '');
      }
    } catch {}
  }

  try {
    const filePath = path.resolve(process.cwd(), VPS_CONFIG_PATH);
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.vpsUrl) return String(parsed.vpsUrl).replace(/\/+$/, '');
  } catch {}

  return '';
}

async function uploadToSupabase(url, key, bucket, safeName, buffer, contentType) {
  const cleanUrl = url.replace(/\/+$/, '');
  const objectPath = encodeURIComponent(safeName);
  const res = await fetch(`${cleanUrl}/storage/v1/object/${bucket}/${objectPath}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: buffer,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  return `${cleanUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
}

async function uploadToVercelBlob(token, safeName, buffer, contentType) {
  const res = await fetch(`https://blob.vercel-storage.com/uploads/${encodeURIComponent(safeName)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-api-version': '7',
      'x-content-type': contentType,
      'x-add-random-suffix': '0',
    },
    body: buffer,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Vercel Blob upload failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  if (!data?.url) throw new Error('Vercel Blob did not return a public URL');
  return data.url;
}

async function uploadToGithub(token, safeName, buffer) {
  const repo = process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH;
  const repoPath = `public/uploads/${safeName}`;
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${repoPath}`;

  const res = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'levlox-admin-upload',
    },
    body: JSON.stringify({
      message: `chore(admin): upload media ${safeName}`,
      content: buffer.toString('base64'),
      branch,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub upload failed (${res.status}): ${errText.slice(0, 180)}`);
  }

  return `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(branch)}/${repoPath}`;
}

export default async function handler(req, res) {
  setHeaders(res);

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'DELETE') {
    const vpsUrl = await resolveVpsUrl();
    if (!vpsUrl) {
      return res.status(200).json({ success: true, deleted: false });
    }
    try {
      const reqUrl = new URL(req.url || '/api/upload', 'http://localhost');
      const vpsRes = await fetch(`${vpsUrl}/api/upload${reqUrl.search}`, {
        method: 'DELETE',
        signal: AbortSignal.timeout(5000),
      });
      const data = await vpsRes.json().catch(() => ({ success: false }));
      return res.status(vpsRes.status).json(data);
    } catch (err) {
      return res.status(500).json({ success: false, error: err?.message || 'Delete failed' });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const buffer = await readRawBody(req);
    if (!buffer.length) {
      return res.status(400).json({ success: false, error: 'Empty upload body' });
    }

    if (buffer.length > MAX_SERVERLESS_BYTES) {
      return res.status(413).json({
        success: false,
        error:
          'File exceeds Vercel serverless 4.2 MB proxy limit. Direct VPS uploads support up to 500 MB when connected.',
      });
    }

    const rawName = getRawInputName(req);
    const contentType = getContentType(rawName, req);

    // Priority 0: Proxy to VPS local storage
    const vpsUrl = await resolveVpsUrl();
    if (vpsUrl) {
      try {
        const vpsRes = await fetch(`${vpsUrl}/api/upload?filename=${encodeURIComponent(rawName)}`, {
          method: 'POST',
          headers: { 'Content-Type': contentType },
          body: buffer,
        });
        if (vpsRes.ok) {
          const data = await vpsRes.json();
          return res.status(200).json(data);
        }
      } catch {}
    }

    const sbUrl = process.env.SUPABASE_URL;
    const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const sbBucket = process.env.SUPABASE_STORAGE_BUCKET || DEFAULT_SUPABASE_BUCKET;
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const ghToken = process.env.GITHUB_TOKEN;

    if ((!sbUrl || !sbKey) && !blobToken && !ghToken) {
      return res.status(503).json({
        success: false,
        configured: false,
        error: 'No upload storage is connected on the server.',
      });
    }

    const safeName = getSafeFileName(rawName);
    let url;
    let storage;
    if (sbUrl && sbKey) {
      url = await uploadToSupabase(sbUrl, sbKey, sbBucket, safeName, buffer, contentType);
      storage = 'supabase-storage';
    } else if (blobToken) {
      url = await uploadToVercelBlob(blobToken, safeName, buffer, contentType);
      storage = 'vercel-blob';
    } else {
      url = await uploadToGithub(ghToken, safeName, buffer);
      storage = 'github';
    }

    return res.status(200).json({
      success: true,
      url,
      filename: safeName,
      size: buffer.length,
      storage,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: err?.message || 'Upload failed on server',
    });
  }
}

export const config = {
  api: {
    bodyParser: false,
  },
};
