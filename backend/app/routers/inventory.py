from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException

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


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def tracking_type_for_category(category: str) -> str:
    return "asset" if category in ASSET_TRACKED_CATEGORIES else "quantity"


@router.get("")
async def get_inventory():
    try:
        docs = db.collection("inventory").stream()
        items = []

        for doc in docs:
            raw = doc.to_dict()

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
            })

        return {"data": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load inventory: {str(e)}")


@router.post("")
async def create_inventory_item(payload: InventoryItemCreate):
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

        return {"message": "Item created successfully", "id": doc_ref.id, "data": item_data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add item: {str(e)}")


# =========================
# ASSET ROUTES
# IMPORTANT: these must come before /{item_id}/...
# =========================

@router.get("/assets")
async def get_device_assets():
    try:
        docs = db.collection("device_assets").stream()
        assets = []

        for doc in docs:
            row = doc.to_dict()
            row["id"] = doc.id
            assets.append(row)

        return {"data": assets}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load assets: {str(e)}")


@router.post("/assets")
async def create_device_asset(payload: DeviceAssetCreate):
    try:
        item_ref = db.collection("inventory").document(payload.inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict()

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
            "checked_out_at": None,
            "checked_in_by": None,
            "checked_in_at": None,
            "created_at": utc_now_iso(),
        })

        return {"message": "Asset created successfully", "id": asset_ref.id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to create asset: {str(e)}")


@router.patch("/assets/checkout")
async def checkout_asset(payload: AssetCheckoutRequest):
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
        asset = asset_doc.to_dict()

        if asset.get("status") == "checked_out":
            raise HTTPException(status_code=400, detail="Asset is already checked out")

        inventory_id = asset.get("inventory_id")
        item_ref = db.collection("inventory").document(inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict()
        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        if available <= 0:
            raise HTTPException(status_code=400, detail="No available stock left")

        asset_doc.reference.update({
            "status": "checked_out",
            "checked_out_by": payload.checked_out_by,
            "checked_out_at": utc_now_iso(),
            "checked_in_by": None,
            "checked_in_at": None,
        })

        item_ref.update({
            "available_quantity": available - 1,
            "checked_out_quantity": checked_out + 1,
        })

        return {"message": "Asset checked out successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Asset checkout failed: {str(e)}")


@router.patch("/assets/checkin")
async def checkin_asset(payload: AssetCheckinRequest):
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
        asset = asset_doc.to_dict()

        if asset.get("status") != "checked_out":
            raise HTTPException(status_code=400, detail="Asset is not currently checked out")

        inventory_id = asset.get("inventory_id")
        item_ref = db.collection("inventory").document(inventory_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Parent inventory item not found")

        item = item_doc.to_dict()
        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        asset_doc.reference.update({
            "status": "available",
            "checked_in_by": payload.checked_in_by,
            "checked_in_at": utc_now_iso(),
            "checked_out_by": None,
            "checked_out_at": None,
        })

        item_ref.update({
            "available_quantity": available + 1,
            "checked_out_quantity": max(checked_out - 1, 0),
        })

        return {"message": "Asset checked in successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Asset check-in failed: {str(e)}")


@router.get("/checkout-history")
async def get_checkout_history():
    try:
        docs = db.collection("inventory_checkout_history").order_by("timestamp", direction="DESCENDING").stream()
        history = []

        for doc in docs:
            row = doc.to_dict()
            row["id"] = doc.id
            history.append(row)

        return {"data": history}
    except Exception:
        docs = db.collection("inventory_checkout_history").stream()
        history = []

        for doc in docs:
            row = doc.to_dict()
            row["id"] = doc.id
            history.append(row)

        history.sort(key=lambda x: str(x.get("timestamp", "")), reverse=True)
        return {"data": history}


@router.patch("/{item_id}")
async def update_inventory_item(item_id: str, payload: InventoryItemUpdate):
    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        current = item_doc.to_dict()
        update_data = {}

        if payload.itemName is not None:
            update_data["itemName"] = payload.itemName.strip()

        if payload.category is not None:
            update_data["category"] = payload.category.strip()
            update_data["tracking_type"] = tracking_type_for_category(payload.category.strip())

        if payload.location is not None:
            update_data["location"] = payload.location.strip()

        if payload.quantity is not None:
            checked_out = int(current.get("checked_out_quantity", 0))
            if payload.quantity < checked_out:
                raise HTTPException(
                    status_code=400,
                    detail="Quantity cannot be less than checked out quantity"
                )

            update_data["quantity"] = payload.quantity
            update_data["total_quantity"] = payload.quantity
            update_data["available_quantity"] = payload.quantity - checked_out

        if not update_data:
            return {"message": "No changes were provided"}

        item_ref.update(update_data)

        return {"message": "Item updated successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update item: {str(e)}")


@router.delete("/{item_id}")
async def delete_inventory_item(item_id: str):
    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        asset_docs = db.collection("device_assets").where("inventory_id", "==", item_id).stream()
        for asset_doc in asset_docs:
            asset_doc.reference.delete()

        item_ref.delete()
        return {"message": "Item deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete item: {str(e)}")


@router.patch("/{item_id}/checkout")
async def checkout_inventory_item(item_id: str, payload: CheckoutRequest):
    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        item = item_doc.to_dict()

        if item.get("tracking_type") == "asset":
            raise HTTPException(status_code=400, detail="Use asset checkout for Laptop and iPad items")

        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))
        total = int(item.get("total_quantity", item.get("quantity", 0)))

        if payload.quantity > available:
            raise HTTPException(status_code=400, detail="Cannot checkout more than available stock")

        new_available = available - payload.quantity
        new_checked_out = checked_out + payload.quantity

        item_ref.update({
            "available_quantity": new_available,
            "checked_out_quantity": new_checked_out,
            "quantity": total,
            "last_checked_out_by": payload.checkedOutBy,
            "last_checked_out_at": utc_now_iso(),
        })

        history_ref = db.collection("inventory_checkout_history").document()
        history_ref.set({
            "item_id": item_id,
            "itemName": item.get("itemName", "Unknown Item"),
            "quantity": payload.quantity,
            "checkedOutBy": payload.checkedOutBy,
            "notes": payload.notes or "",
            "timestamp": utc_now_iso(),
        })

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
async def checkin_inventory_item(item_id: str, payload: CheckinRequest):
    try:
        item_ref = db.collection("inventory").document(item_id)
        item_doc = item_ref.get()

        if not item_doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        item = item_doc.to_dict()

        if item.get("tracking_type") == "asset":
            raise HTTPException(status_code=400, detail="Use asset check-in for Laptop and iPad items")

        available = int(item.get("available_quantity", item.get("quantity", 0)))
        checked_out = int(item.get("checked_out_quantity", 0))

        if payload.quantity > checked_out:
            raise HTTPException(status_code=400, detail="Cannot check in more than checked out")

        new_available = available + payload.quantity
        new_checked_out = checked_out - payload.quantity

        item_ref.update({
            "available_quantity": new_available,
            "checked_out_quantity": new_checked_out,
            "last_checked_in_by": payload.checkedInBy,
            "last_checked_in_at": utc_now_iso(),
        })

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