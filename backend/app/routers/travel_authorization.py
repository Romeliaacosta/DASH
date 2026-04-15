from fastapi import APIRouter, HTTPException, Header
from firebase_admin import auth as firebase_auth
from typing import Optional

from app.models.travel_authorization import (
    TravelAuthorizationRequest,
    create_travel_authorization_request,
    get_travel_authorization_request,
    get_all_travel_authorization_requests,
    update_travel_authorization_status,
    STATUS_APPROVED,
    STATUS_REJECTED,
)
from app.activity import log_activity

router = APIRouter(prefix="/api/travel-authorization-request", tags=["Travel Authorization"])



def get_current_user(authorization:Optional[str] = Header(default=None)):
    """
    Expects an Authorization header from the React frontend:
        Authorization: Bearer <firebase_id_token>
    Returns the decoded Firebase token (contains uid, email, custom claims, etc.)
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


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.post("/", status_code=201)
def submit_travel_request(
    data: TravelAuthorizationRequest,
    authorization: Optional[str] = Header(default=None),
):
    """Submit a new travel authorization request."""
    user = get_current_user(authorization)
    doc_id = create_travel_authorization_request(data, submitted_by_uid=user["uid"])

    log_activity(
        "travel_auth_created",
        target_uid=doc_id,
        target_name=data.destination,
        details=f"travel to {data.destination}",
        actor_uid=user["uid"],
    )

    return {"id": doc_id, "message": "Travel authorization request submitted successfully."}


@router.get("/")
def list_travel_requests(authorization: Optional[str] = Header(default=None)):
    """
    List travel authorization requests.
    Staff (admin=True custom claim) see all requests; regular users see only their own.
    """
    user = get_current_user(authorization)
    is_staff = user.get("admin", False)  # set this custom claim in Firebase for staff users

    if is_staff:
        requests = get_all_travel_authorization_requests()
    else:
        requests = get_all_travel_authorization_requests(submitted_by_uid=user["uid"])

    return requests


@router.get("/{doc_id}")
def get_travel_request(doc_id: str, authorization: Optional[str] = Header(default=None)):
    """Fetch a single travel authorization request by ID."""
    user = get_current_user(authorization)
    travel_request = get_travel_authorization_request(doc_id)

    if not travel_request:
        raise HTTPException(status_code=404, detail="Request not found.")

    is_staff = user.get("admin", False)
    if not is_staff and travel_request.get("submitted_by") != user["uid"]:
        raise HTTPException(status_code=403, detail="Forbidden.")

    return travel_request


@router.patch("/{doc_id}/{action}")
def update_travel_request_status(doc_id: str, action: str, authorization: Optional[str] = Header(default=None)):
    """Approve or reject a travel authorization request (staff only)."""
    user = get_current_user(authorization)

    if not user.get("admin", False):
        raise HTTPException(status_code=403, detail="Forbidden.")

    if action == "approve":
        new_status = STATUS_APPROVED
    elif action == "reject":
        new_status = STATUS_REJECTED
    else:
        raise HTTPException(status_code=400, detail="Invalid action. Use 'approve' or 'reject'.")

    travel_request = get_travel_authorization_request(doc_id)
    if not travel_request:
        raise HTTPException(status_code=404, detail="Request not found.")

    update_travel_authorization_status(doc_id, new_status)

    old_status = travel_request.get("status", "unknown")
    destination = travel_request.get("destination", doc_id)

    log_activity(
        "travel_auth_status_changed",
        target_uid=doc_id,
        target_name=destination,
        details=f"status: {old_status} → {new_status}",
        actor_uid=user["uid"],
    )

    return {"id": doc_id, "status": new_status}