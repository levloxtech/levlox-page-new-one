import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_GITHUB_REPO = 'levloxtech/levlox-page-new-one';
const DEFAULT_GITHUB_BRANCH = 'main';
const CONTENT_FILE_PATH = 'public/liveContent.json';
const VPS_CONFIG_PATH = 'public/vps-config.json';
const KV_KEY = 'levlox:liveContent';

function setHeaders(res, syncState = 'configured', storageProvider = 'unconfigured', vpsUrl = '') {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'X-Levlox-Sync, X-Levlox-Storage, X-Levlox-Vps-Url');
  res.setHeader('X-Levlox-Sync', syncState);
  res.setHeader('X-Levlox-Storage', storageProvider);
  if (vpsUrl) {
    res.setHeader('X-Levlox-Vps-Url', vpsUrl);
  }
}

function getGithubConfig() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH;
  if (!token) return null;
  return { token, repo, branch };
}

async function resolveVpsUrl() {
  if (process.env.VPS_BACKEND_URL) {
    return process.env.VPS_BACKEND_URL.replace(/\/+$/, '');
  }

  const gh = getGithubConfig();
  const repo = gh?.repo || process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO;
  const branch = gh?.branch || process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH;

  // 1. Read live VPS tunnel registry via GitHub Contents API (no CDN staleness)
  if (gh) {
    try {
      const apiUrl = `https://api.github.com/repos/${repo}/contents/${VPS_CONFIG_PATH}?ref=${encodeURIComponent(branch)}`;
      const res = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${gh.token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'levlox-vercel-proxy',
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

  // 2. Fallback to bundled public/vps-config.json on disk
  try {
    const filePath = path.resolve(process.cwd(), VPS_CONFIG_PATH);
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.vpsUrl) return String(parsed.vpsUrl).replace(/\/+$/, '');
  } catch {}

  return '';
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return {
    url: url.replace(/\/+$/, ''),
    key,
    table: process.env.SUPABASE_CONTENT_TABLE || 'levlox_content',
  };
}

function getFirebaseConfig() {
  const url = process.env.FIREBASE_DATABASE_URL;
  if (!url) return null;
  return {
    url: url.replace(/\/+$/, ''),
    auth: process.env.FIREBASE_AUTH_TOKEN || '',
  };
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function readBundledContent() {
  try {
    const filePath = path.resolve(process.cwd(), CONTENT_FILE_PATH);
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string') {
    return JSON.parse(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function readFromSupabase(sb) {
  const res = await fetch(`${sb.url}/rest/v1/${sb.table}?id=eq.live&select=data`, {
    headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`Supabase read failed (${res.status})`);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0 || !rows[0]?.data) return await readBundledContent();
  return rows[0].data;
}

async function writeToSupabase(sb, nextContent) {
  const res = await fetch(`${sb.url}/rest/v1/${sb.table}`, {
    method: 'POST',
    headers: {
      apikey: sb.key,
      Authorization: `Bearer ${sb.key}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: 'live', data: nextContent, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase write failed (${res.status}): ${errText.slice(0, 180)}`);
  }
}

async function readFromFirebase(fb) {
  const authSuffix = fb.auth ? `?auth=${encodeURIComponent(fb.auth)}` : '';
  const res = await fetch(`${fb.url}/levloxContent.json${authSuffix}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Firebase read failed (${res.status})`);
  const data = await res.json();
  if (!data || typeof data !== 'object') return await readBundledContent();
  return data;
}

async function writeToFirebase(fb, nextContent) {
  const authSuffix = fb.auth ? `?auth=${encodeURIComponent(fb.auth)}` : '';
  const res = await fetch(`${fb.url}/levloxContent.json${authSuffix}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nextContent),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firebase write failed (${res.status}): ${errText.slice(0, 180)}`);
  }
}

async function readFromKv(kv) {
  const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
    headers: { Authorization: `Bearer ${kv.token}` },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`KV read failed with status ${res.status}`);
  const payload = await res.json();
  if (!payload || payload.result == null) return await readBundledContent();
  return typeof payload.result === 'string' ? JSON.parse(payload.result) : payload.result;
}

async function writeToKv(kv, nextContent) {
  const serialized = JSON.stringify(nextContent);
  const res = await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(serialized),
  });
  if (!res.ok) {
    const rawRes = await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}` },
      body: serialized,
    });
    if (!rawRes.ok) throw new Error(`KV write failed with status ${rawRes.status}`);
  }
}

async function readFromGithub(gh) {
  const apiUrl = `https://api.github.com/repos/${gh.repo}/contents/${CONTENT_FILE_PATH}?ref=${encodeURIComponent(gh.branch)}`;
  const res = await fetch(apiUrl, {
    headers: {
      Authorization: `Bearer ${gh.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'levlox-admin-sync',
    },
    cache: 'no-store',
  });
  if (res.status === 404) return { content: await readBundledContent(), sha: null };
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub read failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = await res.json();
  const decoded = Buffer.from(data.content || '', 'base64').toString('utf8');
  return { content: decoded.trim() ? JSON.parse(decoded) : {}, sha: data.sha || null };
}

async function writeToGithub(gh, nextContent, sha) {
  const apiUrl = `https://api.github.com/repos/${gh.repo}/contents/${CONTENT_FILE_PATH}`;
  const encoded = Buffer.from(`${JSON.stringify(nextContent, null, 2)}\n`, 'utf8').toString('base64');
  const body = {
    message: 'chore(admin): sync live trainer content',
    content: encoded,
    branch: gh.branch,
  };
  if (sha) body.sha = sha;

  const res = await fetch(apiUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${gh.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'levlox-admin-sync',
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub write failed (${res.status}): ${errText.slice(0, 200)}`);
  }
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    setHeaders(res, 'configured', 'vps');
    return res.status(204).end();
  }

  // Priority 0: Dedicated VPS Backend (Local disk storage + video streaming)
  const vpsUrl = await resolveVpsUrl();
  if (vpsUrl) {
    try {
      if (req.method === 'GET') {
        const vpsRes = await fetch(`${vpsUrl}/api/content`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(6000),
        });
        if (vpsRes.ok) {
          const vpsData = await vpsRes.json();
          setHeaders(res, 'configured', 'vps', vpsUrl);
          return res.status(200).json(vpsData);
        }
      } else if (req.method === 'POST') {
        const incoming = await readJsonBody(req);
        if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
          setHeaders(res, 'configured', 'vps', vpsUrl);
          return res.status(400).json({ ok: false, error: 'Invalid content payload' });
        }
        const vpsRes = await fetch(`${vpsUrl}/api/content`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(incoming),
          signal: AbortSignal.timeout(8000),
        });
        if (vpsRes.ok) {
          const result = await vpsRes.json();
          setHeaders(res, 'configured', 'vps', vpsUrl);
          return res.status(200).json({ ...result, storage: 'vps', vpsUrl });
        }
      } else {
        setHeaders(res, 'configured', 'vps', vpsUrl);
        return res.status(405).json({ ok: false, error: 'Method not allowed' });
      }
    } catch {
      // Fall through cleanly to secondary storage backends if VPS is briefly restarting
    }
  }

  const sb = getSupabaseConfig();
  const fb = getFirebaseConfig();
  const kv = getKvConfig();
  const gh = getGithubConfig();

  const provider = sb ? 'supabase' : fb ? 'firebase' : kv ? 'kv' : gh ? 'github' : 'unconfigured';
  const isConfigured = provider !== 'unconfigured';
  setHeaders(res, isConfigured ? 'configured' : 'unconfigured', provider, vpsUrl);

  if (!isConfigured) {
    if (req.method === 'GET') {
      const bundled = await readBundledContent();
      return res.status(200).json(bundled);
    }

    return res.status(503).json({
      ok: false,
      configured: false,
      storage: 'unconfigured',
      error:
        'No remote backend or database is connected yet. Check VPS backend tunnel or Vercel Environment Variables.',
    });
  }

  if (req.method === 'GET') {
    try {
      let content;
      if (sb) content = await readFromSupabase(sb);
      else if (fb) content = await readFromFirebase(fb);
      else if (kv) content = await readFromKv(kv);
      else content = (await readFromGithub(gh)).content;
      return res.status(200).json(content);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        configured: true,
        storage: provider,
        error: err?.message || 'Failed to load remote content',
      });
    }
  }

  if (req.method === 'POST') {
    try {
      const incoming = await readJsonBody(req);
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
        return res.status(400).json({ ok: false, error: 'Invalid content payload' });
      }

      if (sb) {
        const existing = await readFromSupabase(sb).catch(() => ({}));
        const merged = { ...existing, ...incoming };
        await writeToSupabase(sb, merged);
        return res.status(200).json({ ok: true, storage: 'supabase', data: merged });
      }

      if (fb) {
        const existing = await readFromFirebase(fb).catch(() => ({}));
        const merged = { ...existing, ...incoming };
        await writeToFirebase(fb, merged);
        return res.status(200).json({ ok: true, storage: 'firebase', data: merged });
      }

      if (kv) {
        const existing = await readFromKv(kv).catch(() => ({}));
        const merged = { ...existing, ...incoming };
        await writeToKv(kv, merged);
        return res.status(200).json({ ok: true, storage: 'kv', data: merged });
      }

      const { content: existing, sha } = await readFromGithub(gh);
      const merged = { ...existing, ...incoming };
      await writeToGithub(gh, merged, sha);
      return res.status(200).json({ ok: true, storage: 'github', data: merged });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        configured: true,
        storage: provider,
        error: err?.message || 'Failed to save content remotely',
      });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
