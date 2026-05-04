from pydantic import BaseModel, Field, model_validator, field_validator
from typing import Optional, List
from datetime import datetime
import uuid


class SubAccount(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    name: str
    amount: float
    amountSpent: float = 0.0


class AccountBase(BaseModel):
    accountName: str
    ownerID: str
    initialAmount: float
    currentBalance: float
    amountSpent: float
    status: str
    lastUpdated: datetime = Field(default_factory=datetime.now)
    subAccounts: List[SubAccount] = []

    @model_validator(mode="after")
    def validate_sub_account_totals(self):
        if self.subAccounts:
            total = round(sum(sa.amount for sa in self.subAccounts), 2)
            expected = round(self.initialAmount, 2)
            if total != expected:
                raise ValueError(
                    f"Sub-account amounts (${total:,.2f}) must equal "
                    f"the initial amount (${expected:,.2f})"
                )
        return self


class AccountCreate(AccountBase):
    pass


class AccountUpdate(BaseModel):
    accountName: Optional[str] = None
    ownerID: Optional[str] = None
    initialAmount: Optional[float] = None
    currentBalance: Optional[float] = None
    amountSpent: Optional[float] = None
    status: Optional[str] = None
    subAccounts: Optional[List[SubAccount]] = None
    
    @field_validator("currentBalance")
    @classmethod
    def balance_cannot_be_negative(cls, v):
        if v is not None and v < 0:
            raise ValueError("Balance cannot go below zero")
        return v
