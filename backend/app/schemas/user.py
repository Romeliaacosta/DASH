from pydantic import BaseModel, EmailStr
from typing import List, Optional

# Base data of every user 
class UserBase(BaseModel):
    prefix: Optional[str] = None # For Ms. Dr., Mr., etc
    firstName: str
    lastName: str
    email: EmailStr
    role: str
    isActive: bool = True

# Used for Creating a user (POST)
class UserCreate(UserBase):
    password: str 

# Used for the response back to the frontend
# User ID
class UserResponse(UserBase):
    id: str 

# Used for Updating a user (PATCH)
class UserUpdate(BaseModel):
    firstName: Optional[str] = None
    lastName: Optional[str] = None
    role: Optional[str] = None
    isActive: Optional[bool] = None
