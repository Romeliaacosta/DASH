from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime, timezone
from app.firebase import get_firestore_client

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # fine for development
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/home")
def read_root():
    return {"message": "Hello from FastAPI"}

# Test Firebase connection

@app.get("/api/test-firebase")
def test_firebase():
    try:
        db = get_firestore_client()
        docs = db.collection("requests").stream()

        request_list = [
            {"id": doc.id, **(doc.to_dict() or {})}
            for doc in docs
        ]

        return {"status": "success", "data": request_list}

    except Exception as e:
        return {"status": "error", "message": str(e)}


# Dashboard Stats

@app.get("/api/dashboard-stats")
def dashboard_stats():
    try:
        db = get_firestore_client()
        docs = db.collection("requests").stream()

        under_review = 0
        pending_info = 0
        approved_today = 0
        account_alerts = 0  # placeholder

        today_utc = datetime.now(timezone.utc).date()

        for doc in docs:
            r = doc.to_dict() or {}
            status = (r.get("status") or "").strip().lower().replace("_", " ")

            # UNDER REVIEW
            if status in ["open", "under review"]:
                under_review += 1

            # PENDING INFO
            elif status in ["pending", "pending info"]:
                pending_info += 1

            # APPROVED TODAY
            elif status == "approved":
                approved_at = r.get("approvedAt")

                if approved_at:
                    if hasattr(approved_at, "to_datetime"):
                        approved_dt = approved_at.to_datetime()
                    else:
                        approved_dt = approved_at

                    if approved_dt.astimezone(timezone.utc).date() == today_utc:
                        approved_today += 1

        return {
            "status": "success",
            "data": {
                "underReview": under_review,
                "pendingInfo": pending_info,
                "approvedToday": approved_today,
                "accountAlerts": account_alerts,
            },
        }

    except Exception as e:
        return {"status": "error", "message": str(e)}