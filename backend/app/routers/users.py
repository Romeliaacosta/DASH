from fastapi import APIRouter, HTTPException
from app.schemas.user import UserCreate, UserRoleUpdate
from app.firebase import get_firestore_client
from typing import List, Optional

router = APIRouter(prefix="/users", tags=["Users"])
db = get_firestore_client()

# --- PATCH Endpoint (Role Update) ---

@router.patch("/{user_id}")
async def update_user_role(user_id: str, update_data: UserRoleUpdate):
    try:
        user_ref = db.collection("users").document(user_id)
        user_ref.update({"role": update_data.role})

        return {"message": f"successfully updated role for {user_id}"}
    except Exception as e:
        raise HTTPException(status_code = 500, detail = str(e))
    
# --- GET Endpoint (Fetch all users from table) ---

@router.get("/", response_model=list[dict])
async def get_users():
    try:
        users_ref = db.collection("users").stream()
        # Packaging data
        users = [{**doc.to_dict(), "id": doc.id} for doc in users_ref]
        return users
    except Exception as e:
        raise HTTPException(status_code = 500, detail = str(e))
    
# -- POST Endpoint ---

@router.post("/")
async def create_user(user: UserCreate):
    try:
        # Use singular 'user_ref' because it's one person
        user_ref = db.collection("users").document(user.id) 

        if user_ref.get().exists:
            raise HTTPException(status_code=400, detail="User already exists!") 

        user_ref.set(user.model_dump())
        return {"message": f"Successfully created user: {user.id}"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))