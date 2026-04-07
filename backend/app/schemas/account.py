from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class AccountBase(BaseModel):
    accountName: str
    ownerID: str
    initialAmount: float
    currentBalance: float
    amountSpent: float
    status: str
    lastUpdated: datetime = Field(default_factory=datetime.now)

class AccountCreate(AccountBase):
    pass

class AccountUpdate(BaseModel):
    accountName: Optional[str] = None
    ownerID: Optional[str] = None
    initialAmount: Optional[float] = None
    currentBalance: Optional[float] = None
    amountSpent: Optional[float] = None
    status: Optional[str] = None
    