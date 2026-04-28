import firebase_admin
from firebase_admin import credentials, firestore
import os


def initialize_firebase():
    if not firebase_admin._apps:  # prevent re-initialization on hot reload
        key_path = os.path.join(os.path.dirname(__file__), "..", "serviceAccountKey.json")
        if os.path.exists(key_path):
            # Local development: use the service account key file
            cred = credentials.Certificate(key_path)
            firebase_admin.initialize_app(cred)
        else:
            # Cloud Run: use Application Default Credentials (built-in)
            firebase_admin.initialize_app()

initialize_firebase()

def get_firestore_client():
    """Returns a Firestore client. Import and call this wherever you need DB access."""
    return firestore.client()

def get_storage_bucket():
    """Returns the default Firebase Storage bucket."""
    return storage.bucket()
