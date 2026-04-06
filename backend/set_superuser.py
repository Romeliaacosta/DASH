"""
One-time script to promote Dr. Mejia's account to superuser.

Updates two things:
  1. Firestore 'users' collection: sets role to 'superuser'
  2. Firebase Auth custom claims: sets admin=True so the backend
     travel auth router recognizes this account as staff

Run from the backend/ directory:
    python set_superuser.py
"""

from app.firebase import initialize_firebase, get_firestore_client
from firebase_admin import auth

TARGET_EMAIL = "dmmejia2@utep.edu"

def main():
    db = get_firestore_client()

    # look up the Firebase Auth user by email
    try:
        user = auth.get_user_by_email(TARGET_EMAIL)
    except auth.UserNotFoundError:
        print(f"No Firebase Auth user found for {TARGET_EMAIL}")
        return

    uid = user.uid
    print(f"Found user: {user.display_name} ({uid})")

    # 1) update Firestore role
    doc_ref = db.collection("users").document(uid)
    doc = doc_ref.get()
    if not doc.exists:
        print(f"No Firestore document found for uid {uid}")
        return

    old_role = doc.to_dict().get("role", "unknown")
    doc_ref.update({"role": "superuser"})
    print(f"Firestore role updated: {old_role} -> superuser")

    # 2) set the admin custom claim on the Auth token
    auth.set_custom_user_claims(uid, {"admin": True})
    print(f"Custom claim set: admin=True")

    print("\nDone! Dr. Mejia will need to log out and back in for the claim to take effect.")

if __name__ == "__main__":
    main()
