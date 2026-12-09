# Findly AI — Vercel Multi-Service Deployment Guide

## 1. Multi-Service Architecture (`vercel.json`)

Findly AI uses **Vercel Services** to deploy both `frontend` and `backend` in one Vercel project under a single domain:

- **`backend`** (`root: "backend"`, `framework: "express"`, `entrypoint: "src/server.js"`):
  - Handles `/api/(.*)` and `/uploads/(.*)` via top-level rewrites.
  - Exports the Express `app` as default (`export default app`) for Vercel's Express runtime while preserving `app.listen(...)` for local development.
- **`frontend`** (`root: "frontend"`, `framework: "vite"`):
  - Handles all public page routes via `/(.*)`.
  - Uses relative `/api/*` and `/uploads/*` requests (same-origin), so no internal service bindings are required.

---

## 2. Storage & Persistence Limitations on Vercel

> **IMPORTANT:** Local SQLite (`node:sqlite`) and `/tmp` disk uploads are **NOT permanently persistent** on Vercel.
> - Vercel's deployment bundle (`/var/task`) is read-only. When `process.env.VERCEL` is set, [backend/src/db.js](backend/src/db.js) writes to `/tmp/findly-data/findly.db` and `/tmp/findly-uploads` (unless `FINDLY_DATA_DIR`, `FINDLY_UPLOADS_DIR`, or `FINDLY_DB_PATH` are explicitly set).
> - `/tmp` is **ephemeral and per-instance** — data and uploaded images are lost on cold starts, deployments, or across concurrent serverless invocations.

### Recommended Permanent Storage for Production
1. **Uploaded Images**: Migrate `multer.diskStorage` in `backend/src/routes/api.js` to **Vercel Blob** (`@vercel/blob`) or **Google Cloud Storage** (`@google-cloud/storage`).
2. **Database**: Migrate `node:sqlite` in `backend/src/db.js` to a managed serverless database such as **Turso (libSQL)**, **Neon (PostgreSQL)**, **Supabase**, or **Cloud SQL**.

---

## 3. Serverless Function Execution Limits (Fluid Compute)

- **Vercel Hobby Plan**: With **Fluid Compute** (enabled by default for new projects), the default and maximum function duration is **300 seconds (5 minutes)**.
- **Vercel Pro / Enterprise Plans**: Default duration is **300 seconds**, with a standard maximum of **800 seconds** (and up to 1,800s in Beta).
- **Gemini Vision Timeout**: [backend/src/services/geminiVision.js](backend/src/services/geminiVision.js) uses a `20000` ms (20s) timeout by default (configurable via `GEMINI_TIMEOUT_MS`), well within the 300s Hobby limit, and falls back gracefully if Gemini is unreachable.
- **Upload Size**: Vercel serverless function request payloads have a **4.5 MB** body limit. Although `multer` allows up to 5 MB locally, keep uploaded images under ~4 MB on Vercel (or use direct-to-Blob client uploads for larger files).
- **Project Settings Checklist**:
  - **Framework Preset**: Set to **Services** (auto-detected from root `vercel.json`).
  - **Node.js Version**: Set to **22.x** (matches `engines.node >= 22.13.0` in `backend/package.json` for unflagged `node:sqlite`).

---

## 4. Environment Variables (Server-Side Only)

Configure these in **Vercel Dashboard → Project Settings → Environment Variables** (never prefix with `VITE_`):

- `GEMINI_API_KEY`: Your Google Gemini API key (read strictly server-side in `backend/src/services/geminiVision.js`).
- `GEMINI_MODEL`: `gemini-2.5-flash` (optional, defaults to `gemini-2.5-flash`).
- `GEMINI_TIMEOUT_MS`: Optional timeout override in milliseconds.

---

## 5. Local Testing & Deployment Commands

1. **Test both services together locally with Vercel CLI**:
   ```bash
   vercel dev
   ```
2. **Deploy preview**:
   ```bash
   vercel
   ```
3. **Deploy to production**:
   ```bash
   vercel --prod
   ```
