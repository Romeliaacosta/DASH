from pydantic import BaseModel, Field
from typing import Any, Optional
from google.cloud import firestore as google_firestore
from firebase_admin import firestore
from app.firebase import get_firestore_client
from app.models.RequestTypeIDMap import REQUEST_TYPE_ID_MAP
from datetime import datetime, timezone


#Status constants
STATUS_SUBMITTED = "submitted"
STATUS_UNDER_REVIEW = "under_review"
STATUS_PENDING_INFO = "pending_info"
STATUS_APPROVED = "approved"
STATUS_SUBMITTED_FOR_PROCESSING = "submitted_for_processing"
STATUS_REJECTED = "rejected"
STATUS_COMPLETED = "completed"

VALID_STATUSES = [
    STATUS_SUBMITTED,
    STATUS_UNDER_REVIEW,
    STATUS_PENDING_INFO,
    STATUS_SUBMITTED_FOR_PROCESSING,
    STATUS_APPROVED,
    STATUS_REJECTED,
    STATUS_COMPLETED,
]

#Map of request types and default assignee UID 
#Currently all request go to default test admin UID
REQUEST_TYPE_ASSIGNEES = {
    "travel_authorization": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "reimbursement_travel": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "reimbursement_other": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "purchase_order": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "appointment": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "snoa": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "stipend": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "transfer": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
    "voucher": "8HKVrsmtqPWWxBUzIQAQLcibAiu2",
}

#pydanitic schena
class BaseRequest(BaseModel):
    """
    Base request model for all request types.
    All request types should inherit from this model and share the fields
    """
    model_config = {"extra": "allow"}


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

    db.collection("requests").document(request_id).set({
        **data.model_dump(),
        "request_id": request_id,
        "request_type": request_type,
        "requester": submitted_by_uid,
        "assignee" : REQUEST_TYPE_ASSIGNEES[request_type],
        "submitted_at": datetime.now(timezone.utc),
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
