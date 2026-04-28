# backend/app/main.py
import os
from dotenv import load_dotenv

load_dotenv()  # load .env before any routers/configs import

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import requests as requests_router
from app.routers import ai_chat as ai_chat_router
from app.routers import users
from app.routers import accounts
from app.routers import form_configs_router
from app.routers.inventory import router as inventory_router
from app.firebase import get_firestore_client

app = FastAPI()

# Default localhost origins for local development
# In production (Cloud Run), set CORS_ORIGINS env var as a comma-separated list
# e.g. CORS_ORIGINS=https://dash-utep26.web.app,https://dash-utep26.firebaseapp.com
default_origins = [
    "http://localhost:5174",
    "http://localhost:5173",
]

extra_origins = os.getenv("CORS_ORIGINS", "")
origins = default_origins + [o.strip() for o in extra_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(users.router, prefix="/api")
app.include_router(requests_router.router)
app.include_router(ai_chat_router.router)
app.include_router(accounts.router, prefix="/api")
app.include_router(form_configs_router.router)
app.include_router(inventory_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/home")
def read_root():
    return {"message": "Hello from FastAPI"}


@app.get("/api/test-firebase")
def test_firebase():
    try:
        db = get_firestore_client()
        docs = db.collection("requests").stream()
        request_list = [doc.to_dict() for doc in docs]
        return {"status": "success", "data": request_list}
    except Exception as e:
        return {"status": "error", "message": str(e)}
