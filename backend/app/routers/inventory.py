# inventory.py
from fastapi import APIRouter, HTTPException, Depends, status
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime, timezone
from app.firebase import get_firestore_client
from app.routers.requests import get_current_user

router = APIRouter(prefix="/api", tags=["inventory"])

ALLOWED_CATEGORIES = [
    "Office Supplies",
    "Electronics",
    "Furniture",
    "Cleaning",
    "Miscellaneous",
]

ALLOWED_LOCATIONS = [
    "Front Desk",
    "Storage Room",
    "Office",
    "Lab",
    "Back Room",
]


def require_roles(allowed_roles: list[str]):
    def checker(user=Depends(get_current_user)):
        uid = user.get("uid")

        if not uid:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token payload",
            )

        db = get_firestore_client()
        user_doc = db.collection("users").document(uid).get()

        if not user_doc.exists:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User not found",
            )

        role = (user_doc.to_dict() or {}).get("role")

        if role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden",
            )

        return user

    return checker


def compute_status(quantity: int) -> str:
    if quantity <= 0:
        return "Out of Stock"
    if quantity <= 5:
        return "Low Stock"
    return "In Stock"


class InventoryItemCreate(BaseModel):
    itemName: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    quantity: int = Field(..., ge=0)
    location: str = Field(..., min_length=1)


class InventoryItemUpdate(BaseModel):
    itemName: Optional[str] = Field(default=None, min_length=1)
    category: Optional[str] = Field(default=None, min_length=1)
    quantity: Optional[int] = Field(default=None, ge=0)
    status: Optional[str] = None
    location: Optional[str] = Field(default=None, min_length=1)


class InventoryCheckoutRequest(BaseModel):
    quantity: int = Field(..., gt=0)
    checkedOutBy: str = Field(..., min_length=1)
    notes: Optional[str] = None


@router.get("/inventory")
def get_inventory(user=Depends(require_roles(["admin", "front_desk"]))):
    try:
        db = get_firestore_client()
        docs = db.collection("inventory").stream()

        inventory_list = []
        for doc in docs:
            item = doc.to_dict() or {}
            item["id"] = doc.id
            item["status"] = compute_status(int(item.get("quantity", 0)))
            inventory_list.append(item)

        return {"status": "success", "data": inventory_list}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch inventory: {str(e)}",
        )


@router.get("/inventory/checkout-history")
def get_checkout_history(user=Depends(require_roles(["admin", "front_desk"]))):
    try:
        db = get_firestore_client()
        docs = db.collection("inventory_checkout_history").stream()

        history = []
        for doc in docs:
            entry = doc.to_dict() or {}
            entry["id"] = doc.id
            history.append(entry)

        history.sort(
            key=lambda x: x.get("timestamp", ""),
            reverse=True,
        )

        return {"status": "success", "data": history[:25]}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to fetch checkout history: {str(e)}",
        )


@router.post("/inventory", status_code=status.HTTP_201_CREATED)
def add_inventory_item(
    item: InventoryItemCreate,
    user=Depends(require_roles(["admin", "front_desk"]))
):
    try:
        db = get_firestore_client()

        clean_category = item.category.strip()
        if clean_category not in ALLOWED_CATEGORIES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid category selected",
            )

        clean_location = item.location.strip()
        if clean_location not in ALLOWED_LOCATIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid location selected",
            )

        new_item = {
            "itemName": item.itemName.strip(),
            "category": clean_category,
            "quantity": item.quantity,
            "status": compute_status(item.quantity),
            "location": clean_location,
        }

        _, doc_ref = db.collection("inventory").add(new_item)

        return {
            "status": "success",
            "message": "Inventory item added successfully",
            "data": {
                "id": doc_ref.id,
                **new_item,
            },
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to add inventory item: {str(e)}",
        )


@router.patch("/inventory/{item_id}")
def update_inventory_item(
    item_id: str,
    updates: InventoryItemUpdate,
    user=Depends(require_roles(["admin", "front_desk"]))
):
    try:
        db = get_firestore_client()
        doc_ref = db.collection("inventory").document(item_id)
        doc = doc_ref.get()

        if not doc.exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Inventory item not found",
            )

        update_data = updates.model_dump(exclude_unset=True)

        if not update_data:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No fields provided for update",
            )

        if "itemName" in update_data and update_data["itemName"] is not None:
            update_data["itemName"] = update_data["itemName"].strip()

        if "category" in update_data and update_data["category"] is not None:
            update_data["category"] = update_data["category"].strip()
            if update_data["category"] not in ALLOWED_CATEGORIES:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid category selected",
                )

        if "location" in update_data and update_data["location"] is not None:
            update_data["location"] = update_data["location"].strip()
            if update_data["location"] not in ALLOWED_LOCATIONS:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid location selected",
                )

        if "quantity" in update_data:
            update_data["status"] = compute_status(update_data["quantity"])

        doc_ref.update(update_data)

        updated_doc = doc_ref.get()
        updated_item = updated_doc.to_dict() or {}
        updated_item["id"] = updated_doc.id
        updated_item["status"] = compute_status(int(updated_item.get("quantity", 0)))

        return {
            "status": "success",
            "message": "Inventory item updated successfully",
            "data": updated_item,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to update inventory item: {str(e)}",
        )


@router.patch("/inventory/{item_id}/checkout")
def checkout_inventory_item(
    item_id: str,
    checkout: InventoryCheckoutRequest,
    user=Depends(require_roles(["admin", "front_desk"]))
):
    try:
        db = get_firestore_client()
        doc_ref = db.collection("inventory").document(item_id)
        doc = doc_ref.get()

        if not doc.exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Inventory item not found",
            )

        item = doc.to_dict() or {}
        current_quantity = int(item.get("quantity", 0))
        checkout_quantity = checkout.quantity

        if checkout_quantity > current_quantity:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot checkout more than available stock",
            )

        new_quantity = current_quantity - checkout_quantity
        new_status = compute_status(new_quantity)

        doc_ref.update({
            "quantity": new_quantity,
            "status": new_status,
        })

        history_entry = {
            "itemId": item_id,
            "itemName": item.get("itemName"),
            "quantity": checkout_quantity,
            "checkedOutBy": checkout.checkedOutBy.strip(),
            "notes": (checkout.notes or "").strip(),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "remainingQuantity": new_quantity,
        }

        db.collection("inventory_checkout_history").add(history_entry)

        updated_doc = doc_ref.get()
        updated_item = updated_doc.to_dict() or {}
        updated_item["id"] = updated_doc.id
        updated_item["status"] = compute_status(int(updated_item.get("quantity", 0)))

        return {
            "status": "success",
            "message": "Item checked out successfully",
            "data": updated_item,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to checkout inventory item: {str(e)}",
        )


@router.delete("/inventory/{item_id}")
def delete_inventory_item(
    item_id: str,
    user=Depends(require_roles(["admin", "front_desk"]))
):
    try:
        db = get_firestore_client()
        doc_ref = db.collection("inventory").document(item_id)
        doc = doc_ref.get()

        if not doc.exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Inventory item not found",
            )

        doc_ref.delete()

        return {
            "status": "success",
            "message": "Inventory item deleted successfully",
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to delete inventory item: {str(e)}",
        )
