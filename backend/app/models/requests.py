from pydantic import BaseModel, Field
from typing import Any, Optional
from google.cloud import firestore as google_firestore
from firebase_admin import firestore
from app.firebase import get_firestore_client
from app.models.RequestTypeIDMap import REQUEST_TYPE_ID_MAP
from datetime import datetime, timezone, timedelta


#Status constants
STATUS_SUBMITTED = "submitted"
STATUS_UNDER_REVIEW = "under_review"
STATUS_PENDING_INFO = "pending_info"
STATUS_APPROVED = "approved"
STATUS_SUBMITTED_FOR_PROCESSING = "submitted_for_processing"
STATUS_REJECTED = "rejected"
STATUS_COMPLETED = "completed"
STATUS_UPDATED_BY_REQUESTER = "updated_by_requester"

VALID_STATUSES = [
    STATUS_SUBMITTED,
    STATUS_UNDER_REVIEW,
    STATUS_PENDING_INFO,
    STATUS_UPDATED_BY_REQUESTER,
    STATUS_SUBMITTED_FOR_PROCESSING,
    STATUS_APPROVED,
    STATUS_REJECTED,
    STATUS_COMPLETED,
]

TERMINAL_STATUSES = {
    STATUS_APPROVED,
    STATUS_REJECTED,
    STATUS_COMPLETED,
    STATUS_SUBMITTED_FOR_PROCESSING,
}

# Default assignee UID — Margot Moran (administrator).
# Each request type can be reassigned individually once the client confirms routing rules.
_MARGOT_UID = "aIwRkZJMDcbjGvhQUdcQGnPp48g2"

#Map of request types to their default assignee UID
REQUEST_TYPE_ASSIGNEES = {
    "travel_authorization": _MARGOT_UID,
    "reimbursement_travel": _MARGOT_UID,
    "reimbursement_other":  _MARGOT_UID,
    "purchase_order":       _MARGOT_UID,
    "appointment":          _MARGOT_UID,
    "snoa":                 _MARGOT_UID,
    "stipend":              _MARGOT_UID,
    "transfer":             _MARGOT_UID,
    "voucher":              _MARGOT_UID,
}

# Business hours window used for due date calculation (Mon–Fri, 9 AM–5 PM)
WORK_START_HOUR    = 9   # 9 AM
WORK_END_HOUR      = 17  # 5 PM
DUE_BUSINESS_HOURS = 24  # requests are due 24 business hours after submission


def add_business_hours(start: datetime, hours: int) -> datetime:
    """
    Returns a datetime that is `hours` business hours after `start`.
    Business hours are Mon–Fri, 9 AM–5 PM.  Weekends are skipped entirely.
    """
    current = start.replace(second=0, microsecond=0)
    remaining = float(hours)

    while remaining > 0:
        # Skip weekends — jump to Monday 9 AM
        if current.weekday() >= 5:
            days_to_monday = 7 - current.weekday()
            current = (current + timedelta(days=days_to_monday)).replace(
                hour=WORK_START_HOUR, minute=0
            )
            continue

        # Before work hours — jump to 9 AM same day
        if current.hour < WORK_START_HOUR:
            current = current.replace(hour=WORK_START_HOUR, minute=0)

        # After work hours — jump to 9 AM next business day
        if current.hour >= WORK_END_HOUR:
            current = (current + timedelta(days=1)).replace(hour=WORK_START_HOUR, minute=0)
            while current.weekday() >= 5:
                current += timedelta(days=1)
            continue

        # Hours available in the rest of today
        hours_left_today = (WORK_END_HOUR - current.hour) - (current.minute / 60)

        if remaining <= hours_left_today:
            current += timedelta(hours=remaining)
            remaining = 0
        else:
            remaining -= hours_left_today
            current = (current + timedelta(days=1)).replace(hour=WORK_START_HOUR, minute=0)
            while current.weekday() >= 5:
                current += timedelta(days=1)

    return current


class SupportingDoc(BaseModel):
    """
    Reference to a file already uploaded to Firebase Storage.
    The frontend uploads the file and sends only this metadata.
    """
    name: str   # og filename, e.g. "receipt.pdf"
    path: str   #firebase storage path, e.g. ""
    url:  str 

#pydanitic schena
class BaseRequest(BaseModel):
    """
    Base request model for all request types.
    All request types should inherit from this model and share the fields
    """
    model_config = {"extra": "allow"}
    supporting_documents: Optional[list[SupportingDoc]] = Field(
        default=None,
        description="Files uploaded to Firebase Storage as supporting evidence.",
    )
 


def generate_request_id( db: google_firestore.Client, request_type: str) -> str:
    """
    Generate a request ID for a given request type increasing from last ID number.
    """

    if request_type not in REQUEST_TYPE_ID_MAP:
        raise ValueError(f"Invalid request type: {request_type}")

    prefix = REQUEST_TYPE_ID_MAP[request_type]
    counter_ref = db.collection("counters").document(request_type)

    @google_firestore.transactional
    def increment_counter(transaction):
        snapshot = counter_ref.get(transaction=transaction)
        current_count = snapshot.get("count") or 0
        new_count = current_count + 1
        transaction.set(counter_ref, {"count": new_count})
        return new_count

    transaction = db.transaction()
    next_count = increment_counter(transaction)
    return f"{prefix}{next_count}"


def create_request(data: BaseRequest, request_type: str, submitted_by_uid: str) -> str:
    """
    Creates a new request document in 'requests' collection.
    Returns the generated request ID.
    """
    db = get_firestore_client()
    request_id = generate_request_id(db, request_type)

    submitted_at = datetime.now(timezone.utc)
    due_date = add_business_hours(submitted_at, DUE_BUSINESS_HOURS)


    payload = data.model_dump()

    #store empty list if no supporting docs
    if payload.get("supporting_documents") is None:
        payload["supporting_documents"] = []

    db.collection("requests").document(request_id).set({
        **payload,
        "request_id": request_id,
        "request_type": request_type,
        "requester": submitted_by_uid,
        "assignee": REQUEST_TYPE_ASSIGNEES[request_type],
        "submitted_at": submitted_at,
        "dueDate": due_date,
        "status": STATUS_SUBMITTED,
    })
    return request_id

def update_request_status(doc_id: str, new_status: str, message: str = None) -> None:
    """
    Update the status of a request.
    Optional message saved for rejection and more info
    """
    db = get_firestore_client()
    update_data = {
        "status": new_status,
        "updated_at": datetime.now(timezone.utc),
    }
    if message:
        update_data["status_message"] = message
    db.collection("requests").document(doc_id).update(update_data)


class RequestEditPayload(BaseModel):
    """Body for PATCH /api/requests/{request_id} — field edits."""
    model_config = {"extra": "allow"}


class CommentPayload(BaseModel):
    """Body for POST /api/requests/{request_id}/comments."""
    field_key: str
    text: str
    user_name: str
    user_role: str
