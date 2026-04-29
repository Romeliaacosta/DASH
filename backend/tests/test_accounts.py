"""
Integration tests for Accounts CRUD operations.
"""

import pytest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

# App import
# Patch Firebase init before the app loads so it never touches real credentials
with patch("firebase_admin.initialize_app"), patch("firebase_admin.auth.verify_id_token"):
    from app.main import app
 
client = TestClient(app)

# Shared helpers
ADMIN_TOKEN  = "Bearer mock-admin-token"
FACULTY_TOKEN = "Bearer mock-faculty-token"
 
MOCK_ADMIN_UID   = "admin-uid-123"
MOCK_FACULTY_UID = "faculty-uid-456"
 
SAMPLE_ACCOUNT = {
    "accountName": "Research Fund",
    "ownerID": MOCK_ADMIN_UID,
    "initialAmount": 1000.0,
    "currentBalance": 1000.0,
    "amountSpent": 0.0,
    "status": "active",
    "subAccounts": [],
}
 
SAMPLE_ACCOUNT_WITH_SUBS = {
    "accountName": "Grant Account",
    "ownerID": MOCK_ADMIN_UID,
    "initialAmount": 500.0,
    "currentBalance": 500.0,
    "amountSpent": 0.0,
    "status": "active",
    "subAccounts": [
        {"id": "sub-001", "name": "Travel",    "amount": 200.0, "amountSpent": 0.0},
        {"id": "sub-002", "name": "Supplies",  "amount": 300.0, "amountSpent": 0.0},
    ],
}
 
 
def _make_doc(doc_id: str, data: dict):
    """Return a mock Firestore DocumentSnapshot."""
    doc = MagicMock()
    doc.id     = doc_id
    doc.exists = True
    doc.to_dict.return_value = data
    return doc
 
 
def _missing_doc():
    doc = MagicMock()
    doc.exists = False
    return doc

# Fixtures
@pytest.fixture(autouse=True)
def mock_firebase_auth():
    """Intercept token"""
    def _verify(token, **kwargs):
        if "faculty" in token:
            return {"uid": MOCK_FACULTY_UID}
        return {"uid":MOCK_ADMIN_UID}
    with patch("firebase_admin.auth.verify_id_token", side_effect=_verify):
        yield

@pytest.fixture()
def mock_db():
    """Provide a mock Firestore client injected into the accounts router."""
    db = MagicMock()
    with patch("app.routers.accounts.db", db), \
         patch("app.activity.log_activity"):   # silence activity logging
        yield db

# GET
class TestGetAccounts:
 
    def test_admin_sees_all_accounts(self, mock_db):
        """Admin should receive every account in the collection."""
        doc1 = _make_doc("acc-1", {**SAMPLE_ACCOUNT, "accountName": "Fund A"})
        doc2 = _make_doc("acc-2", {**SAMPLE_ACCOUNT, "accountName": "Fund B"})
        mock_db.collection.return_value.stream.return_value = [doc1, doc2]
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
 
        resp = client.get("/api/accounts/", headers={"Authorization": ADMIN_TOKEN})
 
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 2
        names = {a["accountName"] for a in data}
        assert "Fund A" in names and "Fund B" in names
 
    def test_faculty_sees_only_own_accounts(self, mock_db):
        """Faculty should only see accounts where ownerID matches their uid."""
        own_doc = _make_doc("acc-faculty", {**SAMPLE_ACCOUNT, "ownerID": MOCK_FACULTY_UID})
 
        # Firestore .where(...).stream() path
        where_mock = MagicMock()
        where_mock.stream.return_value = [own_doc]
        mock_db.collection.return_value.where.return_value = where_mock
 
        # role lookup
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})
 
        resp = client.get("/api/accounts/", headers={"Authorization": FACULTY_TOKEN})
 
        assert resp.status_code == 200
        data = resp.json()
        assert len(data) == 1
        assert data[0]["ownerID"] == MOCK_FACULTY_UID
 
    def test_get_accounts_returns_empty_list(self, mock_db):
        """An empty collection should return an empty list, not an error."""
        mock_db.collection.return_value.stream.return_value = []
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
 
        resp = client.get("/api/accounts/", headers={"Authorization": ADMIN_TOKEN})
 
        assert resp.status_code == 200
        assert resp.json() == []
 
    def test_get_accounts_requires_auth(self):
        """Request without a token should be rejected."""
        resp = client.get("/api/accounts/")
        assert resp.status_code in (401, 403, 422)
 
 # POST
class TestCreateAccount:
    def test_admin_can_create_account(self, mock_db):
        """Admin should be able to create a new account and receive its id."""
        new_doc = MagicMock()
        new_doc.id = "new-acc-999"
        mock_db.collection.return_value.document.return_value = new_doc
        new_doc.get.return_value = _make_doc(MOCK_ADMIN_UID, {"role": "admin"})

        resp = client.post(
            "/api/accounts/",
            json=SAMPLE_ACCOUNT,
            headers={"Authorization": ADMIN_TOKEN},
        )

        assert resp.status_code == 200
        body = resp.json()
        assert body["accountName"] == "Research Fund"
        new_doc.set.assert_called_once() 

    def test_faculty_cannot_create_account(self, mock_db):
        """Faculty role should receive 403 when attempting to create an account."""
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})
 
        resp = client.post(
            "/api/accounts/",
            json=SAMPLE_ACCOUNT,
            headers={"Authorization": FACULTY_TOKEN},
        )
 
        assert resp.status_code == 403
 
    def test_create_account_with_valid_sub_accounts(self, mock_db):
        """Sub-account amounts that sum to initialAmount should be accepted."""
        new_doc = MagicMock()
        new_doc.id = "acc-with-subs"
        mock_db.collection.return_value.document.return_value = new_doc
        new_doc.get.return_value = _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
 
        resp = client.post(
            "/api/accounts/",
            json=SAMPLE_ACCOUNT_WITH_SUBS,
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
        assert len(resp.json()["subAccounts"]) == 2
 
    def test_create_account_rejects_mismatched_sub_account_totals(self, mock_db):
        """Sub-account amounts that don't add up to initialAmount should fail at schema level."""
        bad_payload = {
            **SAMPLE_ACCOUNT,
            "initialAmount": 1000.0,
            "subAccounts": [
                {"id": "s1", "name": "Travel", "amount": 400.0, "amountSpent": 0.0},
                # only 400 of 1000 covered — intentionally wrong
            ],
        }
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
 
        resp = client.post(
            "/api/accounts/",
            json=bad_payload,
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code in (400, 422)
 
    def test_create_account_requires_auth(self):
        resp = client.post("/api/accounts/", json=SAMPLE_ACCOUNT)
        assert resp.status_code in (401, 403, 422)
 
# PATCH
class TestUpdateAccount:
 
    def test_admin_can_update_account_name(self, mock_db):
        """Admin should be able to rename an existing account."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT})
        mock_db.collection.return_value.document.return_value.get.return_value = existing
        mock_db.collection.return_value.document.return_value.get.side_effect = None
 
        # Two .get() calls happen: role lookup + account fetch — set up both
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),  # role lookup
            existing,                                        # account fetch
        ]
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={"accountName": "Updated Fund Name"},
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
        assert "updated" in resp.json()["message"].lower()
        doc_mock.update.assert_called_once()
 
    def test_update_returns_404_for_missing_account(self, mock_db):
        """Patching a non-existent account should return 404."""
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            _missing_doc(),
        ]
 
        resp = client.patch(
            "/api/accounts/does-not-exist",
            json={"accountName": "Ghost"},
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 404
 
    def test_update_rejects_sub_account_mismatch(self, mock_db):
        """Updating sub-accounts with totals that don't match initialAmount should fail."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT, "initialAmount": 1000.0})
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={
                "subAccounts": [
                    {"id": "s1", "name": "Travel", "amount": 300.0, "amountSpent": 0.0}
                    # 300 != 1000
                ]
            },
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 400
        assert "must equal" in resp.json()["detail"].lower()
 
    def test_update_accepts_matching_sub_account_totals(self, mock_db):
        """Sub-accounts whose amounts sum to existing initialAmount should be accepted."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT, "initialAmount": 500.0})
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={
                "subAccounts": [
                    {"id": "s1", "name": "Travel",   "amount": 200.0, "amountSpent": 0.0},
                    {"id": "s2", "name": "Supplies", "amount": 300.0, "amountSpent": 0.0},
                ]
            },
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
 
    def test_faculty_cannot_update_account(self, mock_db):
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.return_value = _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={"accountName": "Hack"},
            headers={"Authorization": FACULTY_TOKEN},
        )
 
        assert resp.status_code == 403
 
    def test_empty_update_body_returns_no_changes(self, mock_db):
        """Sending no fields should return a 'no changes' message without writing to DB."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT})
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={},
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
        assert "no changes" in resp.json()["message"].lower()
        doc_mock.update.assert_not_called()

# DELETE
class TestDeleteAccount:
 
    def test_admin_can_delete_account(self, mock_db):
        """Admin should successfully delete an existing account."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT})
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        resp = client.delete(
            "/api/accounts/acc-1",
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
        assert "deleted" in resp.json()["message"].lower()
        doc_mock.delete.assert_called_once()
 
    def test_delete_returns_404_for_missing_account(self, mock_db):
        """Deleting a non-existent account should return 404."""
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            _missing_doc(),
        ]
 
        resp = client.delete(
            "/api/accounts/ghost-id",
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 404
 
    def test_faculty_cannot_delete_account(self, mock_db):
        """Faculty should be forbidden from deleting accounts."""
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.return_value = _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})
 
        resp = client.delete(
            "/api/accounts/acc-1",
            headers={"Authorization": FACULTY_TOKEN},
        )
 
        assert resp.status_code == 403
 
    def test_delete_requires_auth(self):
        resp = client.delete("/api/accounts/acc-1")
        assert resp.status_code in (401, 403, 422)
 
    def test_superuser_can_delete_account(self, mock_db):
        """Superuser role should also be permitted to delete."""
        existing = _make_doc("acc-1", {**SAMPLE_ACCOUNT})
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc("superuser-uid", {"role": "superuser"}),
            existing,
        ]
 
        # Use admin token but override verify to return superuser uid
        with patch("firebase_admin.auth.verify_id_token", return_value={"uid": "superuser-uid"}):
            resp = client.delete(
                "/api/accounts/acc-1",
                headers={"Authorization": ADMIN_TOKEN},
            )
 
        assert resp.status_code == 200
        doc_mock.delete.assert_called_once()

# Debiting
class TestAccountDebiting:
    """
    Verifies account balance is calculated correctly.
    """
 
    def test_approved_request_debits_balance(self, mock_db):
        """currentBalance should decrease by the approved amount."""
        initial_balance = 1000.0
        approved_amount = 250.0
        expected_balance = initial_balance - approved_amount
 
        existing = _make_doc("acc-1", {
            **SAMPLE_ACCOUNT,
            "currentBalance": initial_balance,
            "amountSpent": 0.0,
        })
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        resp = client.patch(
            "/api/accounts/acc-1",
            json={
                "currentBalance": expected_balance,
                "amountSpent": approved_amount,
            },
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        assert resp.status_code == 200
        updated = resp.json().get("updated_fields", {})
        assert updated.get("currentBalance") == expected_balance
        assert updated.get("amountSpent") == approved_amount
 
    def test_balance_cannot_go_below_zero(self, mock_db):
        """Debiting more than the available balance should be rejected."""
        existing = _make_doc("acc-1", {
            **SAMPLE_ACCOUNT,
            "currentBalance": 100.0,
        })
        doc_mock = mock_db.collection.return_value.document.return_value
        doc_mock.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
 
        # Attempt to set balance to a negative number
        resp = client.patch(
            "/api/accounts/acc-1",
            json={"currentBalance": -50.0},
            headers={"Authorization": ADMIN_TOKEN},
        )
 
        # The route should reject negative balances (400) or the schema should (422)
        assert resp.status_code in (400, 422)