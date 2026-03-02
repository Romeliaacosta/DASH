from pydantic import BaseModel, Field
from typing import Any, Optional
from google.cloud import firestore as google_firestore
from firebase_admin import firestore
from app.firebase import get_firestore_client
from app.models.RequestTypeIDMap import REQUEST_TYPE_ID_MAP
from datetime import datetime, timezone


#Status constants
STATUS_SUBMITTED = "submitted"
STATUS_PENDING_REVIEW = "pending_review"
STATUS_MORE_INFO = "more_info"
STATUS_APPROVED = "approved"
STATUS_REJECTED = "rejected"
STATUS_COMPLETED = "completed"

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
        "submitted_by": submitted_by_uid,
        "submitted_at": datetime.now(timezone.utc),
        "status": STATUS_SUBMITTED,
    })
    return request_id