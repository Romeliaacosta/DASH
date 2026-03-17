from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from app.firebase import get_firestore_client

router = APIRouter(prefix="/api", tags=["inventory"])


class InventoryItemCreate(BaseModel):
    itemName: str
    category: str
    quantity: int
    status: str
    location: str


class InventoryItemUpdate(BaseModel):
    itemName: Optional[str] = None
    category: Optional[str] = None
    quantity: Optional[int] = None
    status: Optional[str] = None
    location: Optional[str] = None


@router.get("/inventory")
def get_inventory():
    try:
        db = get_firestore_client()
        docs = db.collection("inventory").stream()

        inventory_list = []
        for doc in docs:
            item = doc.to_dict()
            item["id"] = doc.id
            inventory_list.append(item)

        return {"status": "success", "data": inventory_list}
    except Exception as e:
        return {"status": "error", "message": str(e)}


@router.post("/inventory")
def add_inventory_item(item: InventoryItemCreate):
    try:
        db = get_firestore_client()

        new_item = {
            "itemName": item.itemName,
            "category": item.category,
            "quantity": item.quantity,
            "status": item.status,
            "location": item.location,
        }

        doc_ref = db.collection("inventory").add(new_item)
        new_id = doc_ref[1].id

        return {
            "status": "success",
            "message": "Inventory item added successfully",
            "data": {
                "id": new_id,
                **new_item,
            },
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}


@router.patch("/inventory/{item_id}")
def update_inventory_item(item_id: str, updates: InventoryItemUpdate):
    try:
        db = get_firestore_client()
        doc_ref = db.collection("inventory").document(item_id)
        doc = doc_ref.get()

        if not doc.exists:
            raise HTTPException(status_code=404, detail="Inventory item not found")

        update_data = updates.model_dump(exclude_unset=True)

        if not update_data:
            raise HTTPException(status_code=400, detail="No fields provided for update")

        doc_ref.update(update_data)

        updated_doc = doc_ref.get()
        updated_item = updated_doc.to_dict()
        updated_item["id"] = updated_doc.id

        return {
            "status": "success",
            "message": "Inventory item updated successfully",
            "data": updated_item,
        }
    except HTTPException:
        raise
    except Exception as e:
        return {"status": "error", "message": str(e)}