from fastapi import APIRouter
from pydantic import BaseModel


router = APIRouter(prefix="/legal", tags=["legal"])


class PrivacyPolicyMetadata(BaseModel):
    title: str
    effective_date: str
    last_updated: str


@router.get("/privacy-policy", response_model=PrivacyPolicyMetadata)
def privacy_policy_metadata() -> PrivacyPolicyMetadata:
    return PrivacyPolicyMetadata(
        title="AtondaFleet Privacy Policy",
        effective_date="2026-10-27",
        last_updated="2026-10-27",
    )
