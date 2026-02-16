import firebase_admin
from firebase_admin import credentials, firestore
import os




def initialize_firebase():
    if not firebase_admin._apps:  # prevent re-initialization on hot reload
        cred = credentials.Certificate(os.path.join(os.path.dirname(__file__), '..', 'serviceAccountKey.json'))
        firebase_admin.initialize_app(cred)

initialize_firebase()

def get_firestore_client():
    """Returns a Firestore client. Import and call this wherever you need DB access."""
    return firestore.client()