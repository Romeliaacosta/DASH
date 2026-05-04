# Deployment Guide

How to run DASH locally and deploy it to production. If you follow this doc from top to bottom, you should have a working setup without needing to ask anyone.

See the [README](README.md) for a shorter quick-start version.

---

## Table of Contents

1. [Local Development Setup](#1-local-development-setup)
2. [Production Deployment](#2-production-deployment)
3. [Environment Variables Reference](#3-environment-variables-reference)
4. [Troubleshooting](#4-troubleshooting)

---

## 1. Local Development Setup

### Prerequisites

| Tool | Version | Notes |
|------|---------|-------|
| Python | 3.10+ | For the FastAPI backend |
| Node.js | 18+ | For the React frontend |
| npm | Comes with Node.js | Frontend package manager |
| Git | Latest | Version control |
| Firebase CLI | Latest | Only needed for deployment, not local dev |
| Google Cloud CLI (`gcloud`) | Latest | Only needed for backend deployment |

### Clone the Repository

```bash
git clone https://github.com/UTEP-CS-SP26/project-repository-team-1.git
cd project-repository-team-1
```

### Backend Setup

#### 1. Get the environment files

The backend needs two files that are not tracked in Git for security reasons:

- `.env` -- API keys (Gemini, OpenRouter)
- `serviceAccountKey.json` -- Firebase service account credentials

Download both from the team's shared **SharePoint Site > Environment Files** folder and place them in the `backend/` directory.

If you already have a `.env` file, compare it against `backend/.env.example` to make sure nothing is missing.

#### 2. Create a virtual environment and install dependencies

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: .\venv\Scripts\activate
pip install -r requirements.txt
```

#### 3. Start the backend server

```bash
uvicorn app.main:app --reload --port 8000
```

The `--reload` flag turns on hot-reloading, so changes to Python files take effect without restarting the server.

### Frontend Setup

Open a second terminal (keep the backend running in the first one):

```bash
cd frontend
npm install
npm run dev
```

### Verify Everything Works

| Service | URL | What to Check |
|---------|-----|---------------|
| Frontend | http://localhost:5173 | Login page loads, DASH logo visible |
| Backend API | http://localhost:8000 | Should return `{"detail":"Not Found"}` (that is normal, the API lives under `/api/`) |
| Swagger Docs | http://localhost:8000/docs | Interactive API documentation loads |
| Health Check | http://localhost:8000/api/health | Returns `{"status": "ok"}` |

### How Local Routing Works

During local development, Vite proxies all `/api/**` requests from the frontend (port 5173) to the backend (port 8000). This is configured in `frontend/vite.config.js`:

```js
server: {
  proxy: {
    '/api': 'http://localhost:8000',
  },
},
```

The frontend just makes requests to `/api/...` and Vite forwards them -- it never needs to know the backend URL directly. In production, Firebase Hosting does the same thing through its rewrite rules (see Section 2).

### Test Credentials

All test accounts use the same password: `123LetMeIn!`

| Role | Email |
|------|-------|
| Administrator | administrator@dash.com |
| Administrator | mmoran7@utep.edu |
| Faculty | dmmejia2@utep.edu |
| Faculty | abaquier1@miners.utep.edu |
| Front Desk | cjmoreno3@miners.utep.edu |
| Front Desk | marcoaf@miners.utep.edu |
| New Hire | misalazar@miners.utep.edu |
| New Hire | racosta23@miners.utep.edu |

You can also use the **Demo Access (Testing Only)** buttons on the login page to browse the app without entering credentials.

---

## 2. Production Deployment

### Architecture Overview

```
                        ┌─────────────────────────────┐
                        │     Firebase Hosting          │
   User visits          │  dash-utep26.web.app          │
   dash-utep26.web.app  │                               │
   ───────────────────> │  Serves frontend/dist/        │
                        │  (React SPA built by Vite)    │
                        │                               │
                        │  Rewrite rules:               │
                        │  /api/** ──────┐              │
                        │  /**    → index.html          │
                        └────────────────┼──────────────┘
                                         │
                                         v
                        ┌─────────────────────────────┐
                        │     Google Cloud Run          │
                        │  dash-backend                 │
                        │  (us-central1)                │
                        │                               │
                        │  FastAPI container             │
                        │  Python 3.12-slim             │
                        │  Port 8080                    │
                        │                               │
                        │  Uses:                        │
                        │  - Firestore (database)       │
                        │  - Firebase Storage (files)   │
                        │  - Gemini API (AI features)   │
                        │  - OpenRouter (AI fallback)   │
                        └─────────────────────────────┘
```

Firebase Hosting serves the compiled React SPA from `frontend/dist/`. Any request to `/api/**` gets forwarded to the Cloud Run backend through rewrite rules in `firebase.json`. All other routes (like `/dashboard` or `/requests/123`) serve `index.html` so React Router can handle client-side routing.

The backend runs as a Docker container on Cloud Run and uses Application Default Credentials for Firebase access, so no `serviceAccountKey.json` is needed in production.

### Prerequisites for Deployment

Before your first deploy, you need:

1. **Firebase CLI** installed and logged in:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```

2. **Google Cloud CLI** installed, authenticated, and pointed at the right project:
   ```bash
   gcloud auth login
   gcloud config set project dash-utep26
   ```

3. **Firebase Blaze plan** enabled (required for Cloud Run integration). Blaze is pay-as-you-go, but the free tier covers most development usage.

### Deploy the Frontend

#### 1. Build the frontend

```bash
cd frontend
npm install
npm run build
```

This produces `frontend/dist/`, which Firebase Hosting serves. Make sure the build finishes with no errors before deploying.

#### 2. Deploy to a preview channel (optional but recommended)

Preview channels create a temporary URL so you can check things before going live:

```bash
firebase hosting:channel:deploy staging
```

Firebase prints a preview URL like `https://dash-utep26--staging-xxxxx.web.app`. Open it and verify everything works.

#### 3. Deploy to production

```bash
firebase deploy --only hosting
```

This pushes `frontend/dist/` to the live URL: **https://dash-utep26.web.app**

### Deploy the Backend

The backend is containerized with the `Dockerfile` in `backend/` and deployed to Google Cloud Run. Cloud Build creates the Docker image remotely, so you do not need Docker installed locally.

```bash
cd backend
gcloud run deploy dash-backend \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GEMINI_API_KEY=<your-key>" \
  --set-env-vars "OPENROUTER_API_KEY=<your-key>" \
  --set-env-vars "OPEN_SUMMARY_API_KEY=<your-key>" \
  --set-env-vars "CORS_ORIGINS=https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com"
```

**What each flag does:**

| Flag | Purpose |
|------|---------|
| `--source .` | Builds the Dockerfile remotely via Cloud Build from the current directory |
| `--region us-central1` | Deploys to US Central (must match the region in `firebase.json`) |
| `--allow-unauthenticated` | Makes the API publicly accessible (Firebase Auth handles app-level auth) |
| `--set-env-vars` | Sets environment variables in the Cloud Run service config |

After deployment, `gcloud` prints the service URL (something like `https://dash-backend-xxxxx-uc.a.run.app`). You generally do not need this URL directly because Firebase Hosting routes `/api/**` traffic to Cloud Run automatically.

### Cold Start Mitigation

By default, Cloud Run scales `dash-backend` down to zero when nobody is hitting it. The first request after the service has been idle for a while has to spin up a new container, which takes 5-15 seconds. In the UI this shows up as a slow login screen or a slow first dashboard load.

To keep one instance warm at all times, set `--min-instances=1`:

```bash
gcloud run services update dash-backend \
  --region=us-central1 \
  --min-instances=1
```

After this, the first user to hit the API after a quiet period gets a normal response instead of a 10-second wait. The change has no effect on subsequent requests, since Cloud Run was already keeping a warm instance for those.

**Cost:** Around $5/month with the default CPU-throttling setting. Cloud Run only bills full CPU during request handling, so the idle warm instance is charged at the lower idle rate. Memory is billed continuously while the instance is up. It is a small recurring cost but not free, so flag it in the team budget before turning it on.

**Rollback:** To turn the warm instance off again (for example during a quiet stretch when nobody is using the app), set min-instances back to zero:

```bash
gcloud run services update dash-backend \
  --region=us-central1 \
  --min-instances=0
```

You can confirm the current value with:

```bash
gcloud run services describe dash-backend \
  --region=us-central1 \
  --format="value(spec.template.metadata.annotations.'autoscaling.knative.dev/minScale')"
```

### Verify the Deployment

1. Open **https://dash-utep26.web.app** and confirm the login page loads.
2. Hit **https://dash-utep26.web.app/api/health** and confirm it returns `{"status": "ok"}`.
3. Log in with a test account and verify that requests load, forms submit, and AI features respond.

### The firebase.json Rewrite Rules

Firebase Hosting and Cloud Run are connected through `firebase.json`:

```json
{
  "hosting": {
    "public": "frontend/dist",
    "rewrites": [
      {
        "source": "/api/**",
        "run": {
          "serviceId": "dash-backend",
          "region": "us-central1"
        }
      },
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  }
}
```

- The first rule forwards any `/api/**` request to the `dash-backend` Cloud Run service.
- The second rule sends everything else to `index.html` for client-side routing.
- The `serviceId` and `region` must match the Cloud Run service name and region exactly.

### Firestore Security Rules Warning

> Do **not** deploy Firestore security rules yet (`firebase deploy --only firestore`). The frontend still reads and writes to Firestore directly with permissive test-mode rules. Deploying restrictive rules without first moving all Firestore access through the backend API will break the app.

---

## 3. Environment Variables Reference

### Backend Variables

These are set in `backend/.env` for local development and in the Cloud Run service config for production. See `backend/.env.example` for a template.

| Variable | Required | Default | Where Set | Description |
|----------|----------|---------|-----------|-------------|
| `GEMINI_API_KEY` | Yes | -- | `.env` / Cloud Run | Google Gemini API key. Powers the DOT chatbot and document extraction. The backend crashes on startup if this is missing. |
| `GEMINI_EXTRACTION_API_KEY` | No | Falls back to `GEMINI_API_KEY` | `.env` / Cloud Run | Separate Gemini key for document extraction. Useful if you want to track extraction usage separately or use a different quota. |
| `OPENROUTER_API_KEY` | No | -- | `.env` / Cloud Run | OpenRouter API key for the AI chat fallback. When Gemini is down, the backend tries Mistral through OpenRouter. If not set, the fallback is silently disabled. |
| `OPEN_SUMMARY_API_KEY` | No | -- | `.env` / Cloud Run | OpenRouter API key for generating request summaries (uses Gemini 2.0 Flash via OpenRouter). If not set, request summaries are disabled and a warning is logged. |
| `CORS_ORIGINS` | No | `""` (empty) | `.env` / Cloud Run | Comma-separated list of allowed CORS origins for production. Localhost origins (`http://localhost:5173`, `http://localhost:5174`) are always included by default. Example: `https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com` |
| `PORT` | No | `8080` | Cloud Run (auto-set) | The port uvicorn binds to inside the container. Cloud Run sets this automatically. Locally, you pass `--port 8000` to uvicorn directly, so this variable is not used in local dev. |

### Frontend Variables

| Variable | Required | Default | Where Set | Description |
|----------|----------|---------|-----------|-------------|
| `VITE_API_BASE_URL` | No | `""` (empty) | `frontend/.env` (if needed) | Base URL for backend API calls. Usually leave this empty -- Vite's dev proxy (local) and Firebase Hosting rewrites (production) handle routing to the backend automatically. Only set this if you need to point the frontend at a different backend. |

### Firebase Credentials

These are not environment variables, but they are required:

| File | Local Dev | Production |
|------|-----------|------------|
| `backend/serviceAccountKey.json` | Required. Download from SharePoint and place in `backend/`. | Not needed. Cloud Run uses Application Default Credentials automatically. |
| `backend/.env` | Required. Download from SharePoint or copy from `.env.example`. | Not needed. Env vars are set in the Cloud Run service config. |
| `frontend/src/config/firebaseConfig.js` | Checked into Git. Contains the Firebase project config (API key, auth domain, project ID, etc.). | Same file, no changes needed. |

---

## 4. Troubleshooting

### CORS Errors

**Symptom:** Browser console shows `Access to fetch at ... has been blocked by CORS policy`.

**Cause:** The backend does not recognize the origin making the request.

**Fix (local dev):** Make sure your frontend is running on `http://localhost:5173` or `http://localhost:5174`. Both are whitelisted by default in `backend/app/main.py`. If Vite started on a different port, either restart it or add that port to the `default_origins` list in `main.py`.

**Fix (production):** Make sure the `CORS_ORIGINS` environment variable on Cloud Run includes your Firebase Hosting URLs:
```
CORS_ORIGINS=https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com
```

### Backend Won't Start Locally

**Symptom:** `uvicorn` crashes immediately.

**Check these in order:**
1. Is the virtual environment activated? (`source venv/bin/activate`)
2. Are dependencies installed? (`pip install -r requirements.txt`)
3. Does `backend/.env` exist with a valid `GEMINI_API_KEY`? The backend raises a `RuntimeError` on startup if this key is missing.
4. Does `backend/serviceAccountKey.json` exist? Without it, Firebase Admin SDK cannot initialize.

### Frontend Builds but API Calls Fail Locally

**Symptom:** The login page loads but nothing else works. Network tab shows 500 errors or connection refused on `/api/...` routes.

**Cause:** The backend is not running, or it is running on a different port.

**Fix:** Make sure the backend is running on port 8000. Vite's proxy in `vite.config.js` forwards `/api` requests to `http://localhost:8000`. If you started the backend on a different port, update the proxy config to match.

### Port 8000 Already in Use

**Symptom:** `uvicorn` says `[Errno 48] error while attempting to bind on address ('0.0.0.0', 8000): address already in use`.

**Fix:** Something else is using port 8000. Find it and stop it:
```bash
# macOS / Linux
lsof -i :8000
kill <PID>

# Windows
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

Or just start the backend on a different port (`--port 8001`) and update `vite.config.js` to match.

### Firebase Deploy Fails

**Symptom:** `firebase deploy --only hosting` fails with authentication or permission errors.

**Fix:**
1. Make sure you are logged in: `firebase login`
2. Make sure you are in the project root directory (where `firebase.json` is).
3. Make sure the frontend was built first: Run `cd frontend && npm run build`. Firebase Hosting serves `frontend/dist/`, so that directory needs to exist.

### Cloud Run Deploy Fails

**Symptom:** `gcloud run deploy` fails during the build step.

**Common causes:**
- **Not authenticated:** Run `gcloud auth login` and `gcloud config set project dash-utep26`.
- **Dockerfile issue:** Make sure `backend/Dockerfile` and `backend/requirements.txt` are present and the Dockerfile builds successfully.
- **Missing permissions:** Your Google Cloud account needs Cloud Build and Cloud Run permissions on the `dash-utep26` project.

### AI Features Not Working

**Symptom:** The DOT chatbot returns errors or does not respond.

**Check:**
1. Is `GEMINI_API_KEY` set correctly in `.env` (local) or Cloud Run env vars (production)?
2. Has the Gemini API quota been exceeded? Check the Google Cloud Console under APIs & Services.
3. For the fallback chain: is `OPENROUTER_API_KEY` set if you want Mistral fallback?
4. For request summaries: is `OPEN_SUMMARY_API_KEY` set? If not, summaries are silently disabled.

### Build Succeeds but Pages Show a Blank Screen in Production

**Symptom:** The app loads at `https://dash-utep26.web.app` but shows a white page or React error.

**Common causes:**
- **Stale build:** Rebuild the frontend (`npm run build`) and redeploy.
- **Missing SPA rewrite:** The catch-all `"source": "**"` rewrite in `firebase.json` must point to `/index.html`. Without it, navigating directly to `/dashboard` returns a 404.
- **Console errors:** Open the browser dev tools (F12 > Console) and check for JavaScript errors. Usually it is a missing environment variable causing an API call to fail on page load.
