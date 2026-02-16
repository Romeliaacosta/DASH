# backend/main.py
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
import firebase_admin
from firebase_admin import credentials, firestore
from app.routers import travel_authorization

load_dotenv()  # This tells Python to go find that .env file you just made
cred = credentials.Certificate("serviceAccountKey.json")
##firebase_admin.initialize_app(cred)

db = firestore.client()
app = FastAPI()

origins = [
    "http://localhost:5174", # Adjust port if using Vite/create-react-app
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/test-firebase")
def test_firebase():
    try:
        docs = db.collection('requests').stream()
        request_list = [doc.to_dict() for doc in docs]
        return {"status": "success", "data": request_list}
    except Exception as e: 
        return {"status": "error", "message": str(e)}