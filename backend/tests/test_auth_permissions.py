from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_missing_authorization_header():
    response = client.post(
        "/api/requests/equipment",
        json={
            "title": "Laptop request",
            "description": "Need a laptop",
            "priority": "medium",
            "supporting_documents": []
        }
    )
    assert response.status_code == 401
    assert "Authorization header missing" in response.json()["detail"]


def test_invalid_authorization_format():
    response = client.post(
        "/api/requests/equipment",
        json={
            "title": "Laptop request",
            "description": "Need a laptop",
            "priority": "medium",
            "supporting_documents": []
        },
        headers={"Authorization": "InvalidTokenFormat"}
    )
    assert response.status_code == 401
    assert "Invalid authorization header format" in response.json()["detail"]


@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.create_request")
def test_valid_token_allows_request_submission(mock_create_request, mock_verify_token):
    mock_verify_token.return_value = {"uid": "user-123"}
    mock_create_request.return_value = "request-001"

    response = client.post(
        "/api/requests/equipment",
        json={
            "title": "Laptop request",
            "description": "Need a laptop",
            "priority": "medium",
            "supporting_documents": []
        },
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 201
    assert response.json()["id"] == "request-001"
    assert response.json()["message"] == "Request submitted successfully."


@patch("app.routers.requests.firebase_auth.verify_id_token")
def test_invalid_token_rejected(mock_verify_token):
    mock_verify_token.side_effect = Exception("bad token")

    response = client.post(
        "/api/requests/equipment",
        json={
            "title": "Laptop request",
            "description": "Need a laptop",
            "priority": "medium",
            "supporting_documents": []
        },
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 401
    assert "Invalid or expired token" in response.json()["detail"]



@patch("app.routers.requests.firebase_auth.verify_id_token")
def test_non_admin_cannot_update_status(mock_verify_token):
    mock_verify_token.return_value = {"uid": "user-123", "admin": False}

    response = client.patch(
        "/api/requests/request-001/approved",
        json={"message": "Trying to approve"},
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 403
    assert response.json()["detail"] == "Forbidden."



@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.update_request_status")
def test_admin_can_update_status(mock_update_request_status, mock_verify_token):
    mock_verify_token.return_value = {"uid": "admin-123", "admin": True}

    response = client.patch(
        "/api/requests/request-001/approved",
        json={"message": "Approved by admin"},
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 200
    assert response.json()["id"] == "request-001"
    assert response.json()["status"] == "approved"

    mock_update_request_status.assert_called_once_with(
        "request-001",
        "approved",
        "Approved by admin"
    )