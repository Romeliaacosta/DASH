from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_submit_request_missing_auth(valid_request_payload):
    response = client.post(
        "/api/requests/equipment",
        json=valid_request_payload
    )

    assert response.status_code == 401
    assert "Authorization header missing" in response.json()["detail"]


@patch("app.routers.requests.log_activity")
@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.create_request")
def test_submit_request_valid_payload(mock_create_request, mock_verify_token, mock_log, valid_request_payload):
    mock_verify_token.return_value = {"uid": "user-123"}
    mock_create_request.return_value = "request-001"

    response = client.post(
        "/api/requests/equipment",
        json=valid_request_payload,
        headers={"Authorization": "Bearer fake-token"}
    )

    assert response.status_code == 201
    assert response.json()["id"] == "request-001"
    assert response.json()["message"] == "Request submitted successfully."
    assert mock_log.called