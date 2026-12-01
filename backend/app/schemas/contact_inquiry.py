from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


FleetSize = Literal["1–5", "6–20", "21–50", "51–100", "101+"]
HelpRequest = Literal[
    "Schedule a 30-minute meeting with a fleet expert",
    "Schedule an AtondaFleet demo",
    "Arrange ROI consultation",
    "Set up a proof of value on a live lane",
    "Something else",
]


class ContactInquiryCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    fleet_size: FleetSize
    name: str = Field(min_length=2, max_length=120)
    role: str = Field(min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=40)
    email: EmailStr
    company: str = Field(min_length=2, max_length=160)
    help: HelpRequest

    @field_validator("name", "role", "company")
    @classmethod
    def normalize_required_text(cls, value: str) -> str:
        normalized = " ".join(value.split())
        if len(normalized) < 2:
            raise ValueError("Must contain at least two non-whitespace characters")
        return normalized

    @field_validator("phone", mode="before")
    @classmethod
    def normalize_phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Phone number must be text")
        normalized = " ".join(value.split())
        return normalized or None


class ContactInquiryCreated(BaseModel):
    id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ContactInquiryRead(ContactInquiryCreated):
    fleet_size: FleetSize
    name: str
    role: str
    phone: str | None
    email: EmailStr
    company: str
    help: HelpRequest
    status: str
