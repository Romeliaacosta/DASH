# Deployment Guide

This guide covers everything you need to run DASH locally and deploy it to production. It is written so that someone with no prior context on the project can get the system running from scratch.

For a quick-start overview, see the [README](README.md). This document goes deeper.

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
| Python | 3.10+ | Required for the FastAPI backend |
| Node.js | 18+ | Required for the React frontend |
| npm | Comes with Node.js | Package manager for frontend dependencies |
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

The backend needs two files that are not tracked in Git (for security reasons):

- **`.env`** -- contains API keys (Gemini, OpenRouter)
- **`serviceAccountKey.json`** -- Firebase service account credentials

Download both from the team's shared **SharePoint Site > Environment Files** folder and place them in the `backend/` directory.

If you already have a `.env` file, compare it against `backend/.env.example` to make sure you have all the required variables.

#### 2. Create a virtual environment and install dependencies

```bash
cd backend
python -m venv venv.nosync
source venv.nosync/bin/activate        # Windows: .\venv.nosync\Scripts\activate
pip install -r requirements.txt
```

> **Why `venv.nosync`?** The `.nosync` suffix prevents iCloud from syncing the virtual environment folder on macOS, which avoids slowdowns and file lock issues. If you are not on macOS or do not use iCloud Drive, `venv` works fine too.

#### 3. Start the backend server

```bash
uvicorn app.main:app --reload --port 8000
```

The `--reload` flag enables hot-reloading so changes to Python files take effect immediately without restarting the server.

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

This means the frontend never needs to know the backend URL directly -- it just makes requests to `/api/...` and Vite forwards them. In production, Firebase Hosting handles this same routing through its rewrite rules (see Section 2).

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
