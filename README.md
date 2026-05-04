# DASH - Departmental Admin System Hub

## Project Overview

DASH is a web application for managing departmental administrative requests at the UTEP CS Department. It handles financial operations (reconciliation, purchase orders, reimbursements, vouchers, stipends, transfers, SNOAs) and administrative tasks (appointments, travel authorizations, new hire onboarding, inventory management).

## Tech Stack

| Layer | Technology |
|-------|------------|
| **Frontend** | React (Vite) + Ant Design |
| **Backend** | Python + FastAPI |
| **Database** | Firebase Firestore |
| **File Storage** | Firebase Storage |
| **Authentication** | Firebase Auth |
| **AI** | Google Gemini (primary), OpenRouter + Mistral (fallback) |
| **Hosting** | Firebase Hosting (frontend), Google Cloud Run (backend) |
| **Document Generation** | python-docx, ReportLab |

## Project Structure
```
project-root/
├── backend/
│   ├── app/
│   │   ├── main.py               # FastAPI entry point + CORS + router registration
│   │   ├── firebase.py           # Firebase Admin SDK + Firestore client init
│   │   ├── ai_providers.py       # Gemini + OpenRouter fallback chain
│   │   ├── activity.py           # Activity logging utility
│   │   ├── routers/
│   │   │   ├── requests.py       # Request CRUD + status transitions
│   │   │   ├── users.py          # User CRUD + role sync
│   │   │   ├── accounts.py       # Financial account management
│   │   │   ├── inventory.py      # Asset and supply tracking
│   │   │   ├── ai_chat.py        # DOT chatbot + document extraction
│   │   │   ├── form_configs_router.py  # Serves form field definitions
│   │   │   └── travel_authorization.py
│   │   ├── models/
│   │   │   ├── requests.py       # Status transitions + role permissions
│   │   │   ├── RequestTypeIDMap.py  # Request type → ID prefix mapping
│   │   │   ├── transactions.py   # Financial transaction tracking
│   │   │   └── travel_authorization.py
│   │   ├── schemas/              # Pydantic schemas (user, account, inventory)
│   │   ├── services/
│   │   │   └── request_summary.py  # AI-generated request summaries
│   │   └── config/
│   │       └── form_configs.py   # Form field definitions for all 9 request types
│   ├── tests/
│   │   └── test_status_transitions.py
│   ├── requirements.txt
│   └── .env                      # Environment variables (not tracked)
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx     # Role-aware widget dashboard
│   │   │   ├── Requests.jsx      # Requests table with filters and search
│   │   │   ├── RequestDetailsPage.jsx  # Request view + status actions + comments
│   │   │   ├── NewRequest.jsx    # Request type selector + dynamic form
│   │   │   ├── Users.jsx         # User management (admin only)
│   │   │   ├── Accounts.jsx      # Financial account CRUD
│   │   │   ├── Inventory.jsx     # Asset and supply management
│   │   │   ├── AIChat.jsx        # DOT chatbot interface
│   │   │   ├── AuditLog.jsx      # Activity log viewer
│   │   │   ├── Reconciliation.jsx  # Financial reconciliation
│   │   │   ├── NewHireProgress.jsx  # Onboarding checklist
│   │   │   └── Login.jsx         # Firebase email/password auth
│   │   ├── components/
│   │   │   ├── DynamicForm.jsx   # Config-driven form renderer
│   │   │   ├── AppHeader.jsx     # Top navigation bar
│   │   │   ├── MenuList.jsx      # Sidebar menu (role-driven)
│   │   │   ├── Logo.jsx          # Light/dark mode logo
│   │   │   ├── AskDotButton.jsx  # Floating AI chat trigger
│   │   │   ├── ChatFormPreview.jsx  # AI-extracted form preview
│   │   │   ├── RequestAuditLog.jsx  # Per-request history timeline
│   │   │   └── widgets/          # Self-contained dashboard widgets
│   │   │       ├── StatsWidget.jsx
│   │   │       ├── RecentRequestsWidget.jsx
│   │   │       ├── MyTasksWidget.jsx
│   │   │       ├── AccountBalanceWidget.jsx
│   │   │       ├── OnboardingChecklistWidget.jsx
│   │   │       ├── AuditLogWidget.jsx
│   │   │       └── SystemOverviewWidget.jsx
│   │   ├── config/
│   │   │   ├── firebaseConfig.js # Firebase project config
│   │   │   └── roleConfig.js     # Role → routes, menus, widgets mapping
│   │   ├── contexts/             # React contexts (Auth, Theme)
│   │   ├── hooks/                # useSessionTimeout, useFormConfigs
│   │   ├── utils/                # UploadDoc, statusHelpers
│   │   ├── assets/               # Static assets (logos)
│   │   ├── App.jsx               # Root routing + RoleRoute guard
│   │   └── main.jsx              # Entry point + ConfigProvider theme
│   ├── package.json
│   └── vite.config.js
├── DEPLOYMENT.md                 # Local setup, production deployment, and troubleshooting
├── ROLES.md                      # Role hierarchy and permissions
├── SCALING.md                    # How to expand DASH to other departments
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

If you already have a `.env` file, make sure it includes all required variables (see `backend/.env.example` for reference).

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

### Architecture Overview
- **Frontend**: Firebase Hosting (serves the Vite/React SPA)
- **Backend**: Google Cloud Run (FastAPI container)
- **Routing**: Firebase Hosting rewrites `/api/**` requests to Cloud Run

### Required Environment Variables (Cloud Run)
| Variable | Description |
|----------|-------------|
| `GEMINI_API_KEY` | Google Gemini API key for AI chat and document extraction |
| `GEMINI_EXTRACTION_API_KEY` | Separate Gemini key for document extraction (optional, falls back to `GEMINI_API_KEY`) |
| `OPENROUTER_API_KEY` | OpenRouter API key for AI chat fallback (Mistral) |
| `OPEN_SUMMARY_API_KEY` | OpenRouter API key for request summary generation (Gemini 2.0 Flash) |
| `CORS_ORIGINS` | Comma-separated allowed origins, e.g. `https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com` |

### Build The Frontend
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
  --set-env-vars "OPENROUTER_API_KEY=<your-key>" \
  --set-env-vars "OPEN_SUMMARY_API_KEY=<your-key>" \
  --set-env-vars "CORS_ORIGINS=https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com"
```
The `--source .` flag builds the Dockerfile remotely via Cloud Build (no local Docker required).

### Health Check
The backend exposes `GET /api/health` returning `{"status": "ok"}` for verifying the backend is running.

> **Warning:** Do not deploy Firestore security rules yet (`firebase deploy --only firestore`). The frontend still reads/writes Firestore directly with permissive test-mode rules. Deploying restrictive rules without updating the frontend will break the app.

## Documentation

| Document | Description |
|----------|-------------|
| [DEPLOYMENT.md](DEPLOYMENT.md) | Full local setup, production deployment, env vars, and troubleshooting |
| [ROLES.md](ROLES.md) | Role hierarchy and what each role can access |
| [SCALING.md](SCALING.md) | How to add request types, roles, and departments |
| [API Docs](http://localhost:8000/docs) | Auto-generated Swagger docs (run backend first) |

## Team

- Romelia Acosta
- Alondra Baquier
- Marco A. Fernandez
- Chelsea J. Moreno
- Melina I. Salazar

## About the Team

[About the Team](aboutus.md)

## Course

**CS5389 - Software Engineering Practicum**
University of Texas at El Paso
Spring 2026
