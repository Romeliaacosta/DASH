from fastapi.testclient import TestClient
from app.main import app
import pytest

client = TestClient(app)


@pytest.fixture
def valid_request_payload():
    return {
        "title": "Laptop request",
        "description": "Need a laptop",
        "priority": "medium",
        "supporting_documents": []
    }