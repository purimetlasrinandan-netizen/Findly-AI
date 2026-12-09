# Findly AI — Google Cloud Run Deployment Guide

## 1. Architecture on Cloud Run

- **Single-Origin Deployment**: The multi-stage [Dockerfile](Dockerfile) builds the React + Vite frontend (`frontend/dist`) and serves it directly from the Express backend (`backend/src/server.js`) alongside `/api/*` and `/uploads/*`.
- **Port Binding**: The backend listens on `0.0.0.0` using `process.env.PORT` (defaulting to `8080` inside the container, matching Cloud Run's `PORT` injection).
- **Node.js Runtime**: Uses `node:22-alpine` (`engines.node >= 22.13.0`), where built-in `node:sqlite` is available without experimental flags.
- **CORS**: In production (`NODE_ENV=production`), wildcard CORS is disabled. Frontend and API share the same origin; if you ever host the frontend separately, set `CORS_ORIGIN=https://your-frontend-domain`.

---

## 2. Critical Persistence Limitations on Cloud Run

> **IMPORTANT:** Cloud Run containers have an **ephemeral in-memory/local filesystem**.
> - **SQLite (`backend/data/findly.db`)** and **local image uploads (`backend/uploads/`)** are **NOT durable** on Cloud Run.
> - Data will be lost when an instance scales to zero, restarts, deploys a new revision, or scales out to multiple instances (each instance would have its own isolated SQLite file).

### Recommended Production Upgrades for Durable Persistence

1. **Uploaded Images → Google Cloud Storage (GCS)**
   - Create a private/public GCS bucket (e.g. `gs://findly-ai-uploads-<project-id>`).
   - Replace `multer.diskStorage` in `backend/src/routes/api.js` with `multer.memoryStorage()` + `@google-cloud/storage` to stream validated images directly to GCS, and store the `gs://` or signed HTTPS URL in the database.
2. **Database → Managed Database (Cloud SQL for PostgreSQL or Firestore)**
   - Replace `node:sqlite` in `backend/src/db.js` with **Cloud SQL for PostgreSQL** (via `@google-cloud/cloud-sql-connector` + `pg`) or **Cloud Firestore** so all Cloud Run instances share durable, ACID-compliant state.

---

## 3. Secure Gemini API Key Configuration

**Never** bake `GEMINI_API_KEY` into the Docker image or commit it to Git. Store it in **Google Secret Manager** and inject it at runtime:

```bash
# 1. Create the secret in Secret Manager
printf "%s" "YOUR_ACTUAL_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-

# 2. Grant the Cloud Run service account access (replace PROJECT_NUMBER)
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

---

## 4. Build & Deploy to Cloud Run

From the repository root:

```bash
# Set your GCP project and region
gcloud config set project YOUR_PROJECT_ID
gcloud config set run/region asia-south1

# Build and deploy directly from source using the Dockerfile
gcloud run deploy findly-ai \
  --source . \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "NODE_ENV=production,GEMINI_MODEL=gemini-2.5-flash" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

### Verify After Deployment
```bash
# Replace SERVICE_URL with the URL output by gcloud run deploy
curl https://SERVICE_URL/api/health
```
Expected response when `GEMINI_API_KEY` is configured:
```json
{
  "ok": true,
  "gemini_configured": true,
  "vision_mode": "gemini",
  "categories": ["..."]
}
```
