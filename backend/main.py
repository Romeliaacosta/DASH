# backend/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import travel_authorization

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

#register routers TODO: add rest of request types here
app.include_router(travel_authorization.router)

@app.get("/api/home")
def read_root():
    return {"message": "Hello from FastAPI"}
