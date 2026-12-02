import { readFile } from 'node:fs/promises';
import path from 'node:path';

const DEFAULT_GITHUB_REPO = 'levloxtech/levlox-page-new-one';
const DEFAULT_GITHUB_BRANCH = 'main';
const CONTENT_FILE_PATH = 'public/liveContent.json';
const KV_KEY = 'levlox:liveContent';

function setHeaders(res, syncState = 'configured') {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'X-Levlox-Sync');
  res.setHeader('X-Levlox-Sync', syncState);
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

function getGithubConfig() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;
  return {
    token,
    repo: process.env.GITHUB_REPO || DEFAULT_GITHUB_REPO,
    branch: process.env.GITHUB_BRANCH || DEFAULT_GITHUB_BRANCH,
  };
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

async function readFromKv(kv) {
  const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_KEY)}`, {
    headers: { Authorization: `Bearer ${kv.token}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`KV read failed with status ${res.status}`);
  }
  const payload = await res.json();
  if (!payload || payload.result == null) {
    return await readBundledContent();
  }
  return typeof payload.result === 'string' ? JSON.parse(payload.result) : payload.result;
}

async function writeToKv(kv, nextContent) {
  const serialized = JSON.stringify(nextContent);
  const res = await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kv.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(serialized),
  });
  if (!res.ok) {
    // Fallback to raw path style if REST endpoint expects raw string
    const rawRes = await fetch(`${kv.url}/set/${encodeURIComponent(KV_KEY)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}` },
      body: serialized,
    });
    if (!rawRes.ok) {
      throw new Error(`KV write failed with status ${rawRes.status}`);
    }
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
  if (res.status === 404) {
    return { content: await readBundledContent(), sha: null };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub read failed (${res.status}): ${errText.slice(0, 180)}`);
  }
  const data = await res.json();
  const decoded = Buffer.from(data.content || '', 'base64').toString('utf8');
  return {
    content: decoded.trim() ? JSON.parse(decoded) : {},
    sha: data.sha || null,
  };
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
  const kv = getKvConfig();
  const gh = getGithubConfig();
  const isConfigured = Boolean(kv || gh);

  setHeaders(res, isConfigured ? 'configured' : 'unconfigured');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (!isConfigured) {
    if (req.method === 'GET') {
      // Serve bundled default JSON cleanly (HTTP 200) so visitors never see 503 console errors,
      // while X-Levlox-Sync: unconfigured signals the Admin Panel that remote saves require env setup.
      const bundled = await readBundledContent();
      return res.status(200).json(bundled);
    }

    return res.status(503).json({
      ok: false,
      configured: false,
      error:
        'Remote content sync is not configured yet. Add KV_REST_API_URL + KV_REST_API_TOKEN or GITHUB_TOKEN in Vercel Environment Variables and redeploy.',
    });
  }

  if (req.method === 'GET') {
    try {
      const content = kv ? await readFromKv(kv) : (await readFromGithub(gh)).content;
      return res.status(200).json(content);
    } catch (err) {
      return res.status(500).json({
        ok: false,
        configured: true,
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
        error: err?.message || 'Failed to save content remotely',
      });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
