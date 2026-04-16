from fastapi import APIRouter, HTTPException, Header, Body
from firebase_admin import auth as firebase_auth
from typing import Optional

from app.models.requests import (
    BaseRequest,
    create_request,
    #get_request,
    #get_all_requests,
    update_request_status,
    VALID_STATUSES,
)
from app.activity import log_activity, get_actor_uid
from app.firebase import get_firestore_client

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

    log_activity(
        "request_created",
        target_uid=doc_id,
        target_name=doc_id,
        details=f"type: {request_type}",
        actor_uid=user["uid"],
    )

    return {"id": doc_id, "message": "Request submitted successfully."}


#update request status (admin only)
@router.patch("/{request_id}/{new_status}")
def update_status(request_id: str, new_status: str, body: dict = Body(default={}), authorization: Optional[str] = Header(default=None)):
    """Update the status of a request."""
    user = get_current_user(authorization)

    #TODO: uncomment this when we have a proper admin system and roles
    #if not user.get("admin", False): 
    #    raise HTTPException(status_code=403, detail="Forbidden.")
    
    if new_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status: {new_status}")
    
    # fetch old status and request type before updating
    db = get_firestore_client()
    req_doc = db.collection("requests").document(request_id).get()
    req_data = req_doc.to_dict() or {} if req_doc.exists else {}
    old_status = req_data.get("status", "unknown")
    req_type = req_data.get("request_type", "")

    message = body.get("message")
    update_request_status(request_id, new_status, message)

    # use specific action names for approve/reject, generic for other transitions
    if new_status == "approved":
        action = "request_approved"
    elif new_status == "rejected":
        action = "request_rejected"
    else:
        action = "request_status_changed"

    log_activity(
        action,
        target_uid=request_id,
        target_name=request_id,
        details=f"type: {req_type}, status: {old_status} → {new_status}" if req_type else f"status: {old_status} → {new_status}",
        actor_uid=user["uid"],
    )

    return {"id": request_id, "status": new_status}