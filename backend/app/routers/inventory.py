from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Header, Request
from firebase_admin import auth as firebase_auth
from app.activity import log_activity
from app.firebase import get_firestore_client
from app.schemas.inventory import (
    InventoryItemCreate,
    InventoryItemUpdate,
    CheckoutRequest,
    CheckinRequest,
    DeviceAssetCreate,
    AssetCheckoutRequest,
    AssetCheckinRequest,
)

router = APIRouter(prefix="/api/inventory", tags=["Inventory"])
db = get_firestore_client()

ASSET_TRACKED_CATEGORIES = {"Laptop", "iPad"}
ALLOWED_ROLES = {"superuser", "admin", "front_desk"}


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def tracking_type_for_category(category: str) -> str:
    return "asset" if category in ASSET_TRACKED_CATEGORIES else "quantity"


def get_current_user(authorization: Optional[str] = None):
    """
    Expects an Authorization header from the React frontend:
    Returns the decoded Firebase token.
    """
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header missing.")
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid authorization header format.")

    token = authorization.split("Bearer ")[1]
    try:
        decoded_token = firebase_auth.verify_id_token(token)
        return decoded_token
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")


def _get_user_role(uid: str) -> str:
    """Look up a user's role from the users collection."""
    user_doc = db.collection("users").document(uid).get()
    if user_doc.exists:
        return (user_doc.to_dict() or {}).get("role", "")
    return ""


def require_inventory_access(authorization: Optional[str]):
    user = get_current_user(authorization)
    role = _get_user_role(user["uid"])

    if role not in ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Forbidden")

    return user, role


def actor_name_from_user(user: dict) -> str:
    return (
        user.get("name")
        or user.get("display_name")
        or user.get("email")
        or user.get("uid")
        or "Unknown User"
    )


def optional_payload_value(payload, *field_names, default=""):
    """Safely read optional fields without breaking older schema versions."""
    for field_name in field_names:
        value = getattr(payload, field_name, None)
        if value is not None:
            return value
    return default


def normalize_text(value, default="") -> str:
    if value is None:
        return default
    return str(value).strip()


@router.get("")
async def get_inventory(authorization: Optional[str] = Header(default=None)):
    require_inventory_access(authorization)

    try:
        docs = db.collection("inventory").stream()
        items = []

        for doc in docs:
            raw = doc.to_dict() or {}

            quantity = int(raw.get("quantity", raw.get("total_quantity", 0)))
            checked_out = int(raw.get("checked_out_quantity", 0))
            available = int(raw.get("available_quantity", max(quantity - checked_out, 0)))

            items.append({
                "id": doc.id,
                "itemName": raw.get("itemName") or raw.get("name") or "Unnamed Item",
                "category": raw.get("category", "Miscellaneous"),
                "quantity": quantity,
                "total_quantity": int(raw.get("total_quantity", quantity)),
                "available_quantity": available,
                "checked_out_quantity": checked_out,
                "location": raw.get("location", "Unknown"),
                "tracking_type": raw.get("tracking_type") or tracking_type_for_category(raw.get("category", "")),
                "status": raw.get("status"),
                "expected_return_date": raw.get("expected_return_date"),
                "last_checked_out_by": raw.get("last_checked_out_by"),
                "last_checked_out_to": raw.get("last_checked_out_to"),
                "last_checked_in_by": raw.get("last_checked_in_by"),
                "last_return_condition": raw.get("last_return_condition"),
                "last_checkin_notes": raw.get("last_checkin_notes"),
            })

        return {"data": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load inventory: {str(e)}")


@router.post("")
async def create_inventory_item(
    payload: InventoryItemCreate,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        tracking_type = tracking_type_for_category(payload.category)

        item_data = {
            "itemName": payload.itemName.strip(),
            "category": payload.category.strip(),
            "quantity": payload.quantity,
            "total_quantity": payload.quantity,
            "available_quantity": payload.quantity,
            "checked_out_quantity": 0,
            "location": payload.location.strip(),
            "tracking_type": tracking_type,
            "created_at": utc_now_iso(),
        }

        doc_ref = db.collection("inventory").document()
        doc_ref.set(item_data)

        log_activity(
            "inventory_item_created",
            target_uid=doc_ref.id,
            target_name=payload.itemName.strip(),
            details=(
                f'category: {payload.category.strip()}, '
                f'location: {payload.location.strip()}, '
                f'quantity: {payload.quantity}, '
                f'tracking_type: {tracking_type}'
            ),
            actor_uid=user["uid"],
        )

        return {"message": "Item created successfully", "id": doc_ref.id, "data": item_data}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add item: {str(e)}")


@router.get("/assets")
async def get_device_assets(authorization: Optional[str] = Header(default=None)):
    require_inventory_access(authorization)

    try:
        docs = db.collection("device_assets").stream()
        assets = []

        for doc in docs:
            row = doc.to_dict() or {}
            row["id"] = doc.id
            assets.append(row)

        return {"data": assets}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load assets: {str(e)}")


@router.post("/assets")
async def create_device_asset(
    payload: DeviceAssetCreate,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        item_ref = db.collection("inventory").document(payload.inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict() or {}

        if item.get("tracking_type") != "asset":
            raise HTTPException(status_code=400, detail="Only Laptop and iPad items can have asset tags")

        existing_tag = list(
            db.collection("device_assets")
            .where("asset_tag", "==", payload.asset_tag.strip())
            .limit(1)
            .stream()
        )
        if existing_tag:
            raise HTTPException(status_code=400, detail="Asset tag already exists")

        existing_barcode = list(
            db.collection("device_assets")
            .where("barcode", "==", payload.barcode.strip())
            .limit(1)
            .stream()
        )
        if existing_barcode:
            raise HTTPException(status_code=400, detail="Barcode already exists")

        asset_ref = db.collection("device_assets").document()
        asset_ref.set({
            "inventory_id": payload.inventory_id,
            "item_name": item.get("itemName", "Unknown Item"),
            "category": item.get("category", "Unknown"),
            "asset_tag": payload.asset_tag.strip(),
            "barcode": payload.barcode.strip(),
            "serial_number": payload.serial_number.strip() if payload.serial_number else "",
            "notes": payload.notes.strip() if payload.notes else "",
            "status": "available",
            "checked_out_by": None,
            "checked_out_to": None,
            "expected_return_date": None,
            "checked_out_at": None,
            "checked_in_by": None,
            "checked_in_at": None,
            "condition": None,
            "checkin_notes": "",
            "created_at": utc_now_iso(),
        })

        log_activity(
            "inventory_asset_created",
            target_uid=asset_ref.id,
            target_name=payload.asset_tag.strip(),
            details=(
                f'item: {item.get("itemName", "Unknown Item")}, '
                f'category: {item.get("category", "Unknown")}, '
                f'barcode: {payload.barcode.strip()}'
            ),
            actor_uid=user["uid"],
        )

        return {"message": "Asset created successfully", "id": asset_ref.id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create asset: {str(e)}")


@router.patch("/assets/checkout")
async def checkout_asset(
    payload: AssetCheckoutRequest,
    request: Request,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        asset_docs = list(
            db.collection("device_assets")
            .where("asset_tag", "==", payload.asset_tag)
            .limit(1)
            .stream()
        )

        if not asset_docs:
            raise HTTPException(status_code=404, detail="Asset not found")

        asset_doc = asset_docs[0]
        asset = asset_doc.to_dict() or {}

        if asset.get("status") == "checked_out":
            raise HTTPException(status_code=400, detail="Asset is already checked out")

        inventory_id = asset.get("inventory_id")
        item_ref = db.collection("inventory").document(inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict() or {}
        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        if available <= 0:
            raise HTTPException(status_code=400, detail="No available stock left")

        request_body = await request.json()
        checkout_time = utc_now_iso()
        checked_out_by = normalize_text(payload.checked_out_by, "Unknown")
        checked_out_to = normalize_text(payload.checked_out_to, "Unknown")
        expected_return_date = normalize_text(payload.expected_return_date)
        checkout_notes = normalize_text(request_body.get("notes") or request_body.get("comments") or optional_payload_value(payload, "notes", "comments"))

        asset_doc.reference.update({
            "status": "checked_out",
            "checked_out_by": checked_out_by,
            "checked_out_to": checked_out_to,
            "expected_return_date": expected_return_date,
            "checkout_notes": checkout_notes,
            "checked_out_at": checkout_time,
            "notes": payload.notes or "",
            "checked_in_by": None,
            "checked_in_at": None,
            "condition": None,
            "checkin_notes": "",
        })

        item_ref.update({
            "available_quantity": available - 1,
            "checked_out_quantity": checked_out + 1,
            "last_checked_out_by": checked_out_by,
            "last_checked_out_to": checked_out_to,
            "expected_return_date": expected_return_date,
            "last_checkout_notes": checkout_notes,
            "last_checked_out_at": checkout_time,
        })

        history_ref = db.collection("inventory_checkout_history").document()
        history_ref.set({
            "item_id": inventory_id,
            "itemName": item.get("itemName", "Unknown Item"),
            "quantity": 1,
            "checkedOutBy": checked_out_by,
            "checkedOutTo": checked_out_to,
            "assetTag": payload.asset_tag,
            "checkoutType": "asset",
            "expectedReturnDate": expected_return_date,
            "checkedIn": False,
            "notes": checkout_notes,
            "timestamp": checkout_time,
        })

        log_activity(
            "inventory_asset_checked_out",
            target_uid=asset_doc.id,
            target_name=payload.asset_tag,
            details=(
                f'item: {item.get("itemName", "Unknown Item")}, '
                f'checked_out_by: {payload.checked_out_by}, '
                f'checked_out_to: {payload.checked_out_to}, '
                f'expected_return_date: {payload.expected_return_date or ""}'
            ),
            actor_uid=user["uid"],
        )

        return {"message": "Asset checked out successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Asset checkout failed: {str(e)}")


@router.patch("/assets/checkin")
async def checkin_asset(
    payload: AssetCheckinRequest,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        asset_docs = list(
            db.collection("device_assets")
            .where("asset_tag", "==", payload.asset_tag)
            .limit(1)
            .stream()
        )

        if not asset_docs:
            raise HTTPException(status_code=404, detail="Asset not found")

        asset_doc = asset_docs[0]
        asset = asset_doc.to_dict() or {}

        if asset.get("status") != "checked_out":
            raise HTTPException(status_code=400, detail="Asset is not currently checked out")

        inventory_id = asset.get("inventory_id")
        item_ref = db.collection("inventory").document(inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict() or {}
        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        checkin_time = utc_now_iso()
        checked_in_by = normalize_text(payload.checked_in_by, "Unknown")
        return_condition = normalize_text(payload.condition)
        checkin_notes = normalize_text(payload.notes)

        asset_doc.reference.update({
            "status": "available",
            "checked_in_by": checked_in_by,
            "checked_in_at": checkin_time,
            "condition": return_condition,
            "checkin_notes": checkin_notes,
            "checked_out_by": None,
            "checked_out_to": None,
            "expected_return_date": None,
            "checked_out_at": None,
        })

        item_ref.update({
            "available_quantity": available + 1,
            "checked_out_quantity": max(checked_out - 1, 0),
            "last_checked_in_by": checked_in_by,
            "last_checked_in_at": checkin_time,
            "last_return_condition": return_condition,
            "last_checkin_notes": checkin_notes,
            "last_returned_by": returned_by,
        })

        checkout_history_docs = list(
            db.collection("inventory_checkout_history")
            .where("assetTag", "==", payload.asset_tag)
            .where("checkedIn", "==", False)
            .limit(1)
            .stream()
        )

        for history_doc in checkout_history_docs:
            history_doc.reference.update({
                "checkedIn": True,
                "checkedInBy": checked_in_by,
                "checkedInAt": checkin_time,
                "condition": return_condition,
                "checkinNotes": checkin_notes,
            })

        log_activity(
            "inventory_asset_checked_in",
            target_uid=asset_doc.id,
            target_name=payload.asset_tag,
            details=(
                f'item: {item.get("itemName", "Unknown Item")}, '
                f'checked_in_by: {payload.checked_in_by}, '
                f'condition: {payload.condition or ""}'
            ),
            actor_uid=user["uid"],
        )

        return {"message": "Asset checked in successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Asset check-in failed: {str(e)}")


@router.get("/checkout-history")
async def get_checkout_history(authorization: Optional[str] = Header(default=None)):
    require_inventory_access(authorization)

    try:
        docs = db.collection("inventory_checkout_history").order_by("timestamp", direction="DESCENDING").stream()
        history = []

        for doc in docs:
            row = doc.to_dict() or {}
            row["id"] = doc.id
            history.append(row)

        return {"data": history}
    except Exception:
        docs = db.collection("inventory_checkout_history").stream()
        history = []

        for doc in docs:
            row = doc.to_dict() or {}
            row["id"] = doc.id
            history.append(row)

        history.sort(key=lambda x: str(x.get("timestamp", "")), reverse=True)
        return {"data": history}


@router.delete("/assets/{asset_id}")
async def delete_device_asset(asset_id: str, authorization: Optional[str] = Header(default=None)):
    user, _ = require_inventory_access(authorization)

    try:
        asset_ref = db.collection("device_assets").document(asset_id)
        asset_doc = asset_ref.get()

        if not asset_doc.exists:
            raise HTTPException(status_code=404, detail="Asset not found")

        asset = asset_doc.to_dict() or {}

        if asset.get("status") == "checked_out":
            raise HTTPException(status_code=400, detail="Cannot delete asset while it is checked out")

        asset_ref.delete()

        log_activity(
            "inventory_asset_deleted",
            target_uid=asset_id,
            target_name=asset.get("asset_tag", asset_id),
            details=f'item: {asset.get("item_name", "Unknown Item")}',
            actor_uid=user["uid"],
        )

        return {"message": "Asset deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete asset: {str(e)}")


@router.patch("/{item_id}")
async def update_inventory_item(
    item_id: str,
    payload: InventoryItemUpdate,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        current = item_doc.to_dict() or {}
        update_data = {}
        change_details = []

        if payload.itemName is not None:
            new_name = payload.itemName.strip()
            if new_name != current.get("itemName", ""):
                update_data["itemName"] = new_name
                change_details.append(f'itemName: "{current.get("itemName", "")}" -> "{new_name}"')

        if payload.category is not None:
            new_category = payload.category.strip()
            new_tracking_type = tracking_type_for_category(new_category)
            if new_category != current.get("category", ""):
                update_data["category"] = new_category
                update_data["tracking_type"] = new_tracking_type
                change_details.append(f'category: "{current.get("category", "")}" -> "{new_category}"')
                change_details.append(
                    f'tracking_type: "{current.get("tracking_type", "")}" -> "{new_tracking_type}"'
                )

        if payload.location is not None:
            new_location = payload.location.strip()
            if new_location != current.get("location", ""):
                update_data["location"] = new_location
                change_details.append(f'location: "{current.get("location", "")}" -> "{new_location}"')

        if payload.quantity is not None:
            checked_out = int(current.get("checked_out_quantity", 0))
            if payload.quantity < checked_out:
                raise HTTPException(
                    status_code=400,
                    detail="Quantity cannot be less than checked out quantity"
                )

            old_quantity = int(current.get("quantity", current.get("total_quantity", 0)))
            old_available = int(current.get("available_quantity", max(old_quantity - checked_out, 0)))
            new_available = payload.quantity - checked_out

            if payload.quantity != old_quantity:
                update_data["quantity"] = payload.quantity
                update_data["total_quantity"] = payload.quantity
                update_data["available_quantity"] = new_available
                change_details.append(f'quantity: "{old_quantity}" -> "{payload.quantity}"')
                change_details.append(f'available_quantity: "{old_available}" -> "{new_available}"')

        if not update_data:
            return {"message": "No changes were provided"}

        item_ref.update(update_data)

        log_activity(
            "inventory_item_updated",
            target_uid=item_id,
            target_name=update_data.get("itemName") or current.get("itemName") or item_id,
            details="; ".join(change_details),
            actor_uid=user["uid"],
        )

        return {"message": "Item updated successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update item: {str(e)}")


@router.delete("/{item_id}")
async def delete_inventory_item(item_id: str, authorization: Optional[str] = Header(default=None)):
    user, _ = require_inventory_access(authorization)

    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        item = item_doc.to_dict() or {}
        item_name = item.get("itemName", "Unknown Item")
        checked_out = int(item.get("checked_out_quantity", 0))

        if checked_out > 0:
            raise HTTPException(
                status_code=400,
                detail="Cannot delete item while it is checked out"
            )

        asset_docs = db.collection("device_assets").where("inventory_id", "==", item_id).stream()
        deleted_assets = 0
        for asset_doc in asset_docs:
            asset = asset_doc.to_dict() or {}
            if asset.get("status") == "checked_out":
                raise HTTPException(
                    status_code=400,
                    detail="Cannot delete item while one or more assets are checked out"
                )

            asset_doc.reference.delete()
            deleted_assets += 1

        item_ref.delete()

        log_activity(
            "inventory_item_deleted",
            target_uid=item_id,
            target_name=item_name,
            details=f"deleted_assets: {deleted_assets}",
            actor_uid=user["uid"],
        )

        return {"message": "Item deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete item: {str(e)}")


@router.patch("/{item_id}/checkout")
async def checkout_inventory_item(
    item_id: str,
    payload: CheckoutRequest,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        item = item_doc.to_dict() or {}

        if item.get("tracking_type") == "asset":
            raise HTTPException(status_code=400, detail="Use asset checkout for Laptop and iPad items")

        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))
        total = int(item.get("total_quantity", item.get("quantity", 0)))

        if payload.quantity > available:
            raise HTTPException(status_code=400, detail="Cannot checkout more than available stock")

        new_available = available - payload.quantity
        new_checked_out = checked_out + payload.quantity

        checkout_time = utc_now_iso()
        checked_out_by = normalize_text(payload.checkedOutBy, "Unknown")
        checked_out_to = normalize_text(payload.checkedOutTo, "Unknown")
        expected_return_date = normalize_text(payload.expectedReturnDate)
        checkout_notes = normalize_text(payload.notes)

        item_ref.update({
            "available_quantity": new_available,
            "checked_out_quantity": new_checked_out,
            "quantity": total,
            "last_checked_out_by": checked_out_by,
            "last_checked_out_to": checked_out_to,
            "expected_return_date": expected_return_date,
            "last_checkout_notes": checkout_notes,
            "last_checked_out_at": checkout_time,
        })

        history_ref = db.collection("inventory_checkout_history").document()
        history_ref.set({
            "item_id": item_id,
            "itemName": item.get("itemName", "Unknown Item"),
            "quantity": payload.quantity,
            "checkedOutBy": checked_out_by,
            "checkedOutTo": checked_out_to,
            "expectedReturnDate": expected_return_date,
            "checkoutType": "quantity",
            "checkedIn": False,
            "notes": checkout_notes,
            "timestamp": checkout_time,
        })

        log_activity(
            "inventory_quantity_checked_out",
            target_uid=item_id,
            target_name=item.get("itemName", "Unknown Item"),
            details=(
                f'quantity: {payload.quantity}, '
                f'checkedOutBy: {payload.checkedOutBy}, '
                f'checkedOutTo: {payload.checkedOutTo}, '
                f'expectedReturnDate: {payload.expectedReturnDate or ""}, '
                f'available: {available} -> {new_available}, '
                f'checked_out: {checked_out} -> {new_checked_out}'
            ),
            actor_uid=user["uid"],
        )

        return {
            "message": "Checkout successful",
            "data": {
                "available_quantity": new_available,
                "checked_out_quantity": new_checked_out,
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Checkout failed: {str(e)}")


@router.patch("/{item_id}/checkin")
async def checkin_inventory_item(
    item_id: str,
    payload: CheckinRequest,
    request: Request,
    authorization: Optional[str] = Header(default=None),
):
    user, _ = require_inventory_access(authorization)

    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        item = item_doc.to_dict() or {}

        if item.get("tracking_type") == "asset":
            raise HTTPException(status_code=400, detail="Use asset check-in for Laptop and iPad items")

        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        if payload.quantity > checked_out:
            raise HTTPException(status_code=400, detail="Cannot check in more than checked out")

        request_body = await request.json()
        returned_by = normalize_text(request_body.get("returnedBy") or optional_payload_value(payload, "returnedBy"))

        new_available = available + payload.quantity
        new_checked_out = checked_out - payload.quantity

        checkin_time = utc_now_iso()
        checked_in_by = normalize_text(payload.checkedInBy, "Unknown")
        return_condition = normalize_text(payload.condition)
        checkin_notes = normalize_text(payload.notes)

        item_ref.update({
            "available_quantity": new_available,
            "checked_out_quantity": new_checked_out,
            "last_checked_in_by": checked_in_by,
            "last_checked_in_at": checkin_time,
            "last_return_condition": return_condition,
            "last_checkin_notes": checkin_notes,
            "last_returned_by": returned_by,
        })

        checkout_history_docs = list(
            db.collection("inventory_checkout_history")
            .where("item_id", "==", item_id)
            .where("checkedIn", "==", False)
            .limit(1)
            .stream()
        )

        for history_doc in checkout_history_docs:
            history_doc.reference.update({
                "checkedIn": True,
                "checkedInBy": checked_in_by,
                "returnedBy": returned_by,
                "checkedInAt": checkin_time,
                "condition": return_condition,
                "checkinNotes": checkin_notes,
            })

        log_activity(
            "inventory_quantity_checked_in",
            target_uid=item_id,
            target_name=item.get("itemName", "Unknown Item"),
            details=(
                f'quantity: {payload.quantity}, '
                f'checkedInBy: {payload.checkedInBy}, '
                f'condition: {payload.condition or ""}, '
                f'available: {available} -> {new_available}, '
                f'checked_out: {checked_out} -> {new_checked_out}'
            ),
            actor_uid=user["uid"],
        )

        return {
            "message": "Check-in successful",
            "data": {
                "available_quantity": new_available,
                "checked_out_quantity": new_checked_out,
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Check-in failed: {str(e)}")