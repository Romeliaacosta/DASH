from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@patch("app.routers.requests.log_activity")
def test_missing_authorization_header(mock_log):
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

@patch("app.routers.requests.log_activity")
def test_invalid_authorization_format(mock_log):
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


@patch("app.routers.requests.log_activity")
@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.create_request")
def test_valid_token_allows_request_submission(mock_create_request, mock_verify_token, mock_log):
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


@patch("app.routers.requests.log_activity")
@patch("app.routers.requests.get_firestore_client")
@patch("app.routers.requests.firebase_auth.verify_id_token")
def test_non_admin_cannot_update_status(mock_verify_token, mock_db, mock_log):
    mock_verify_token.return_value = {"uid": "user-123"}

    # mock Firestore document exists
    mock_doc = mock_db.return_value.collection.return_value.document.return_value.get.return_value
    mock_doc.exists = True
    mock_doc.to_dict.return_value = {
        "status": "submitted",
        "request_type": "equipment",
        "assignee": "admin-123"
    }

    # mock role lookup → non-admin
    with patch("app.routers.requests._get_user_role", return_value="faculty"):
        response = client.patch(
            "/api/requests/request-001/approved",
            json={"message": "Trying to approve"},
            headers={"Authorization": "Bearer fake-token"}
        )

    assert response.status_code == 403

@patch("app.routers.requests.log_activity")
@patch("app.routers.requests._debit_on_approval")
@patch("app.routers.requests.get_firestore_client")
@patch("app.routers.requests.firebase_auth.verify_id_token")
@patch("app.routers.requests.update_request_status")
def test_admin_can_update_status(mock_update, mock_verify_token, mock_db, mock_debit, mock_log):
    mock_verify_token.return_value = {"uid": "admin-123"}

    # mock Firestore document exists
    mock_doc = mock_db.return_value.collection.return_value.document.return_value.get.return_value
    mock_doc.exists = True
    mock_doc.to_dict.return_value = {
        "status": "submitted",
        "request_type": "equipment",
        "assignee": "admin-123"
    }

    # mock role lookup → admin
    with patch("app.routers.requests._get_user_role", return_value="admin"):
        response = client.patch(
            "/api/requests/request-001/approved",
            json={"message": "Approved"},
            headers={"Authorization": "Bearer fake-token"}
        )

    assert response.status_code == 200