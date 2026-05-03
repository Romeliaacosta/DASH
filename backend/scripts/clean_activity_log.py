"""One-off cleanup for residual test rows in the activity_log collection.

Some early backend test runs wrote MagicMock-tainted rows into the real
Firestore activity_log before per-test patches were in place. This script
finds and (optionally) deletes those rows.

Usage:
    cd backend
    source venv.nosync/bin/activate
    python -m scripts.clean_activity_log              # dry-run, lists matches
    python -m scripts.clean_activity_log --apply      # actually delete
"""

import argparse
import sys

from app.firebase import get_firestore_client


def _looks_like_test_row(data: dict) -> bool:
    target_name = str(data.get("targetName", ""))
    target_uid = str(data.get("targetUid", ""))
    details = str(data.get("details", ""))
    actor_uid = data.get("actorUid")

    if "MagicMock" in target_name or "MagicMock" in target_uid or "MagicMock" in details:
        return True
    if actor_uid is None and "test" in target_name.lower():
        return True
    return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Actually delete matching rows. Without this flag the script only prints what would be deleted.",
    )
    args = parser.parse_args()

    db = get_firestore_client()
    snapshot = db.collection("activity_log").stream()

    candidates = []
    for doc in snapshot:
        data = doc.to_dict() or {}
        if _looks_like_test_row(data):
            candidates.append((doc.id, data))

    if not candidates:
        print("No residual test rows found in activity_log.")
        return 0

    print(f"Found {len(candidates)} candidate row(s):")
    for doc_id, data in candidates:
        action = data.get("action", "?")
        ts = data.get("timestamp", "?")
        target = str(data.get("targetName", ""))[:80]
        print(f"  [{doc_id}] action={action} target={target!r} ts={ts}")

    if not args.apply:
        print("\nDry run. Re-run with --apply to delete these rows.")
        return 0

    print("\nDeleting...")
    for doc_id, _ in candidates:
        db.collection("activity_log").document(doc_id).delete()
        print(f"  deleted {doc_id}")
    print(f"Done. Removed {len(candidates)} row(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
