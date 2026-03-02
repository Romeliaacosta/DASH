from fastapi import APIRouter, HTTPException, Header
from firebase_admin import auth as firebase_auth
from typing import Optional

from app.models.requests import (
    BaseRequest, 
    create_request,
    #get_request,
    #get_all_requests,
    #update_request_status, TODO: add from chelsea's code
    STATUS_SUBMITTED,
    STATUS_APPROVED,
    STATUS_REJECTED,
    STATUS_MORE_INFO,
    STATUS_PENDING_REVIEW,
    STATUS_COMPLETED,
)

router = APIRouter(prefix="/api/requests", tags=["Requests"])


def get_current_user(authorization:Optional[str] = None):
    """
    Expects an Authorization header from the React frontend:
    Returns the decoded Firebase tocken
    """
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header missing.")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header format.")
    token = authorization.split("Bearer ")[1]
    try: 
        decoded_token = firebase_auth.verify_id_token(token)
        return decoded_token
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")



#routes

@router.post("/{request_type}", status_code=201)
def submit_request(request_type: str, data: BaseRequest, authorization: Optional[str] = Header(default=None)):
    """Submit a new request given type."""

    user = get_current_user(authorization)
    doc_id = create_request(data, request_type = request_type, submitted_by_uid=user["uid"])
    return {"id": doc_id, "message": "Request submitted successfully."}


#@router.get("/")
#list all requets of given type. admin see all, regular users see only theirs


#get a single request by ID


#update request status (admin only)
