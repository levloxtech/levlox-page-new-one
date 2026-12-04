import { spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_FILE = path.join(__dirname, '.env');
const DATA_DIR = path.join(__dirname, 'data');
const TUNNEL_FILE = path.join(DATA_DIR, 'tunnel-url.txt');

await fsp.mkdir(DATA_DIR, { recursive: true });

// Minimal .env loader (no external dependencies)
try {
  const envRaw = fs.readFileSync(ENV_FILE, 'utf8');
  for (const line of envRaw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      if (k && !process.env[k]) process.env[k] = v;
    }
  }
} catch {}

const TARGET_PORT = process.env.PORT || '20025';
const METRICS_ADDR = process.env.METRICS_ADDR || '127.0.0.1:20245';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const GITHUB_REPO = process.env.GITHUB_REPO || 'levloxtech/levlox-page-new-one';
const GITHUB_BRANCH = process.env.GITHUB_BRANCH || 'main';
const CONFIG_PATH = 'public/vps-config.json';

let lastPublishedUrl = '';

async function publishTunnelUrlToGithub(tunnelUrl) {
  if (!tunnelUrl || tunnelUrl === lastPublishedUrl) return;
  await fsp.writeFile(TUNNEL_FILE, `${tunnelUrl}\n`, 'utf8');

  if (!GITHUB_TOKEN) {
    console.log(`[levlox-academy-tunnel] Saved locally (${tunnelUrl}); GITHUB_TOKEN not set for registry sync.`);
    lastPublishedUrl = tunnelUrl;
    return;
  }

  const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/${CONFIG_PATH}`;
  let sha = null;
  try {
    const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(GITHUB_BRANCH)}`, {
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'levlox-academy-tunnel',
      },
    });
    if (getRes.ok) {
      const meta = await getRes.json();
      sha = meta.sha || null;
      const decoded = Buffer.from(meta.content || '', 'base64').toString('utf8');
      const existing = decoded.trim() ? JSON.parse(decoded) : {};
      if (existing.vpsUrl === tunnelUrl) {
        lastPublishedUrl = tunnelUrl;
        return;
      }
    }
  } catch (err) {
    console.error('[levlox-academy-tunnel] GitHub read check error:', err?.message || err);
  }

  const nextPayload = {
    vpsUrl: tunnelUrl,
    updatedAt: new Date().toISOString(),
  };

  try {
    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'levlox-academy-tunnel',
      },
      body: JSON.stringify({
        message: 'chore(vps): update live tunnel endpoint [skip ci]',
        content: Buffer.from(`${JSON.stringify(nextPayload, null, 2)}\n`, 'utf8').toString('base64'),
        branch: GITHUB_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });

    if (putRes.ok) {
      lastPublishedUrl = tunnelUrl;
      console.log(`[levlox-academy-tunnel] Registered live VPS HTTPS URL in GitHub registry: ${tunnelUrl}`);
    } else {
      const errText = await putRes.text().catch(() => '');
      console.error(`[levlox-academy-tunnel] GitHub publish failed (${putRes.status}): ${errText.slice(0, 180)}`);
    }
  } catch (err) {
    console.error('[levlox-academy-tunnel] GitHub publish error:', err?.message || err);
  }
}

function startTunnel() {
  console.log(`[levlox-academy-tunnel] Starting cloudflared tunnel to http://127.0.0.1:${TARGET_PORT} (metrics ${METRICS_ADDR})...`);

  const child = spawn(
    '/usr/local/bin/cloudflared',
    ['tunnel', '--no-autoupdate', '--metrics', METRICS_ADDR, '--url', `http://127.0.0.1:${TARGET_PORT}`],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const handleOutput = (chunk) => {
    const text = chunk.toString('utf8');
    const match = text.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
    if (match && match[0]) {
      publishTunnelUrlToGithub(match[0]);
    }
  };

  child.stdout.on('data', handleOutput);
  child.stderr.on('data', handleOutput);

  child.on('exit', (code, signal) => {
    console.error(`[levlox-academy-tunnel] cloudflared exited (code=${code}, signal=${signal}); restarting in 5s...`);
    setTimeout(startTunnel, 5000);
  });
}

startTunnel();
