from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.create_request")
@patch("app.routers.requests.update_request_status")
def test_request_flow_submit_then_update_status(
    mock_update_request_status,
    mock_create_request,
    mock_verify_token,
    valid_request_payload
):
    mock_verify_token.return_value = {"uid": "admin-123", "admin": True}
    mock_create_request.return_value = "request-001"

    create_response = client.post(
        "/api/requests/equipment",
        json=valid_request_payload,
        headers={"Authorization": "Bearer fake-token"}
    )

    assert create_response.status_code == 201
    create_body = create_response.json()
    assert create_body["id"] == "request-001"
    assert create_body["message"] == "Request submitted successfully."

    update_response = client.patch(
        "/api/requests/request-001/approved",
        json={"message": "Approved after review"},
        headers={"Authorization": "Bearer fake-token"}
    )

    assert update_response.status_code == 200
    update_body = update_response.json()
    assert update_body["id"] == "request-001"
    assert update_body["status"] == "approved"

    mock_create_request.assert_called_once()
    mock_update_request_status.assert_called_once_with(
        "request-001",
        "approved",
        "Approved after review"
    )