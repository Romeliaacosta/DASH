from fastapi import APIRouter, HTTPException
from app.schemas.user import UserCreate, UserResponse, UserUpdate
from app.firebase import get_firestore_client
from firebase_admin import auth, firestore

# --- SetUP ---

router = APIRouter(prefix="/users", tags=["Users"])
db = get_firestore_client()

# --- PATCH Endpoint (Updates user's profile) ---

@router.patch("/{uid}")
async def update_user(uid: str, update_data: UserUpdate):
    try:    
        # Existence Check
        user_ref = db.collection("users").document(uid)

        if not user_ref.get().exists:
            raise HTTPException(status_code=404, detail="User not found")
        
        # ADD Comment
        data_to_update = update_data.dict(exclude_unset=True)

        if data_to_update:
            user_ref.update(data_to_update)
            return {"message": f"User {uid} updated successfully", "updated_fields": data_to_update}
        else:
            return {"message": "No changes were provided"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Updat failed: {str(e)}")
    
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
    
# --- POST Endpoint ---

@router.post("/")
async def create_user(user: UserCreate):
    try:
        # Firebase Authentication. Create login record
        full_name = f"{user.firstName} {user.lastName}"

        auth_user = auth.create_user(
            email = user.email,
            password = user.password,
            display_name = full_name
        )

        # Data Mapping. Map new individual fields to Firestore
        user_data = {
            "id": auth_user.uid,
            "prefix": user.prefix,
            "firstName": user.firstName,
            "lastName": user.lastName,
            "email": user.email,
            "role": user.role,
            "isActive": True
        }
        
        # Firestore Storage
        db.collection("users").document(auth_user.uid).set(user_data)

        return user_data
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error creating user: {str(e)}")
    
# --- DELETE Endpoint ---

@router.delete("/{uid}")
async def delete_user(uid: str):
    # Performs a "Soft Delete"

    try:
        # Disable Authenitcation
        auth.update_user(uid, disabled = True)

        # Update Firestore Status
        user_ref = db.collection("users").document(uid)

        if not user_ref.get().exists:
            raise HTTPException(status_code = 404, detail="User not found")
        
        user_ref.update({"isActive": False})

        return {"message": f"User {uid} has been successfully disabled."}
    except Exception as e:
        raise HTTPException(status_code= 400, detail=f"Delete failed: {str(e)}")
