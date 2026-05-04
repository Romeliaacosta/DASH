# To run tests:
# pip install -r requirements.txt
# PYTHONPATH=. python3 -m pytest tests/test_users.py -v
from fastapi.testclient import TestClient
from unittest.mock import MagicMock, patch
from app.main import app

client = TestClient(app)


def make_mock_user_ref(exists=True):
    mock_user_ref = MagicMock()
    mock_snapshot = MagicMock()
    mock_snapshot.exists = exists
    mock_user_ref.get.return_value = mock_snapshot
    return mock_user_ref

@patch("app.routers.users.log_activity")
@patch("app.routers.users.db")
def test_patch_user_success(mock_db, mock_log_activity):
    mock_user_ref = make_mock_user_ref(exists=True)
    mock_db.collection.return_value.document.return_value = mock_user_ref

    payload = {"firstName": "Melina"}

    response = client.patch("/api/users/test123", json=payload)

    assert response.status_code == 200
    assert response.json() == {
        "message": "User test123 updated successfully",
        "updated_fields": payload
    }

    mock_user_ref.update.assert_called_once_with(payload)

@patch("app.routers.users.log_activity")
@patch("app.routers.users.db")
def test_patch_user_not_found(mock_db, mock_log_activity):
    mock_user_ref = make_mock_user_ref(exists=False)
    mock_db.collection.return_value.document.return_value = mock_user_ref

    response = client.patch("/api/users/test123", json={"firstName": "Melina"})

    assert response.status_code == 400
    assert "User not found" in response.json()["detail"]

    mock_user_ref.update.assert_not_called()

@patch("app.routers.users.log_activity")
@patch("app.routers.users.db")
def test_patch_user_no_changes(mock_db, mock_log_activity):
    mock_user_ref = make_mock_user_ref(exists=True)
    mock_db.collection.return_value.document.return_value = mock_user_ref

    response = client.patch("/api/users/test123", json={})

    assert response.status_code == 200
    assert response.json() == {
        "message": "No changes were provided"
    }

    mock_user_ref.update.assert_not_called()

@patch("app.routers.users.log_activity")
@patch("app.routers.users.db")
def test_patch_user_firestore_failure(mock_db, mock_log_activity):
    mock_user_ref = make_mock_user_ref(exists=True)
    mock_user_ref.update.side_effect = Exception("Firestore crashed")
    mock_db.collection.return_value.document.return_value = mock_user_ref

    response = client.patch("/api/users/test123", json={"firstName": "Melina"})

    assert response.status_code == 400
    assert "Update failed" in response.json()["detail"]
    assert "Firestore crashed" in response.json()["detail"]