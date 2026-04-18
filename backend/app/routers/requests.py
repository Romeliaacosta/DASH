from fastapi import APIRouter, HTTPException, Header, Body
from firebase_admin import auth as firebase_auth
from typing import Optional

from datetime import datetime, timezone

from app.models.requests import (
    BaseRequest,
    RequestEditPayload,
    CommentPayload,
    create_request,
    #get_request,
    #get_all_requests,
    update_request_status,
    validate_status_transition,
    VALID_STATUSES,
    TERMINAL_STATUSES,
)
from app.activity import log_activity, get_actor_uid
from app.firebase import get_firestore_client

# Fields that should never appear in the edit diff or be overwritten by the client
_IGNORED_DIFF_FIELDS = {
    "updated_at", "id", "field_comments", "originCollection", "key",
    # system-managed / readonly fields the frontend sends but shouldn't diff
    "submitted_at", "dueDate", "request_id", "request_type", "requester",
    "status", "status_message", "supporting_documents", "supporting_documents_preloaded",
}


def _normalize(val):
    """Convert Firestore timestamps and datetimes to ISO strings for comparison."""
    if hasattr(val, "isoformat"):
        return val.isoformat()
    return val


# Fields whose UIDs should be resolved to display names in the diff
_UID_FIELDS = {"assignee"}


def _resolve_uid(uid: str, db) -> str:
    """Look up a user's display name from the users collection."""
    if not uid:
        return "None"
    user_doc = db.collection("users").document(uid).get()
    if user_doc.exists:
        data = user_doc.to_dict()
        full_name = f"{data.get('firstName', '')} {data.get('lastName', '')}".strip()
        return full_name or uid
    return uid


def compute_change_details(old_data: dict, new_data: dict, db=None) -> str:
    """Compare old and new request data, return a human-readable change summary."""
    changes = []
    for key, new_val in new_data.items():
        if key in _IGNORED_DIFF_FIELDS:
            continue
        old_val = old_data.get(key)
        # normalize timestamps so Firestore DatetimeWithNanoseconds == ISO string
        if _normalize(old_val) == _normalize(new_val):
            continue
        label = key.replace("_", " ").title()
        # resolve UIDs to display names for user-reference fields
        if key in _UID_FIELDS and db:
            old_display = _resolve_uid(old_val, db)
            new_display = _resolve_uid(new_val, db)
            changes.append(f'Change to {label}: "{old_display}" → "{new_display}"')
        else:
            changes.append(f'Change to {label}: "{old_val or ""}" → "{new_val}"')
    return "\n".join(changes)

router = APIRouter(prefix="/api/requests", tags=["Requests"])


def get_current_user(authorization: Optional[str] = Header(default=None)):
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


def _get_user_role(uid: str) -> str:
    """Look up a user's role from the users collection."""
    db = get_firestore_client()
    user_doc = db.collection("users").document(uid).get()
    if user_doc.exists:
        return (user_doc.to_dict() or {}).get("role", "")
    return ""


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


@router.patch("/{request_id}")
def edit_request(request_id: str, data: RequestEditPayload, authorization: Optional[str] = Header(default=None)):
    """Edit fields on an existing request. Logs a request_updated activity entry."""
    user = get_current_user(authorization)

    db = get_firestore_client()
    req_ref = db.collection("requests").document(request_id)
    req_doc = req_ref.get()
    if not req_doc.exists:
        raise HTTPException(status_code=404, detail="Request not found.")

    old_data = req_doc.to_dict()

    # authorization: who can edit this request?
    caller_uid = user["uid"]
    caller_role = _get_user_role(caller_uid)

    if caller_role in ("superuser", "admin"):
        pass  # full edit access
    elif caller_role == "front_desk":
        if old_data.get("assignee") != caller_uid:
            raise HTTPException(status_code=403, detail="You can only edit requests assigned to you.")
    else:
        # faculty / requester — must own the request and it must be editable
        if old_data.get("requester") != caller_uid:
            raise HTTPException(status_code=403, detail="You can only edit your own requests.")
        if old_data.get("status") in TERMINAL_STATUSES:
            raise HTTPException(status_code=403, detail="This request can no longer be edited.")

    incoming = data.model_dump(exclude_unset=True)

    # strip fields that the client should not overwrite
    for skip in _IGNORED_DIFF_FIELDS:
        incoming.pop(skip, None)

    details = compute_change_details(old_data, incoming, db=db)
    if not details:
        return {"id": request_id, "message": "No changes detected."}

    incoming["updated_at"] = datetime.now(timezone.utc)
    req_ref.update(incoming)

    log_activity(
        "request_updated",
        target_uid=request_id,
        target_name=f"Request #{request_id[-6:]}",
        details=details,
        actor_uid=user["uid"],
    )

    return {"id": request_id, "message": "Request updated successfully."}


@router.post("/{request_id}/comments", status_code=201)
def add_comment(request_id: str, body: CommentPayload, authorization: Optional[str] = Header(default=None)):
    """Add a comment to a specific field on a request. Updates status based on commenter role."""
    user = get_current_user(authorization)

    db = get_firestore_client()
    req_ref = db.collection("requests").document(request_id)
    req_doc = req_ref.get()
    if not req_doc.exists:
        raise HTTPException(status_code=404, detail="Request not found.")

    req_data = req_doc.to_dict()

    # build the message object matching the frontend's existing structure
    new_message = {
        "uid": user["uid"],
        "userName": body.user_name,
        "role": body.user_role,
        "text": body.text,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    # append to the field's comment thread
    field_comments = req_data.get("field_comments") or {}
    thread = field_comments.get(body.field_key, [])
    thread.append(new_message)
    field_comments[body.field_key] = thread

    # determine new status based on who is commenting
    current_status = req_data.get("status", "")
    if body.user_role in ("admin", "superuser"):
        desired_status = "pending_info"
    elif user["uid"] == req_data.get("requester"):
        desired_status = "updated_by_requester"
    else:
        desired_status = current_status

    # validate the implicit status transition; skip status change if invalid
    if desired_status != current_status:
        caller_role = _get_user_role(user["uid"])
        valid, _, _ = validate_status_transition(current_status, desired_status, caller_role)
        new_status = desired_status if valid else current_status
    else:
        new_status = current_status

    req_ref.update({
        "field_comments": field_comments,
        "status": new_status,
        "updated_at": datetime.now(timezone.utc),
    })

    field_label = body.field_key.replace("_", " ").title()
    log_activity(
        "request_comment_added",
        target_uid=request_id,
        target_name=f"Request #{request_id[-6:]}",
        details=f'Comment on {field_label}: "{body.text}"',
        actor_uid=user["uid"],
    )

    return {"id": request_id, "status": new_status, "message": "Comment added."}


@router.patch("/{request_id}/{new_status}")
def update_status(request_id: str, new_status: str, body: dict = Body(default={}), authorization: Optional[str] = Header(default=None)):
    """Update the status of a request. Validates transition and role permissions."""
    user = get_current_user(authorization)

    if new_status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status: {new_status}")

    db = get_firestore_client()
    req_doc = db.collection("requests").document(request_id).get()
    if not req_doc.exists:
        raise HTTPException(status_code=404, detail="Request not found.")

    req_data = req_doc.to_dict() or {}
    old_status = req_data.get("status", "unknown")
    req_type = req_data.get("request_type", "")

    # validate transition + role permissions
    caller_role = _get_user_role(user["uid"])
    valid, error_msg, status_code = validate_status_transition(
        old_status, new_status, caller_role,
        caller_uid=user["uid"],
        assignee_uid=req_data.get("assignee"),
    )
    if not valid:
        raise HTTPException(status_code=status_code, detail=error_msg)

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