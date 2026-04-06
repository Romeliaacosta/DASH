# Shared activity logging utility.
# Any router that needs to log actions imports from here.
# Sprint 5 TODO: wire into requests.py and travel_authorization.py
# so all core actions (create, update, approve) are logged.

from datetime import datetime, timezone
from typing import Optional
from firebase_admin import auth
from app.firebase import get_firestore_client

db = get_firestore_client()

def get_actor_uid(authorization: Optional[str]) -> Optional[str]:
    """Extract the uid of whoever is making the request (for activity logging)."""
    if not authorization or not authorization.startswith("Bearer "):
        return None
    try:
        decoded = auth.verify_id_token(authorization.split("Bearer ")[1])
        return decoded.get("uid")
    except Exception:
        return None

def log_activity(action: str, target_uid: str, target_name: str, details: str = "", actor_uid: str = None):
    """
    Write an entry to the activity_log Firestore collection.

    Fields:
        action     — what happened (e.g. user_created, user_updated, user_disabled)
        targetUid  — uid of the user/resource affected
        targetName — display name of the target (for easy reading in the UI)
        details    — freeform string describing the change
        actorUid   — uid of whoever performed the action
        timestamp  — UTC datetime
    """
    db.collection("activity_log").add({
        "action": action,
        "targetUid": target_uid,
        "targetName": target_name,
        "details": details,
        "actorUid": actor_uid,
        "timestamp": datetime.now(timezone.utc),
    })
