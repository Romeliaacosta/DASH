from datetime import date, datetime, timezone
from pydantic import BaseModel, field_validator
from typing import Optional
from app.firebase import get_firestore_client
from app.models.requests import add_business_hours, DUE_BUSINESS_HOURS

# ---------------------------------------------------------------------------
# Collection names
# ---------------------------------------------------------------------------
TRAVEL_AUTH_COLLECTION = 'travel_authorization_request'

# ---------------------------------------------------------------------------
# Status constants
# ---------------------------------------------------------------------------
STATUS_DRAFT          = 'draft'
STATUS_PENDING_REVIEW = 'pending_review'
STATUS_APPROVED       = 'approved'
STATUS_REJECTED       = 'rejected'

# Valid status transitions for travel authorization requests
TA_STATUS_TRANSITIONS = {
    STATUS_DRAFT:          {STATUS_PENDING_REVIEW},
    STATUS_PENDING_REVIEW: {STATUS_APPROVED, STATUS_REJECTED},
    STATUS_APPROVED:       set(),
    STATUS_REJECTED:       set(),
}


def validate_ta_transition(current_status: str, new_status: str) -> tuple:
    """
    Validate whether a travel authorization status transition is allowed.

    Returns:
        (True, "")  if valid
        (False, error_message)  if invalid
    """
    if current_status == new_status:
        return (True, "")

    allowed_next = TA_STATUS_TRANSITIONS.get(current_status)
    if allowed_next is None:
        return (False, f"Unknown current status: '{current_status}'.")

    if new_status not in allowed_next:
        if not allowed_next:
            return (False, f"Invalid status transition: '{current_status}' is a terminal status and cannot be changed.")
        allowed_list = ", ".join(sorted(allowed_next))
        return (False, f"Invalid status transition: cannot move from '{current_status}' to '{new_status}'. Allowed: {allowed_list}.")

    return (True, "")

class TravelAuthorizationRequest(BaseModel):
    destination:          str
    travel_start_date:    date
    travel_end_date:      date
    flight_selection:     str
    funding_source:       str
    reimbursement_needed: bool = False
    travel_justification: str

    @field_validator('travel_end_date')
    @classmethod
    def end_date_must_be_after_start(cls, end_date, values):
        start_date = values.data.get('travel_start_date')
        if start_date and end_date < start_date:
            raise ValueError('travel_end_date cannot be before travel_start_date')
        return end_date


# ---------------------------------------------------------------------------
# Firestore helper functions
# ---------------------------------------------------------------------------

def create_travel_authorization_request(data: TravelAuthorizationRequest, submitted_by_uid: str) -> str:
    """
    Write a new travel authorization request to Firestore.
    Returns the new document ID.
    """
    db = get_firestore_client()

    submitted_at = datetime.now(timezone.utc)
    due_date = add_business_hours(submitted_at, DUE_BUSINESS_HOURS)

    document = {
        **data.model_dump(),
        'submitted_by': submitted_by_uid,
        'submitted_at': submitted_at,
        'dueDate':      due_date,
        'status':       STATUS_PENDING_REVIEW,
        # Store dates as ISO strings for clean JSON serialization
        'travel_start_date': data.travel_start_date.isoformat(),
        'travel_end_date':   data.travel_end_date.isoformat(),
    }

    _, doc_ref = db.collection(TRAVEL_AUTH_COLLECTION).add(document)
    return doc_ref.id


def get_travel_authorization_request(doc_id: str) -> Optional[dict]:
    """Fetch a single request by Firestore document ID."""
    db = get_firestore_client()
    doc = db.collection(TRAVEL_AUTH_COLLECTION).document(doc_id).get()
    if doc.exists:
        return {'id': doc.id, **doc.to_dict()}
    return None


def get_all_travel_authorization_requests(submitted_by_uid: str = None) -> list[dict]:
    """
    Fetch all travel authorization requests.
    If submitted_by_uid is provided, filters to that user's requests only.
    """
    db = get_firestore_client()
    collection = db.collection(TRAVEL_AUTH_COLLECTION)

    query = collection.where('submitted_by', '==', submitted_by_uid) if submitted_by_uid else collection
    docs = query.order_by('submitted_at', direction='DESCENDING').stream()

    return [{'id': doc.id, **doc.to_dict()} for doc in docs]


def update_travel_authorization_status(doc_id: str, new_status: str) -> None:
    """Update only the status field of a request (used by approvers)."""
    db = get_firestore_client()
    db.collection(TRAVEL_AUTH_COLLECTION).document(doc_id).update({'status': new_status})