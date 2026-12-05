# LEVLOX Website — Architecture & Operations Reference

> **Purpose:** Complete technical reference for maintaining and extending `levlox.in` (`levloxtech/levlox-page-new-one`).
> **Security Rule:** Never commit SSH passwords, API tokens, or secrets to this repository. Runtime tokens live only in untracked `.env` files on the VPS.

---

## 1. Live Infrastructure Overview

| Component | Host / Platform | Details |
| :--- | :--- | :--- |
| **Frontend & Custom Domain** | Cloudflare Workers Static Assets | `https://levlox.in` & `https://www.levlox.in` (`levlox-page-new-one.levloxtech.workers.dev`) |
| **GitHub Repository** | GitHub (`main` branch) | `https://github.com/levloxtech/levlox-page-new-one.git` (auto-deploys to Cloudflare on push) |
| **Build & Deploy Config** | `wrangler.jsonc` | `name: "levlox-page-new-one"`, `assets.directory: "./dist/"`, `not_found_handling: "single-page-application"` |
| **DNS / Nameservers** | Cloudflare | `arch.ns.cloudflare.com`, `raegan.ns.cloudflare.com` (GoDaddy domain pointed here) |
| **Media & Content API** | AICCloud VPS (`/var/www/levlox-academy-backend`) | Node HTTP server (`127.0.0.1:20025`) exposed via Cloudflare Quick Tunnel (`public/vps-config.json`) |

---

## 2. Critical Constraints (Do Not Break)

1. **Do NOT touch `/var/www/levlox-portal` on the VPS:**
   - The student portal (`levlox-backend` on port `20020` and its `tunnel` PM2 process) runs on the same VPS and must remain completely isolated and untouched.
   - Our academy backend uses **port `20025`**, PM2 app `levlox-academy-api`, and PM2 tunnel `levlox-academy-tunnel` (metrics on `127.0.0.1:20245`).
2. **Do NOT re-create `public/_redirects`:**
   - SPA routing is handled natively by `wrangler.jsonc` (`"not_found_handling": "single-page-application"`). Adding `/* /index.html 200` in `_redirects` breaks Cloudflare deployment with `[code: 100324]`.
3. **Static Hosting API Rules (`levlox.in`):**
   - Cloudflare Workers Static Assets returns `405 Method Not Allowed` for `POST /api/*`.
   - Frontend code must **never** call relative `/api/content` or `/api/upload` in production — always resolve the VPS URL first via `ensureVpsBaseUrl()` (`localStorage` cache → `/vps-config.json` → raw GitHub `public/vps-config.json`). Relative `/api/*` fallback is strictly limited to `localhost` / `127.0.0.1`.
4. **Never Persist `blob:` URLs:**
   - Temporary browser `blob:` URLs fail on other devices and after reload. `videoUtils.ts`, `AdminContentContext.tsx`, and `AdminModal.tsx` strip `blob:` URLs automatically.

---

## 3. Application Routes & Trainer Themes

Configured in `src/App.tsx` and `src/data/membersData.ts`:

| Route(s) | Page / Trainer | Palette Theme |
| :--- | :--- | :--- |
| `/` | `CompanyHomePage` (`https://levlox.in/`) | Editorial Cream `#FBFBF9`, Lime `#BEEE44`, Violet accents |
| `/abdul`, `/abdul-kalam`, `/mine` | Abdul Kalam Azad (Flagship) | **01. Lavender × Soft Neutrals** (`#A78BFA` / Deep Plum `#393044`) |
| `/asmi` | Asmi Cohort | **02. Berry Wine × Dusty Rose** (`#953F62` / `#FAF6F7`) |
| `/sathik` | Sathik Cohort | **04. Cherry Red × Muted Rose** (`#C51D3A` / `#F3E6E5`) |
| `/hari` | Hari Cohort | **05. Royal Sapphire × Cool Slate** (`#2563EB` / `#F4F7FC` / `#0F172A`) |
| `/admin` | Opens `AdminModal` | Manages all 4 trainers (`mine`, `asmi`, `sathik`, `hari`) |
| `/chatbot-challenge`, `/challenge` | `ChatbotChallengePage` | 10-step Streamlit + Groq RAG guide |
| `/student-projects`, `/students-projects` | `StudentProjectsPage` | Student showcase directory |

---

## 4. VPS Media & Content Backend (`vps-backend/`)

- **Server (`vps-backend/server.mjs`):**
  - `GET /api/health`: Health check (`service`, `port: 20025`, `tunnelUrl`, `uploadsCount`).
  - `GET /api/content` & `POST /api/content`: Reads/merges/writes `data/liveContent.json` atomically on VPS disk and auto-deletes orphaned `/vps-uploads/*` files no longer referenced in JSON.
  - `POST /api/upload`: Single-request upload for smaller files.
  - `POST /api/upload/init`, `POST /api/upload/chunk`, `POST /api/upload/complete`: **8 MB chunked uploads** (files > 10 MB, up to 10 GB guarded by VPS free disk space, bypassing Cloudflare's 100 MB request cap).
  - `GET /api/uploads` & `DELETE /api/upload`: List and safely delete unreferenced uploads.
  - `GET|HEAD /uploads/*` & `/vps-uploads/*`: Streams stored videos/images with full **HTTP `206 Partial Content` Range** support for instant video seeking.
- **Tunnel Auto-Updater (`vps-backend/tunnel.mjs`):**
  - Runs `cloudflared` pointing to `http://127.0.0.1:20025`, saves the active HTTPS `*.trycloudflare.com` URL to `data/tunnel-url.txt`, and (when `GITHUB_TOKEN` is set in VPS `.env`) updates `public/vps-config.json` on GitHub `main` automatically if the tunnel rotates.
- **Portable Media Paths:**
  - Uploaded files are stored in JSON as `/vps-uploads/<filename>`.
  - `resolveVpsMediaUrl()` in `src/utils/videoUtils.ts` dynamically resolves `/vps-uploads/...` (and older rotated `trycloudflare.com/uploads/...` URLs) to the active `vpsUrl` discovered at runtime.

---

## 5. Key Frontend Files

| File | Responsibility |
| :--- | :--- |
| `index.html` | Metadata, favicons (`/levlox-tab-logo.png`), Open Graph & Twitter tags |
| `public/_headers` | `no-store` for `/index.html`, `/liveContent.json`, `/vps-config.json`; `immutable` for `/assets/*` |
| `public/vps-config.json` | Active VPS Quick Tunnel URL (`vpsUrl`) read on startup |
| `public/liveContent.json` | Offline fallback content snapshot for all 4 trainers |
| `src/App.tsx` | Router routes + `ScrollManager` (route top scroll & `#hash` smooth scrolling) |
| `src/context/ThemeContext.tsx` | Route-to-trainer theme resolution & CSS custom property injection |
| `src/context/AdminContentContext.tsx` | Server sync (`syncWithServer`), VPS discovery, `updateContent`, `resetContent`, `pushAllToServer` |
| `src/utils/videoUtils.ts` | `ensureVpsBaseUrl()`, `resolveVpsMediaUrl()`, Google Drive / YouTube / direct MP4 & thumbnail parsers |
| `src/utils/fileUpload.ts` | Chunked (>10 MB) and direct upload to VPS, cleanup via `DELETE /api/upload` |
| `src/components/admin/AdminModal.tsx` | Multi-trainer CMS modal (`Top Hero Video`, `Next Workshop`, `Previous Workshop`, `Testimonials`) |
| `src/components/admin/MediaInputControl.tsx` | Dual mode (`Google Drive / URL` & `Upload File`), drag/drop + upload progress |
| `src/components/Hero.tsx` | Hero VSL player (inline on desktop, full-screen portal on mobile) |
| `src/components/PreviousWorkshop.tsx` | Inline recorded workshop player with custom thumbnail support |
| `src/components/Testimonials.tsx` | Carousel + uncropped lightbox video modal (`createPortal`) |
| `src/components/CleanVideoPlayer.tsx` | Custom minimalist HTML5 video player (Play/Pause, seek bar, time, mute, fullscreen) |
| `src/components/AdaptiveThumbnail.tsx` | Adapts landscape (`16:9`) and portrait (`9:16`) thumbnails cleanly |
| `src/pages/CompanyHomePage.tsx` | Main landing page (`https://levlox.in/`) |

---

## 6. Local Verification & Deployment Workflow

```powershell
# 1. Lint (must report 0 errors, 0 warnings)
npm run lint

# 2. Typecheck + Vite production build (outputs ./dist/)
npm run build

# 3. Commit and push to trigger automatic Cloudflare Workers deploy
git add <files>
git commit -m "Describe change"
git push origin main
```

---

## 7. Known External Notes (As of Dec 5, 2026)

- **Vercel `levloxstudent.com` links (`402 Payment Required`):**
  - `CompanyHomePage.tsx` "Try Now" / "Student Portal" buttons link to `https://levloxstudent.com/register`, which currently returns `402 Payment Required` from Vercel.
  - Abdul's `previousWorkshop.videoUrl` on VPS also currently references a legacy `levloxstudent.com` MP4 returning `402` — re-upload or paste a valid video in `/admin` when ready.
- **Google Drive `<iframe>` console warnings:**
  - When a trainer Hero Video uses a Google Drive `/preview` iframe (`asmi`, `sathik`, `hari`), Chrome logs Drive's own `frame-ancestors` / `accounts.google.com` / `Permissions policy: unload` iframe messages. Switching to direct VPS MP4 uploads eliminates them completely.
- **Quick Production Health Checks:**
  - Site HTML & routes: `https://levlox.in/`, `/abdul`, `/asmi`, `/hari`, `/sathik`, `/vps-config.json`
  - VPS API: `<vpsUrl>/api/health`, `<vpsUrl>/api/content`, `<vpsUrl>/api/uploads`
