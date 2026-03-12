from fastapi import APIRouter, HTTPException
from app.firebase import get_firestore_client
from app.schemas.account import AccountCreate

router = APIRouter(prefix="/accounts", tags=["Accounts"])
db = get_firestore_client()

@router.get("/", response_model=list[dict])
async def get_accounts():
    try:
        accounts_ref = db.collenctions("accounts").stream()
        return [{**doc.to_dict(), "id": doc.id} for doc in accounts_ref]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))