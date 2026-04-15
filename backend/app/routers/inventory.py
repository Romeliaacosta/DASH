from fastapi import APIRouter, HTTPException, Header, status
from pydantic import BaseModel, Field
from typing import Optional
from firebase_admin import auth as firebase_auth
from app.firebase import get_firestore_client
from app.activity import log_activity

router = APIRouter(prefix="/api", tags=["inventory"])

ALLOWED_ROLES = ["superuser", "admin", "front_desk"]


def get_current_user(authorization: Optional[str] = Header(default=None)):
    """
    Expects an Authorization header from the React frontend:
        Authorization: Bearer <firebase_id_token>
    Returns the decoded Firebase token (contains uid, email, custom claims, etc.)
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


def require_inventory_role(authorization: Optional[str] = Header(default=None)):
    """Verify the user is authenticated and has an inventory-allowed role."""
    user = get_current_user(authorization)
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

    if role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden",
        )

    return user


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


@router.get("/inventory")
def get_inventory(authorization: Optional[str] = Header(default=None)):
    user = require_inventory_role(authorization)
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


@router.post("/inventory", status_code=status.HTTP_201_CREATED)
def add_inventory_item(
    item: InventoryItemCreate,
    authorization: Optional[str] = Header(default=None),
):
    user = require_inventory_role(authorization)
    try:
        db = get_firestore_client()

        new_item = {
            "itemName": item.itemName.strip(),
            "category": item.category.strip(),
            "quantity": item.quantity,
            "status": compute_status(item.quantity),
            "location": item.location.strip(),
        }

        _, doc_ref = db.collection("inventory").add(new_item)

        log_activity(
            "inventory_item_added",
            target_uid=doc_ref.id,
            target_name=new_item["itemName"],
            details=f"category: {new_item['category']}, qty: {new_item['quantity']}",
            actor_uid=user.get("uid"),
        )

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
    authorization: Optional[str] = Header(default=None),
):
    user = require_inventory_role(authorization)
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

        if "location" in update_data and update_data["location"] is not None:
            update_data["location"] = update_data["location"].strip()

        if "quantity" in update_data:
            update_data["status"] = compute_status(update_data["quantity"])

        old_data = doc.to_dict() or {}
        item_name = old_data.get("itemName", item_id)

        doc_ref.update(update_data)

        # log only fields that actually changed, with old → new values
        changes = []
        for k, v in update_data.items():
            if k == "status":
                continue
            old_val = old_data.get(k)
            if old_val != v:
                changes.append(f"{k}: {old_val} → {v}")
        log_activity(
            "inventory_item_updated",
            target_uid=item_id,
            target_name=item_name,
            details=", ".join(changes) if changes else "no field changes",
            actor_uid=user.get("uid"),
        )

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


@router.delete("/inventory/{item_id}")
def delete_inventory_item(
    item_id: str,
    authorization: Optional[str] = Header(default=None),
):
    user = require_inventory_role(authorization)
    try:
        db = get_firestore_client()
        doc_ref = db.collection("inventory").document(item_id)
        doc = doc_ref.get()

        if not doc.exists:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Inventory item not found",
            )

        item_name = (doc.to_dict() or {}).get("itemName", item_id)
        doc_ref.delete()

        log_activity(
            "inventory_item_deleted",
            target_uid=item_id,
            target_name=item_name,
            details="inventory item deleted",
            actor_uid=user.get("uid"),
        )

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
