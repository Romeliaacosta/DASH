from fastapi import APIRouter, HTTPException, Depends
from app.firebase import get_firestore_client
from app.schemas.account import AccountCreate, AccountUpdate
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from firebase_admin import auth
from app.activity import log_activity

router = APIRouter(prefix="/accounts", tags=["Accounts"])
db = get_firestore_client()
bearer_scheme = HTTPBearer()

ADMIN_ROLES = {"admin", "superuser"}


async def verify_token(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    try:
        decoded_token = auth.verify_id_token(credentials.credentials)
        return decoded_token
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


def _get_user_role(uid: str) -> str:
    """Look up a user's role from the Firestore users collection."""
    user_doc = db.collection("users").document(uid).get()
    if not user_doc.exists:
        return "unknown"
    return user_doc.to_dict().get("role", "unknown")


def _require_admin(uid: str):
    """Raise 403 if the user is not admin or superuser."""
    role = _get_user_role(uid)
    if role not in ADMIN_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Only admin or superuser can perform this action"
        )
    return role


# --- GET Endpoint (Fetch all accounts) ---

@router.get("/", response_model=list[dict])
async def get_accounts(user=Depends(verify_token)):
    try:
        uid = user.get("uid")
        role = _get_user_role(uid)

        # Faculty can only see their own accounts
        if role == "faculty":
            accounts_ref = db.collection("accounts").where("ownerID", "==", uid).stream()
        else:
            accounts_ref = db.collection("accounts").stream()

        return [{**doc.to_dict(), "id": doc.id} for doc in accounts_ref]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

# --- POST Endpoint (Create account) ---

@router.post("/")
async def create_account(account: AccountCreate, user=Depends(verify_token)):
    uid = user.get("uid")
    _require_admin(uid)

    try:
        account_data = account.dict()
        new_doc = db.collection("accounts").document()
        new_doc.set(account_data)

        sub_names = [sa["name"] for sa in account_data.get("subAccounts", [])]
        details = f"account created with {len(sub_names)} sub-accounts"
        if sub_names:
            details += f": {', '.join(sub_names)}"

        log_activity(
            "account_created",
            target_uid=new_doc.id,
            target_name=account_data.get("accountName", new_doc.id),
            details=details,
            actor_uid=uid,
        )

        return {"id": new_doc.id, **account_data}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Error creating account: {str(e)}")

# --- PATCH Endpoint (Update account) ---

@router.patch("/{account_id}")
async def update_account(account_id: str, update_data: AccountUpdate, user=Depends(verify_token)):
    uid = user.get("uid")
    _require_admin(uid)

    try:
        account_ref = db.collection("accounts").document(account_id)

        old_snap = account_ref.get()
        if not old_snap.exists:
            raise HTTPException(status_code=404, detail="Account not found")

        old_data = old_snap.to_dict() or {}
        data_to_update = update_data.dict(exclude_unset=True)

        # Reject negative balances
        if "currentBalance" in data_to_update and data_to_update["currentBalance"] < 0:
            raise HTTPException(status_code=400, detail="Balance cannot be bellow zero")

        # validate sub-account totals when both are being updated
        if "subAccounts" in data_to_update and "initialAmount" in data_to_update:
            total = round(sum(sa["amount"] for sa in data_to_update["subAccounts"]), 2)
            expected = round(data_to_update["initialAmount"], 2)
            if total != expected:
                raise HTTPException(
                    status_code=400,
                    detail=f"Sub-account amounts (${total:,.2f}) must equal "
                           f"the initial amount (${expected:,.2f})"
                )
        elif "subAccounts" in data_to_update:
            # validate against existing initialAmount
            initial = old_data.get("initialAmount", 0)
            total = round(sum(sa["amount"] for sa in data_to_update["subAccounts"]), 2)
            if total != round(initial, 2):
                raise HTTPException(
                    status_code=400,
                    detail=f"Sub-account amounts (${total:,.2f}) must equal "
                           f"the initial amount (${initial:,.2f})"
                )

        if data_to_update:
            account_ref.update(data_to_update)

            # log only fields that actually changed, with old → new values
            changes = []
            for k, v in data_to_update.items():
                old_val = old_data.get(k)
                if k == "subAccounts":
                    changes.append("sub-accounts updated")
                elif old_val != v:
                    changes.append(f"{k}: {old_val} → {v}")
            log_activity(
                "account_updated",
                target_uid=account_id,
                target_name=old_data.get("accountName", account_id),
                details=", ".join(changes) if changes else "no field changes",
                actor_uid=uid,
            )

            return {"message": f"Account {account_id} updated successfully", "updated_fields": data_to_update}
        else:
            return {"message": "No changes were provided"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Update failed: {str(e)}")

# --- DELETE Endpoint (Delete account) ---

@router.delete("/{account_id}")
async def delete_account(account_id: str, user=Depends(verify_token)):
    uid = user.get("uid")
    _require_admin(uid)

    try:
        account_ref = db.collection("accounts").document(account_id)

        snap = account_ref.get()
        if not snap.exists:
            raise HTTPException(status_code=404, detail="Account not found")

        account_name = (snap.to_dict() or {}).get("accountName", account_id)
        account_ref.delete()

        log_activity(
            "account_deleted",
            target_uid=account_id,
            target_name=account_name,
            details="account deleted",
            actor_uid=uid,
        )

        return {"message": f"Account {account_id} deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Delete failed: {str(e)}")

# --- Transaction Endpoints ---

@router.get("/transactions/all", response_model=list[dict])
async def get_all_transactions(user=Depends(verify_token)):
    """Fetch all transactions across all accounts, ordered by timestamp desc."""
    try:
        tx_ref = db.collection("transactions").order_by("timestamp", direction="DESCENDING").stream()
        return [{**doc.to_dict(), "id": doc.id} for doc in tx_ref]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{account_id}/transactions", response_model=list[dict])
async def get_account_transactions(account_id: str, user=Depends(verify_token)):
    """Fetch all transactions for a specific account, ordered by timestamp desc."""
    try:
        tx_ref = (
            db.collection("transactions")
            .where("account_id", "==", account_id)
            .order_by("timestamp", direction="DESCENDING")
            .stream()
        )
        return [{**doc.to_dict(), "id": doc.id} for doc in tx_ref]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
