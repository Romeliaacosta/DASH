from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_update_status_missing_auth():
    response = client.patch(
        "/api/requests/request-001/approved",
        json={"message": "Approved"}
    )

    assert response.status_code == 401
    assert "Authorization header missing" in response.json()["detail"]


@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.update_request_status")
def test_update_status_valid_status(mock_update_request_status, mock_verify_token):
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


@patch("app.routers.requests.firebase_auth.verify_id_token")
def test_update_status_invalid_status(mock_verify_token):
    mock_verify_token.return_value = {"uid": "admin-123", "admin": True}

    response = client.patch(
        "/api/requests/request-001/not_a_real_status",
        json={"message": "Trying invalid status"},
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 400
    assert "Invalid status" in response.json()["detail"]


@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.update_request_status")
def test_update_status_without_message(mock_update_request_status, mock_verify_token):
    mock_verify_token.return_value = {"uid": "admin-123", "admin": True}

    response = client.patch(
        "/api/requests/request-001/approved",
        json={},
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 200
    assert response.json()["id"] == "request-001"
    assert response.json()["status"] == "approved"

    mock_update_request_status.assert_called_once_with(
        "request-001",
        "approved",
        None
    )