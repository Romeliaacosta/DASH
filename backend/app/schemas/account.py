from pydandic import BaseModel
from typing import Optional
from datetime import datetime

class AccountBase(BaseModel):
    accountName: str
    ownerID: str
    initialAmount: float
    currentBalance: float
    amountSpent: float
    status: str
    lastUpdated: datetime = datetime.now()

class AcountCreate(AccountBase):
    pass

class AccountUptade(BaseModel):
    accountName: Optional[str] = None
    currentBalance: Optional[float] = None
    status: Optional[str] = None
    