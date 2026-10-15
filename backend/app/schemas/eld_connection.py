from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class EldProviderName(str, Enum):
    samsara = "samsara"
    motive = "motive"
    rockeld = "rockeld"
    geotab = "geotab"
    other = "other"
    sandbox = "sandbox"


class EldConnectionStatusName(str, Enum):
    pending = "pending"
    connected = "connected"
    error = "error"
    disconnected = "disconnected"


class EldProviderInfo(BaseModel):
    id: EldProviderName
    name: str
    description: str
    credential_label: str
    docs_url: str | None = None
    supports_test: bool = True
    auth_method: str = "api_token"  # api_token | terminal | sandbox
    terminal_provider_code: str | None = None
    data_coverage: list[str] = []


class TerminalLinkRequest(BaseModel):
    provider: EldProviderName = EldProviderName.rockeld
    redirect_url: str = Field(min_length=8, max_length=500)
    label: str | None = Field(default=None, max_length=120)


class TerminalLinkResponse(BaseModel):
    configured: bool
    link_url: str | None = None
    publishable_key: str | None = None
    environment: str
    provider: EldProviderName
    state: str
    message: str | None = None


class TerminalExchangeRequest(BaseModel):
    public_token: str = Field(min_length=8, max_length=500)
    provider: EldProviderName = EldProviderName.rockeld
    label: str | None = Field(default=None, max_length=120)
    state: str | None = None


class EldConnectionCreate(BaseModel):
    provider: EldProviderName
    api_token: str = Field(min_length=8, max_length=4000)
    label: str | None = Field(default=None, max_length=120)
    account_id: str | None = Field(default=None, max_length=120)
    api_base_url: str | None = Field(default=None, max_length=300)


class EldConnectionUpdate(BaseModel):
    api_token: str | None = Field(default=None, min_length=8, max_length=4000)
    label: str | None = Field(default=None, max_length=120)
    account_id: str | None = Field(default=None, max_length=120)
    api_base_url: str | None = Field(default=None, max_length=300)


class EldConnectionRead(BaseModel):
    id: int
    provider: EldProviderName
    label: str | None
    status: EldConnectionStatusName
    token_hint: str | None
    account_id: str | None
    api_base_url: str | None
    vehicle_count: int
    auth_method: str = "api_token"
    carrier_name: str | None = None
    usdot_number: str | None = None
    driver_count: int | None = 0
    last_sync_at: datetime | None
    last_error: str | None
    connected_at: datetime | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class EldSyncResult(BaseModel):
    connection_id: int
    status: EldConnectionStatusName
    vehicle_count: int
    imported_trucks: int = 0
    updated_trucks: int = 0
    records: dict[str, int] = {}
    warnings: list[str] = []
    message: str
    last_sync_at: datetime | None = None
