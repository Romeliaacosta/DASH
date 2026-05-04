from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@patch("app.routers.requests.log_activity")
@patch("app.routers.requests._debit_on_approval")
@patch("app.routers.requests.get_firestore_client")
@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.update_request_status")
@patch("app.routers.requests.create_request")
def test_request_flow_submit_then_update_status(
    mock_create_request,
    mock_update_request_status,
    mock_verify_token,
    mock_db,
    mock_debit,
    mock_log,
    valid_request_payload
):
    mock_verify_token.return_value = {"uid": "admin-123"}
    mock_create_request.return_value = "request-001"

    mock_doc = mock_db.return_value.collection.return_value.document.return_value.get.return_value
    mock_doc.exists = True
    mock_doc.to_dict.return_value = {
        "status": "submitted",
        "request_type": "equipment",
        "assignee": "admin-123"
    }

    create_response = client.post(
        "/api/requests/equipment",
        json=valid_request_payload,
        headers={"Authorization": "Bearer fake-token"}
    )

    assert create_response.status_code == 201
    create_body = create_response.json()
    assert create_body["id"] == "request-001"
    assert create_body["message"] == "Request submitted successfully."

    with patch("app.routers.requests._get_user_role", return_value="admin"):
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