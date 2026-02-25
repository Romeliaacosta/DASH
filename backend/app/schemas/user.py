from pydantic import BaseModel, EmailStr
from typing import List, Optional

class UserCreate(BaseModel):
    id: str
    name: str
    role: str
    isActive: bool = True

class UserRoleUpdate(BaseModel):
    role: str