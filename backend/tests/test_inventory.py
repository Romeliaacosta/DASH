"""
Integration tests for Inventory CRUD + checkout/checkin endpoints.
All Firestore and Firebase auth calls are mocked — no network or DB needed.
"""

import pytest
from unittest.mock import MagicMock, patch, call

# Patch Firebase init before the app loads
with patch("firebase_admin.initialize_app"), patch("firebase_admin.auth.verify_id_token"):
    from app.main import app

from fastapi.testclient import TestClient

client = TestClient(app)

# ── Constants ─────────────────────────────────────────────────────────────────

ADMIN_TOKEN   = "Bearer mock-admin-token"
FRONT_DESK_TOKEN = "Bearer mock-frontdesk-token"
FACULTY_TOKEN = "Bearer mock-faculty-token"

MOCK_ADMIN_UID     = "admin-uid-111"
MOCK_FRONTDESK_UID = "frontdesk-uid-222"
MOCK_FACULTY_UID   = "faculty-uid-333"

SAMPLE_ITEM = {
    "itemName": "Pens",
    "category": "Office Supplies",
    "quantity": 20,
    "total_quantity": 20,
    "available_quantity": 20,
    "checked_out_quantity": 0,
    "location": "Front Desk",
    "tracking_type": "quantity",
}

SAMPLE_LAPTOP_ITEM = {
    "itemName": "Laptop",
    "category": "Laptop",
    "quantity": 5,
    "total_quantity": 5,
    "available_quantity": 4,
    "checked_out_quantity": 1,
    "location": "Storage Room",
    "tracking_type": "asset",
}

SAMPLE_ASSET = {
    "inventory_id": "item-001",
    "item_name": "Laptop",
    "category": "Laptop",
    "asset_tag": "LAP-001",
    "barcode": "BAR-001",
    "serial_number": "SN-001",
    "status": "available",
    "checked_out_by": None,
    "checked_out_to": None,
    "expected_return_date": None,
    "checked_out_at": None,
    "checked_in_by": None,
    "checked_in_at": None,
    "condition": None,
    "checkin_notes": "",
}

CHECKED_OUT_ASSET = {
    **SAMPLE_ASSET,
    "status": "checked_out",
    "checked_out_by": "Admin User",
    "checked_out_to": "Faculty Member",
}

# ── Helpers ───────────────────────────────────────────────────────────────────

def _make_doc(doc_id: str, data: dict):
    doc = MagicMock()
    doc.id = doc_id
    doc.exists = True
    doc.to_dict.return_value = data
    doc.reference = MagicMock()
    return doc

def _missing_doc():
    doc = MagicMock()
    doc.exists = False
    return doc

# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture(autouse=True)
def mock_firebase_auth():
    def _verify(token, **kwargs):
        if "faculty" in token:
            return {"uid": MOCK_FACULTY_UID}
        if "frontdesk" in token:
            return {"uid": MOCK_FRONTDESK_UID}
        return {"uid": MOCK_ADMIN_UID}

    with patch("firebase_admin.auth.verify_id_token", side_effect=_verify):
        yield


@pytest.fixture()
def mock_db():
    with patch("app.routers.inventory.db") as db_mock, \
         patch("app.activity.db"):
        yield db_mock


# ═══════════════════════════════════════════════════════════════════════════════
# GET /api/inventory
# ═══════════════════════════════════════════════════════════════════════════════

class TestGetInventory:

    def test_admin_can_get_inventory(self, mock_db):
        item_doc = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.stream.return_value = iter([item_doc])

        # user lookup
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})

        resp = client.get("/api/inventory", headers={"Authorization": ADMIN_TOKEN})
        assert resp.status_code == 200
        data = resp.json()
        assert "data" in data
        assert len(data["data"]) == 1
        assert data["data"][0]["itemName"] == "Pens"

    def test_front_desk_can_get_inventory(self, mock_db):
        item_doc = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.stream.return_value = iter([item_doc])
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FRONTDESK_UID, {"role": "front_desk"})

        resp = client.get("/api/inventory", headers={"Authorization": FRONT_DESK_TOKEN})
        assert resp.status_code == 200

    def test_faculty_cannot_get_inventory(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})

        resp = client.get("/api/inventory", headers={"Authorization": FACULTY_TOKEN})
        assert resp.status_code == 403

    def test_get_inventory_requires_auth(self, mock_db):
        resp = client.get("/api/inventory")
        assert resp.status_code == 401

    def test_get_inventory_returns_empty_list(self, mock_db):
        mock_db.collection.return_value.stream.return_value = iter([])
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})

        resp = client.get("/api/inventory", headers={"Authorization": ADMIN_TOKEN})
        assert resp.status_code == 200
        assert resp.json()["data"] == []


# ═══════════════════════════════════════════════════════════════════════════════
# POST /api/inventory  (Create item)
# ═══════════════════════════════════════════════════════════════════════════════

class TestCreateInventoryItem:

    def test_admin_can_create_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
        mock_db.collection.return_value.document.return_value.id = "new-item-001"

        resp = client.post(
            "/api/inventory",
            json={"itemName": "Staplers", "category": "Office Supplies", "quantity": 10, "location": "Front Desk"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Item created successfully"

    def test_front_desk_can_create_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FRONTDESK_UID, {"role": "front_desk"})
        mock_db.collection.return_value.document.return_value.id = "new-item-002"

        resp = client.post(
            "/api/inventory",
            json={"itemName": "Markers", "category": "Office Supplies", "quantity": 5, "location": "Office"},
            headers={"Authorization": FRONT_DESK_TOKEN},
        )
        assert resp.status_code == 200

    def test_faculty_cannot_create_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})

        resp = client.post(
            "/api/inventory",
            json={"itemName": "Pens", "category": "Office Supplies", "quantity": 5, "location": "Office"},
            headers={"Authorization": FACULTY_TOKEN},
        )
        assert resp.status_code == 403

    def test_create_item_requires_auth(self, mock_db):
        resp = client.post(
            "/api/inventory",
            json={"itemName": "Pens", "category": "Office Supplies", "quantity": 5, "location": "Office"},
        )
        assert resp.status_code == 401

    def test_laptop_gets_asset_tracking_type(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
        mock_db.collection.return_value.document.return_value.id = "new-laptop-001"

        resp = client.post(
            "/api/inventory",
            json={"itemName": "Laptop", "category": "Laptop", "quantity": 3, "location": "Storage Room"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["data"]["tracking_type"] == "asset"

    def test_office_supply_gets_quantity_tracking_type(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"})
        mock_db.collection.return_value.document.return_value.id = "new-pens-001"

        resp = client.post(
            "/api/inventory",
            json={"itemName": "Pens", "category": "Office Supplies", "quantity": 50, "location": "Front Desk"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["data"]["tracking_type"] == "quantity"


# ═══════════════════════════════════════════════════════════════════════════════
# PATCH /api/inventory/{item_id}  (Update item)
# ═══════════════════════════════════════════════════════════════════════════════

class TestUpdateInventoryItem:

    def test_admin_can_update_item_name(self, mock_db):
        existing = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001",
            json={"itemName": "Blue Pens"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Item updated successfully"

    def test_update_returns_404_for_missing_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            _missing_doc(),
        ]

        resp = client.patch(
            "/api/inventory/nonexistent-id",
            json={"itemName": "Whatever"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 404

    def test_faculty_cannot_update_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})

        resp = client.patch(
            "/api/inventory/item-001",
            json={"itemName": "Blue Pens"},
            headers={"Authorization": FACULTY_TOKEN},
        )
        assert resp.status_code == 403

    def test_cannot_set_quantity_below_checked_out(self, mock_db):
        existing = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "quantity": 10,
            "total_quantity": 10,
            "available_quantity": 5,
            "checked_out_quantity": 5,
        })
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001",
            json={"quantity": 3},  # less than checked_out_quantity of 5
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 400

    def test_empty_update_returns_no_changes(self, mock_db):
        existing = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001",
            json={},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert "No changes" in resp.json()["message"]


# ═══════════════════════════════════════════════════════════════════════════════
# DELETE /api/inventory/{item_id}
# ═══════════════════════════════════════════════════════════════════════════════

class TestDeleteInventoryItem:

    def test_admin_can_delete_item(self, mock_db):
        existing = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.where.return_value.stream.return_value = iter([])

        resp = client.delete(
            "/api/inventory/item-001",
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Item deleted successfully"

    def test_delete_returns_404_for_missing_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            _missing_doc(),
        ]

        resp = client.delete(
            "/api/inventory/nonexistent-id",
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 404

    def test_faculty_cannot_delete_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})

        resp = client.delete(
            "/api/inventory/item-001",
            headers={"Authorization": FACULTY_TOKEN},
        )
        assert resp.status_code == 403

    def test_cannot_delete_item_while_checked_out(self, mock_db):
        checked_out_item = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "checked_out_quantity": 3,
        })
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            checked_out_item,
        ]

        resp = client.delete(
            "/api/inventory/item-001",
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 400
        assert "checked out" in resp.json()["detail"].lower()

    def test_delete_requires_auth(self, mock_db):
        resp = client.delete("/api/inventory/item-001")
        assert resp.status_code == 401


# ═══════════════════════════════════════════════════════════════════════════════
# PATCH /api/inventory/{item_id}/checkout  (Quantity checkout)
# ═══════════════════════════════════════════════════════════════════════════════

class TestCheckoutInventoryItem:

    def test_admin_can_checkout_item(self, mock_db):
        existing = _make_doc("item-001", SAMPLE_ITEM)
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.document.return_value.id = "history-001"

        resp = client.patch(
            "/api/inventory/item-001/checkout",
            json={"quantity": 2, "checkedOutBy": "Admin", "checkedOutTo": "Faculty A"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Checkout successful"

    def test_cannot_checkout_more_than_available(self, mock_db):
        existing = _make_doc("item-001", {**SAMPLE_ITEM, "available_quantity": 3})
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001/checkout",
            json={"quantity": 10, "checkedOutBy": "Admin", "checkedOutTo": "Faculty A"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 400
        assert "available" in resp.json()["detail"].lower()

    def test_checkout_updates_available_quantity(self, mock_db):
        existing = _make_doc("item-001", {**SAMPLE_ITEM, "available_quantity": 20, "checked_out_quantity": 0})
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.document.return_value.id = "history-002"

        resp = client.patch(
            "/api/inventory/item-001/checkout",
            json={"quantity": 5, "checkedOutBy": "Admin", "checkedOutTo": "Faculty B"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["available_quantity"] == 15
        assert data["checked_out_quantity"] == 5

    def test_cannot_checkout_asset_tracked_item_via_quantity_endpoint(self, mock_db):
        existing = _make_doc("item-001", SAMPLE_LAPTOP_ITEM)
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001/checkout",
            json={"quantity": 1, "checkedOutBy": "Admin", "checkedOutTo": "Faculty A"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 400
        assert "asset" in resp.json()["detail"].lower()

    def test_faculty_cannot_checkout_item(self, mock_db):
        mock_db.collection.return_value.document.return_value.get.return_value = \
            _make_doc(MOCK_FACULTY_UID, {"role": "faculty"})

        resp = client.patch(
            "/api/inventory/item-001/checkout",
            json={"quantity": 1, "checkedOutBy": "Faculty", "checkedOutTo": "Someone"},
            headers={"Authorization": FACULTY_TOKEN},
        )
        assert resp.status_code == 403


# ═══════════════════════════════════════════════════════════════════════════════
# PATCH /api/inventory/{item_id}/checkin  (Quantity checkin)
# ═══════════════════════════════════════════════════════════════════════════════

class TestCheckinInventoryItem:

    def test_admin_can_checkin_item(self, mock_db):
        existing = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "available_quantity": 15,
            "checked_out_quantity": 5,
        })
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.where.return_value.where.return_value.limit.return_value.stream.return_value = iter([])

        resp = client.patch(
            "/api/inventory/item-001/checkin",
            json={"quantity": 2, "checkedInBy": "Admin", "returnedBy": "Faculty A"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Check-in successful"

    def test_cannot_checkin_more_than_checked_out(self, mock_db):
        existing = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "available_quantity": 18,
            "checked_out_quantity": 2,
        })
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]

        resp = client.patch(
            "/api/inventory/item-001/checkin",
            json={"quantity": 5, "checkedInBy": "Admin", "returnedBy": "Faculty A"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 400
        assert "checked out" in resp.json()["detail"].lower()

    def test_checkin_updates_quantities_correctly(self, mock_db):
        existing = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "available_quantity": 10,
            "checked_out_quantity": 10,
        })
        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.where.return_value.where.return_value.limit.return_value.stream.return_value = iter([])

        resp = client.patch(
            "/api/inventory/item-001/checkin",
            json={"quantity": 3, "checkedInBy": "Admin", "returnedBy": "Faculty B"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        data = resp.json()["data"]
        assert data["available_quantity"] == 13
        assert data["checked_out_quantity"] == 7

    def test_checkin_logs_to_checkout_history(self, mock_db):
        existing = _make_doc("item-001", {
            **SAMPLE_ITEM,
            "available_quantity": 15,
            "checked_out_quantity": 5,
        })
        history_doc = _make_doc("history-001", {"checkedIn": False, "item_id": "item-001"})

        mock_db.collection.return_value.document.return_value.get.side_effect = [
            _make_doc(MOCK_ADMIN_UID, {"role": "admin"}),
            existing,
        ]
        mock_db.collection.return_value.where.return_value.where.return_value.limit.return_value.stream.return_value = iter([history_doc])

        resp = client.patch(
            "/api/inventory/item-001/checkin",
            json={"quantity": 1, "checkedInBy": "Admin", "returnedBy": "Faculty C"},
            headers={"Authorization": ADMIN_TOKEN},
        )
        assert resp.status_code == 200
        # history doc should have been updated to checkedIn=True
        history_doc.reference.update.assert_called_once()
        update_args = history_doc.reference.update.call_args[0][0]
        assert update_args["checkedIn"] is True