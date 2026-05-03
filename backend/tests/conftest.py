from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def _block_activity_log_writes():
    """Block every test from writing to the real activity_log collection.

    log_activity in app/activity.py uses a module-level Firestore client.
    Patching it here means a forgotten per-test mock cannot leak MagicMock
    rows into Firestore.
    """
    with patch("app.activity.db") as activity_db:
        yield activity_db


@pytest.fixture
def valid_request_payload():
    return {
        "title": "Laptop request",
        "description": "Need a laptop",
        "priority": "medium",
        "supporting_documents": []
    }
