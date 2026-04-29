from fastapi import APIRouter, HTTPException, Header, Body
from firebase_admin import auth as firebase_auth
from typing import Optional
from app.services.request_validation import validate_request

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
from app.models.transactions import create_transaction
from app.services.request_summary import generate_history_summary

# Fields that should never appear in the edit diff or be overwritten by the client
_IGNORED_DIFF_FIELDS = {
    "updated_at", "id", "field_comments", "originCollection", "key",
    # system-managed / readonly fields the frontend sends but shouldn't diff
    "submitted_at", "dueDate", "request_id", "request_type", "requester",
    "status", "status_message", "supporting_documents_preloaded",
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

        #log newly added documents by name instead of raw array
        if key == 'supporting_documents':
            old_docs = old_data.get('supporting_documents') or []
            new_docs = new_val or []
            old_names = {d.get('name') for d in old_docs if isinstance(d, dict)}
            added = [d.get('name') for d in new_docs if isinstance(d, dict) and d.get('name') not in old_names]
            if added:
                changes.append(f'Added supporting document(s): {", ".join(added)}')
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


def _get_user_role(uid: str) -> str:
    """Look up a user's role from the users collection."""
    db = get_firestore_client()
    user_doc = db.collection("users").document(uid).get()
    if user_doc.exists:
        return (user_doc.to_dict() or {}).get("role", "")
    return ""


#routes

@router.post("/validate")
def validate_request_endpoint(
    data: dict,
    authorization: Optional[str] = Header(default=None),
):
    get_current_user(authorization)
    warnings = validate_request(
        data.get("form_type", ""),
        data.get("fields", {}),
        data.get("documents", []),
    )
    return {"warnings": warnings}

@router.post("/{request_type}", status_code=201)
def submit_request(request_type: str, data: BaseRequest, authorization: Optional[str] = Header(default=None)):
    """Submit a new request given type."""

    user = get_current_user(authorization)
    doc_id = create_request(data, request_type = request_type, submitted_by_uid=user["uid"])

    ai_assisted = data.model_dump().get("ai_assisted", False)
    details = f"type: {request_type}"
    if ai_assisted:
        details += ", AI Assisted"

    log_activity(
        "request_created",
        target_uid=doc_id,
        target_name=doc_id,
        details=details,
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


def _get_request_amount(req_data: dict) -> float | None:
    """Extract the debit amount from a request using field priority."""
    for field in ("total_amount", "amount", "salary_rate"):
        val = req_data.get(field)
        if val is not None:
            try:
                return float(val)
            except (ValueError, TypeError):
                continue
    return None


def _compute_account_status(balance: float, allocated: float, current_status: str) -> str:
    """Compute account status using 10% threshold."""
    if current_status == "inactive":
        return "inactive"
    if balance <= 0:
        return "depleted"
    if allocated > 0 and balance <= allocated * 0.1:
        return "low"
    return "active"


def _debit_account(account_id: str, sub_account_id: str, amount: float, request_id: str, request_type: str, performer_uid: str, db):
    """
    Debit a sub-account and update the parent account totals.
    Returns (account_name, sub_account_name) on success.
    Raises HTTPException on validation failure.
    """
    account_ref = db.collection("accounts").document(account_id)
    account_snap = account_ref.get()
    if not account_snap.exists:
        raise HTTPException(status_code=400, detail="Funding source account not found.")

    account_data = account_snap.to_dict()
    account_name = account_data.get("accountName", account_id)
    sub_accounts = account_data.get("subAccounts", [])

    # find the sub-account
    sa_match = None
    for sa in sub_accounts:
        if sa.get("id") == sub_account_id:
            sa_match = sa
            break

    if not sa_match:
        raise HTTPException(status_code=400, detail=f"Sub-account not found in {account_name}.")

    sa_name = sa_match.get("name", sub_account_id)
    sa_remaining = (sa_match.get("amount", 0) - sa_match.get("amountSpent", 0))

    if amount > sa_remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient funds in {sa_name}. Available: ${sa_remaining:,.2f}, Required: ${amount:,.2f}"
        )

    # update sub-account spent
    sa_match["amountSpent"] = round(sa_match.get("amountSpent", 0) + amount, 2)

    # recompute account-level totals
    total_spent = round(sum(sa.get("amountSpent", 0) for sa in sub_accounts), 2)
    initial = account_data.get("initialAmount", 0)
    new_balance = round(initial - total_spent, 2)
    new_status = _compute_account_status(new_balance, initial, account_data.get("status", "active"))

    account_ref.update({
        "subAccounts": sub_accounts,
        "amountSpent": total_spent,
        "currentBalance": new_balance,
        "status": new_status,
        "lastUpdated": datetime.now(timezone.utc),
    })

    create_transaction(
        request_id=request_id,
        request_type=request_type,
        account_id=account_id,
        account_name=account_name,
        sub_account_id=sub_account_id,
        sub_account_name=sa_name,
        amount=amount,
        tx_type="debit",
        performed_by=performer_uid,
        description=f"Approved {request_type} {request_id}",
    )

    log_activity(
        "account_debited",
        target_uid=account_id,
        target_name=account_name,
        details=f"${amount:,.2f} debited from {sa_name} for {request_id}",
        actor_uid=performer_uid,
    )

    return account_name, sa_name


def _credit_account(account_id: str, sub_account_id: str, amount: float, request_id: str, request_type: str, performer_uid: str, db):
    """Credit a sub-account (for transfers). Same as debit but reduces amountSpent."""
    account_ref = db.collection("accounts").document(account_id)
    account_snap = account_ref.get()
    if not account_snap.exists:
        raise HTTPException(status_code=400, detail="Target account not found.")

    account_data = account_snap.to_dict()
    account_name = account_data.get("accountName", account_id)
    sub_accounts = account_data.get("subAccounts", [])

    sa_match = None
    for sa in sub_accounts:
        if sa.get("id") == sub_account_id:
            sa_match = sa
            break

    if not sa_match:
        raise HTTPException(status_code=400, detail=f"Target sub-account not found in {account_name}.")

    sa_name = sa_match.get("name", sub_account_id)
    sa_match["amountSpent"] = round(max(sa_match.get("amountSpent", 0) - amount, 0), 2)

    total_spent = round(sum(sa.get("amountSpent", 0) for sa in sub_accounts), 2)
    initial = account_data.get("initialAmount", 0)
    new_balance = round(initial - total_spent, 2)
    new_status = _compute_account_status(new_balance, initial, account_data.get("status", "active"))

    account_ref.update({
        "subAccounts": sub_accounts,
        "amountSpent": total_spent,
        "currentBalance": new_balance,
        "status": new_status,
        "lastUpdated": datetime.now(timezone.utc),
    })

    create_transaction(
        request_id=request_id,
        request_type=request_type,
        account_id=account_id,
        account_name=account_name,
        sub_account_id=sub_account_id,
        sub_account_name=sa_name,
        amount=amount,
        tx_type="credit",
        performed_by=performer_uid,
        description=f"Transfer credit from {request_id}",
    )

    log_activity(
        "account_credited",
        target_uid=account_id,
        target_name=account_name,
        details=f"${amount:,.2f} credited to {sa_name} for {request_id}",
        actor_uid=performer_uid,
    )

    return account_name, sa_name


def _debit_on_approval(req_data: dict, req_type: str, request_id: str, performer_uid: str, db):
    """Handle account debiting when a request is approved."""
    amount = _get_request_amount(req_data)
    if amount is None or amount <= 0:
        raise HTTPException(status_code=400, detail="No valid amount found on this request.")

    if req_type == "transfer":
        # transfers debit from_account and credit to_account
        from_acct = req_data.get("from_account", "")
        to_acct = req_data.get("to_account", "")
        from_sub = req_data.get("from_sub_account", "")
        to_sub = req_data.get("to_sub_account", "")

        if not from_acct or from_acct == "N/A":
            raise HTTPException(status_code=400, detail="A valid 'From Account' must be assigned before approving a transfer.")
        if not to_acct or to_acct == "N/A":
            raise HTTPException(status_code=400, detail="A valid 'To Account' must be assigned before approving a transfer.")
        if not from_sub:
            raise HTTPException(status_code=400, detail="A 'From Sub-Account' must be selected before approving a transfer.")
        if not to_sub:
            raise HTTPException(status_code=400, detail="A 'To Sub-Account' must be selected before approving a transfer.")

        _debit_account(from_acct, from_sub, amount, request_id, req_type, performer_uid, db)
        _credit_account(to_acct, to_sub, amount, request_id, req_type, performer_uid, db)
    else:
        # standard debit from funding_source
        funding_source = req_data.get("funding_source", "")
        sub_account = req_data.get("funding_sub_account", "")

        if not funding_source or funding_source == "N/A":
            raise HTTPException(
                status_code=400,
                detail="A valid funding source must be assigned before approving. Edit the request to set a funding source."
            )
        if not sub_account:
            raise HTTPException(
                status_code=400,
                detail="A sub-account must be selected before approving. Edit the request to set a sub-account."
            )

        _debit_account(funding_source, sub_account, amount, request_id, req_type, performer_uid, db)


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

    # --- account debit on approval ---
    if new_status == "approved":
        _debit_on_approval(req_data, req_type, request_id, user["uid"], db)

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


@router.get("/{request_id}/history-summary")
def get_history_summary(request_id: str, authorization: Optional[str] = Header(default=None)):
    """Fetch activity log for a request anf return AI-gen summary."""

    user = get_current_user(authorization)
 
    db = get_firestore_client()
 
    # verify the request exists
    req_doc = db.collection("requests").document(request_id).get()
    if not req_doc.exists:
        raise HTTPException(status_code=404, detail="Request not found.")
 
    req_data = req_doc.to_dict() or {}
    request_type = req_data.get("request_type", "")
 
    # fetch all activity log entries for this request, newest first
    logs_query = (
        db.collection("activity_log")
        .where("targetUid", "==", request_id)
        .order_by("timestamp", direction="DESCENDING")
        .stream()
    )
    logs = []
    actor_uids = set()
    for doc in logs_query:
        entry = {"id": doc.id, **doc.to_dict()}
        # convert Firestore timestamp to a plain datetime for the summary helper
        ts = entry.get("timestamp")
        if hasattr(ts, "ToDatetime"):
            entry["timestamp"] = ts.ToDatetime()
        elif hasattr(ts, "toDatetime"):
            entry["timestamp"] = ts.toDatetime()
        logs.append(entry)
        if entry.get("actorUid"):
            actor_uids.add(entry["actorUid"])

    #build uid to display name map
    user_map: dict[str, str] = {}
    for uid in actor_uids:
        u_doc = db.collection("users").document(uid).get()
        if u_doc.exists:
            u_data = u_doc.to_dict() or {}
            full_name = f"{u_data.get('firstName', '')} {u_data.get('lastName', '')}".strip()
            user_map[uid] = full_name or uid
 
    summary = generate_history_summary(logs, request_type, request_id, user_map, db)
    if summary is None:
        raise HTTPException(status_code=503, detail="Summary generation is unavailable.")
 
    return {"summary": summary}


