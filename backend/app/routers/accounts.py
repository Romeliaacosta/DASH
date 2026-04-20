from fastapi import APIRouter, HTTPException, Depends
from app.firebase import get_firestore_client
from app.schemas.account import AccountCreate, AccountUpdate
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from firebase_admin import auth
from app.activity import log_activity

router = APIRouter(prefix="/accounts", tags=["Accounts"])
db = get_firestore_client()
bearer_scheme = HTTPBearer()

async def verify_token(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    try:
        decoded_token = auth.verify_id_token(credentials.credentials)
        return decoded_token
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    
# --- GET Endpoint (Fetch all accounts) ---

@router.get("/", response_model=list[dict])
async def get_accounts(user=Depends(verify_token)):
    try:
        uid = user.get("uid")
        # Get role from Firestore users collection
        user_doc = db.collection("users").document(uid).get()
        role = user_doc.to_dict().get("role") if user_doc.exists else None

        # Faculty can only see their own accounts
        if role == "faculty":
            accounts_ref = db.collection("accounts").where("ownerID", "==", uid).stream()
        else:
            accounts_ref = db.collection("accounts").stream()

        return [{**doc.to_dict(), "id": doc.id} for doc in accounts_ref]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    
# --- POST Endpoint (Create account) ---

@router.post("/")
async def create_account(account: AccountCreate, user=Depends(verify_token)):
    try:
        account_data = account.dict()
        new_doc = db.collection("accounts").document()
        new_doc.set(account_data)

        log_activity(
            "account_created",
            target_uid=new_doc.id,
            target_name=account_data.get("accountName", new_doc.id),
            details=f"account created",
            actor_uid=user.get("uid"),
        )

        return {"id": new_doc.id, **account_data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error creating account: {str(e)}")

# --- PATCH Endpoint (Update account) ---

@router.patch("/{account_id}")
async def update_account(account_id: str, update_data: AccountUpdate, user=Depends(verify_token)):
    try:
        account_ref = db.collection("accounts").document(account_id)

        old_snap = account_ref.get()
        if not old_snap.exists:
            raise HTTPException(status_code=404, detail="Account not found")

        old_data = old_snap.to_dict() or {}
        data_to_update = update_data.dict(exclude_unset=True)

        if data_to_update:
            account_ref.update(data_to_update)

            # log only fields that actually changed, with old → new values
            changes = []
            for k, v in data_to_update.items():
                old_val = old_data.get(k)
                if old_val != v:
                    changes.append(f"{k}: {old_val} → {v}")
            log_activity(
                "account_updated",
                target_uid=account_id,
                target_name=old_data.get("accountName", account_id),
                details=", ".join(changes) if changes else "no field changes",
                actor_uid=user.get("uid"),
            )

            return {"message": f"Account {account_id} updated successfully", "updated_fields": data_to_update}
        else:
            return {"message": "No changes were provided"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Update failed: {str(e)}")

# --- DELETE Endpoint (Delete account) ---

@router.delete("/{account_id}")
async def delete_account(account_id: str, user=Depends(verify_token)):
    try:
        account_ref = db.collection("accounts").document(account_id)

        if not account_ref.get().exists:
            raise HTTPException(status_code=404, detail="Account not found")

        account_name = (account_ref.get().to_dict() or {}).get("accountName", account_id)
        account_ref.delete()

        log_activity(
            "account_deleted",
            target_uid=account_id,
            target_name=account_name,
            details="account deleted",
            actor_uid=user.get("uid"),
        )

        return {"message": f"Account {account_id} deleted successfully"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Delete failed: {str(e)}")
    