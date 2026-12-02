const DEFAULT_GITHUB_REPO = 'levloxtech/levlox-page-new-one';
const DEFAULT_GITHUB_BRANCH = 'main';
const DEFAULT_SUPABASE_BUCKET = 'levlox-media';
const MAX_SERVERLESS_BYTES = 4.2 * 1024 * 1024;

function setHeaders(res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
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

function getSafeFileName(req) {
  const url = new URL(req.url || '/api/upload', 'http://localhost');
  const rawName = url.searchParams.get('filename') || `media_${Date.now()}.bin`;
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
  if (!data?.url) {
    throw new Error('Vercel Blob did not return a public URL');
  }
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

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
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
      error:
        'Cloud media storage is not configured on the host server (missing SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY, BLOB_READ_WRITE_TOKEN, or GITHUB_TOKEN). Use a Google Drive / YouTube share link in the "Google Drive / URL" tab, or configure storage in Vercel.',
    });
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
          'File exceeds Vercel serverless 4.2 MB request limit. Upload larger videos to Google Drive or YouTube and paste the link.',
      });
    }

    const safeName = getSafeFileName(req);
    const contentType = getContentType(safeName, req);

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
