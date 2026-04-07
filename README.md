# DASH - Department Administrative Services Hub

## Project Overview

DASH is a web application for managing departmental administrative requests at UTEP CS Department. It provides a centralized system for handling financial operations (reconciliation, purchase orders, reimbursements, vouchers, stipends, transfers, SNOAs) and administrative tasks (appointments, offer letters, travel authorization).

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React (Vite) + Ant Design |
| **Backend** | Python + FastAPI |
| **Database** | Firebase Firestore |
| **File Storage** | Firebase Storage |
| **Authentication** | Firebase Auth |
| **Document Generation** | python-docx, ReportLab |

## Project Structure
```
project-root/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py               # FastAPI entry point
│   │   ├── firebase.py           # Firestore client init
│   │   ├── routers/              # API route modules
│   │   │   ├── requests.py       # Request CRUD + status updates
│   │   │   ├── users.py          # User endpoints
│   │   │   └── travel_authorization.py
│   │   ├── models/               # Data models + business logic
│   │   └── schemas/              # Pydantic schemas
│   ├── requirements.txt
│   └── .env                      # Environment variables (not tracked)
├── frontend/
│   ├── src/
│   │   ├── pages/                # Page-level components (one per route)
│   │   │   ├── Dashboard.jsx     # Widget-driven, renders per-role widgets
│   │   │   ├── Requests.jsx      # Requests table with search and filters
│   │   │   ├── RequestDetailsPage.jsx
│   │   │   ├── NewRequest.jsx    # Dynamic form builder
│   │   │   ├── Users.jsx         # User management (admin only)
│   │   │   └── Login.jsx         # Firebase email/password auth
│   │   ├── components/           # Reusable UI components
│   │   │   ├── widgets/          # Self-contained dashboard widgets
│   │   │   │   ├── StatsWidget.jsx
│   │   │   │   ├── RecentRequestsWidget.jsx
│   │   │   │   ├── MyTasksWidget.jsx
│   │   │   │   ├── AccountBalanceWidget.jsx
│   │   │   │   └── OnboardingChecklistWidget.jsx
│   │   │   ├── AppHeader.jsx
│   │   │   ├── MenuList.jsx
│   │   │   └── Logo.jsx
│   │   ├── config/               # App configuration
│   │   │   ├── firebaseConfig.js
│   │   │   ├── formConfigs.js    # Form field definitions per request type
│   │   │   └── roleConfig.js     # Single source of truth for role-based access
│   │   ├── contexts/             # React contexts (Auth)
│   │   ├── hooks/                # Custom hooks (session timeout)
│   │   ├── assets/               # Static assets (logo)
│   │   ├── App.jsx               # Root component (routing + layout)
│   │   └── main.jsx              # Entry point
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

## Getting Started

**Testing credentials**

Administrators:
* administrator@dash.com
* mmoran7@utep.edu (Margot)
 
Faculty:
* dmmejia2@utep.edu (Dr. Mejia)
* abaquier1@miners.utep.edu
 
Front Desk:
* cjmoreno3@miners.utep.edu
* marcoaf@miners.utep.edu
 
New Hire:
* misalazar@miners.utep.edu
* racosta23@miners.utep.edu

**Password for all test accounts**  
PW: 123LetMeIn!

**Steps:**
1. Start Backend
2. Start Frontend
3. Use test credentials above to log in

### Prerequisites

- Python 3.10+
- Node.js 18+
- npm

### Backend Setup

**1. Environment files (required before running):**

Download these two files from the team's shared SharePoint Site Environment Files folder and place them in the `backend/` directory:
- `.env` — contains the Gemini API key
- `serviceAccountKey.json` — Firebase service account credentials

If you already have a `.env` file, just make sure it includes the `GEMINI_API_KEY` variable (see `backend/.env.example` for reference).

**2. Install and run:**
```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: .\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| API Docs | http://localhost:8000/docs |

## Deployment

### Architecture
- **Frontend**: Firebase Hosting (serves the Vite/React SPA)
- **Backend**: Google Cloud Run (FastAPI container)
- **Routing**: Firebase Hosting rewrites `/api/**` requests to Cloud Run

### Required Environment Variables (Cloud Run)
| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Google Gemini API key for AI chat |
| `CORS_ORIGINS` | Comma-separated allowed origins, e.g. `https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com` |

### Build the Frontend
```bash
cd frontend
npm install
npm run build
```
This produces `frontend/dist/` which Firebase Hosting serves.

### Deploy Frontend (Firebase Hosting)
```bash
# Preview channel (temporary staging URL)
firebase hosting:channel:deploy staging

# Production
firebase deploy --only hosting
```

### Deploy Backend (Cloud Run)
```bash
cd backend
gcloud run deploy dash-backend \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GEMINI_API_KEY=<your-key>" \
  --set-env-vars "CORS_ORIGINS=https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com"
```
The `--source .` flag builds the Dockerfile remotely via Cloud Build (no local Docker required).

### Health Check
The backend exposes `GET /api/health` returning `{"status": "ok"}` for verifying the backend is running.

> **Warning:** Do not deploy Firestore security rules yet (`firebase deploy --only firestore`). The frontend still reads/writes Firestore directly with permissive test-mode rules. Deploying restrictive rules without updating the frontend will break the app.

## Team

- Romelia Acosta
- Alondra Baquier
- Marco A. Fernandez
- Chelsea J. Moreno
- Melina I. Salazar

## Course

**CS5389 - Software Engineering Practicum**
University of Texas at El Paso
Spring 2026
