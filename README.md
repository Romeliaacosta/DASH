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
│   │   ├── main.py           # FastAPI entry point
│   │   ├── firebase.py       # Firestore client init
│   │   ├── routers/          # API route modules
│   │   ├── models/           # Data models
│   │   └── schemas/          # Pydantic schemas
│   ├── requirements.txt
│   └── .env                  # Environment variables (not tracked)
├── frontend/
│   ├── src/
│   │   ├── pages/            # Page-level components (one per route)
│   │   ├── components/       # Reusable UI components
│   │   ├── config/           # App configuration (Firebase, form configs)
│   │   ├── contexts/         # React contexts (Auth)
│   │   ├── hooks/            # Custom hooks (session timeout)
│   │   ├── assets/           # Static assets (logo)
│   │   ├── App.jsx           # Root component (routing + layout)
│   │   └── main.jsx          # Entry point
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
2. Start Fronend
3. Use credentials to log in. Can browse by using demo access (testing only)

### Prerequisites

- Python 3.10+
- Node.js 18+
- npm

### Backend Setup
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
