from fastapi import APIRouter
from ..config.form_configs import FORM_CONFIGS

router = APIRouter()

@router.get("/api/form-configs")
async def get_form_configs():
    return FORM_CONFIGS
