import firebase_admin
from firebase_admin import credentials, firestore
from dotenv import load_dotenv
import os


load_dotenv()

def initialize_firebase():
    if not firebase_admin._apps:  # prevent re-initialization on hot reload
        cred = credentials.Certificate(os.getenv("FIREBASE_CREDENTIALS_PATH"))
        firebase_admin.initialize_app(cred)

initialize_firebase()

def get_firestore_client():
    """Returns a Firestore client. Import and call this wherever you need DB access."""
    return firestore.client()