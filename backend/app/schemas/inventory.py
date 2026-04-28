from pydantic import BaseModel, Field
from typing import Optional


class InventoryItemCreate(BaseModel):
    itemName: str
    category: str
    quantity: int = Field(..., ge=0)
    location: str


class InventoryItemUpdate(BaseModel):
    itemName: Optional[str] = None
    category: Optional[str] = None
    quantity: Optional[int] = Field(default=None, ge=0)
    location: Optional[str] = None


class CheckoutRequest(BaseModel):
    quantity: int = Field(..., ge=1)
    checkedOutBy: str
    checkedOutTo: str
    expectedReturnDate: Optional[str] = ""
    notes: Optional[str] = ""


class CheckinRequest(BaseModel):
    quantity: int = Field(..., ge=1)
    checkedInBy: str
    returnedBy: Optional[str] = None
    condition: Optional[str] = None
    notes: Optional[str] = ""


class DeviceAssetCreate(BaseModel):
    inventory_id: str
    asset_tag: str
    barcode: str
    serial_number: Optional[str] = ""
    notes: Optional[str] = ""


class AssetCheckoutRequest(BaseModel):
    asset_tag: str
    checked_out_by: str
    checked_out_to: str
    expected_return_date: Optional[str] = None
    notes: Optional[str] = ""


class AssetCheckinRequest(BaseModel):
    asset_tag: str
    checked_in_by: str
    returned_by: Optional[str] = ""
    condition: Optional[str] = ""
    notes: Optional[str] = ""
