from datetime import datetime, timezone
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.crypto import decrypt_secret, encrypt_secret, mask_secret
from app.database import get_db
from app.dependencies import get_current_user
from app.models.eld_connection import EldConnection, EldConnectionStatus, EldProvider
from app.models.user import User
from app.schemas.eld_connection import (
    EldConnectionCreate,
    EldConnectionRead,
    EldConnectionUpdate,
    EldProviderInfo,
    EldSyncResult,
    TerminalExchangeRequest,
    TerminalLinkRequest,
    TerminalLinkResponse,
)
from app.services.eld_ingest import delete_connection_data, sync_connection_data
from app.services.eld_providers import PROVIDER_CATALOG, test_provider_credentials
from app.services.terminal import (
    build_terminal_link_url,
    exchange_public_token,
    fetch_terminal_vehicles,
    terminal_config,
)


async def _sync_connection(db: Session, connection: EldConnection, current_user: User) -> EldSyncResult:
    return await sync_connection_data(db, connection, current_user)

router = APIRouter(prefix="/integrations", tags=["integrations"])


def _scope_filter(query, model, current_user: User):
    if current_user.company_id:
        return query.filter(model.company_id == current_user.company_id)
    return query.filter(model.owner_user_id == current_user.id)


def _get_connection(db: Session, connection_id: int, current_user: User) -> EldConnection:
    query = db.query(EldConnection).filter(EldConnection.id == connection_id)
    connection = _scope_filter(query, EldConnection, current_user).first()
    if not connection:
        raise HTTPException(status_code=404, detail="ELD connection not found")
    return connection


def _to_read(connection: EldConnection) -> EldConnectionRead:
    return EldConnectionRead.model_validate(connection)


@router.get("/providers", response_model=list[EldProviderInfo])
def list_providers():
    return [EldProviderInfo(**item) for item in PROVIDER_CATALOG]


@router.get("/terminal/status")
def terminal_status():
    config = terminal_config()
    return {
        "configured": config.configured,
        "environment": config.environment,
        "publishable_key_present": bool(config.publishable_key),
        "secret_key_present": bool(config.configured),
        "message": None
        if config.configured
        else "Add TERMINAL_PUBLISHABLE_KEY and TERMINAL_SECRET_KEY to backend/.env, then restart the API.",
    }


@router.post("/terminal/link", response_model=TerminalLinkResponse)
def create_terminal_link(
    payload: TerminalLinkRequest,
    current_user: User = Depends(get_current_user),
):
    config = terminal_config()
    state = secrets.token_urlsafe(24)
    if not config.configured:
        return TerminalLinkResponse(
            configured=False,
            link_url=None,
            publishable_key=None,
            environment=config.environment,
            provider=payload.provider,
            state=state,
            message="Terminal is not configured on the server yet. Add publishable + secret keys from the Terminal dashboard.",
        )

    company_name = current_user.company_name or current_user.full_name or "AtondaFleet customer"
    external_id = f"company:{current_user.company_id}" if current_user.company_id else f"user:{current_user.id}"
    try:
        link_url = build_terminal_link_url(
            redirect_url=payload.redirect_url,
            provider=payload.provider.value,
            state=state,
            external_id=external_id,
            company_name=company_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return TerminalLinkResponse(
        configured=True,
        link_url=link_url,
        publishable_key=config.publishable_key,
        environment=config.environment,
        provider=payload.provider,
        state=state,
        message="Open Terminal Link so the fleet manager can authorize Rock ELD (or another provider).",
    )


@router.post("/terminal/exchange", response_model=EldConnectionRead, status_code=status.HTTP_201_CREATED)
async def exchange_terminal_connection(
    payload: TerminalExchangeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    config = terminal_config()
    if not config.configured:
        raise HTTPException(status_code=400, detail="Terminal is not configured on this server.")

    existing = (
        _scope_filter(
            db.query(EldConnection).filter(EldConnection.provider == EldProvider(payload.provider.value)),
            EldConnection,
            current_user,
        )
        .filter(EldConnection.status != EldConnectionStatus.disconnected)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"A {payload.provider.value} connection already exists. Disconnect it before reconnecting.",
        )

    try:
        terminal_connection = await exchange_public_token(payload.public_token.strip())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    connection_token = terminal_connection.get("token")
    terminal_id = terminal_connection.get("id")
    if not connection_token:
        raise HTTPException(status_code=400, detail="Terminal did not return a connection token.")

    provider_code = ((terminal_connection.get("provider") or {}).get("code") or "").lower()
    if payload.provider.value == "rockeld" and provider_code and provider_code not in {"rock-eld", "rockeld"}:
        # Still allow if Terminal returns the connection; label with actual provider code in notes via label
        pass

    now = datetime.now(timezone.utc)
    account_name = ((terminal_connection.get("account") or {}).get("name")
                    or (terminal_connection.get("company") or {}).get("name"))
    connection = EldConnection(
        owner_user_id=None if current_user.company_id else current_user.id,
        company_id=current_user.company_id,
        provider=EldProvider(payload.provider.value),
        label=payload.label or account_name or "Rock ELD via Terminal",
        status=EldConnectionStatus.connected,
        credentials_encrypted=encrypt_secret(connection_token),
        token_hint=mask_secret(connection_token),
        account_id=str(terminal_id) if terminal_id else None,
        api_base_url=config.api_base_url,
        vehicle_count=0,
        auth_method="terminal",
        last_error=None,
        connected_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(connection)
    db.commit()
    db.refresh(connection)

    try:
        await _sync_connection(db, connection, current_user)
        db.refresh(connection)
    except Exception as exc:  # noqa: BLE001
        connection.status = EldConnectionStatus.error
        connection.last_error = str(exc)[:400]
        connection.updated_at = datetime.now(timezone.utc)
        db.add(connection)
        db.commit()
        db.refresh(connection)

    return _to_read(connection)


@router.get("/", response_model=list[EldConnectionRead])
def list_connections(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(EldConnection)
    connections = _scope_filter(query, EldConnection, current_user).order_by(EldConnection.created_at.desc()).all()
    return [_to_read(item) for item in connections]


@router.post("/", response_model=EldConnectionRead, status_code=status.HTTP_201_CREATED)
async def connect_provider(
    payload: EldConnectionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.provider.value == "sandbox":
        raise HTTPException(status_code=400, detail="Use POST /integrations/sandbox to start the sandbox feed.")
    if payload.provider.value == "rockeld":
        raise HTTPException(
            status_code=400,
            detail="Rock ELD connects through Terminal Link. Use Connect via Terminal on the integrations page.",
        )

    existing = (
        _scope_filter(
            db.query(EldConnection).filter(EldConnection.provider == EldProvider(payload.provider.value)),
            EldConnection,
            current_user,
        )
        .filter(EldConnection.status != EldConnectionStatus.disconnected)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"A {payload.provider.value} connection already exists. Update or disconnect it first.",
        )

    if payload.provider.value == "other" and not payload.api_base_url:
        raise HTTPException(status_code=400, detail="API base URL is required for Other ELD providers.")

    ok, message = await test_provider_credentials(
        EldProvider(payload.provider.value),
        payload.api_token.strip(),
        account_id=payload.account_id,
        api_base_url=payload.api_base_url,
    )

    now = datetime.now(timezone.utc)
    connection = EldConnection(
        owner_user_id=None if current_user.company_id else current_user.id,
        company_id=current_user.company_id,
        provider=EldProvider(payload.provider.value),
        label=payload.label or None,
        status=EldConnectionStatus.connected if ok else EldConnectionStatus.error,
        credentials_encrypted=encrypt_secret(payload.api_token.strip()),
        token_hint=mask_secret(payload.api_token),
        account_id=payload.account_id,
        api_base_url=payload.api_base_url,
        vehicle_count=0,
        auth_method="api_token",
        last_error=None if ok else message,
        connected_at=now if ok else None,
        created_at=now,
        updated_at=now,
    )
    db.add(connection)
    db.commit()
    db.refresh(connection)

    if ok:
        try:
            await _sync_connection(db, connection, current_user)
            db.refresh(connection)
        except Exception as exc:  # noqa: BLE001
            connection.status = EldConnectionStatus.error
            connection.last_error = str(exc)[:400]
            connection.updated_at = datetime.now(timezone.utc)
            db.add(connection)
            db.commit()
            db.refresh(connection)

    return _to_read(connection)


@router.patch("/{connection_id}", response_model=EldConnectionRead)
async def update_connection(
    connection_id: int,
    payload: EldConnectionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    connection = _get_connection(db, connection_id, current_user)
    data = payload.model_dump(exclude_unset=True)

    if "api_token" in data and data["api_token"]:
        token = data["api_token"].strip()
        ok, message = await test_provider_credentials(
            connection.provider,
            token,
            account_id=data.get("account_id", connection.account_id),
            api_base_url=data.get("api_base_url", connection.api_base_url),
        )
        connection.credentials_encrypted = encrypt_secret(token)
        connection.token_hint = mask_secret(token)
        connection.status = EldConnectionStatus.connected if ok else EldConnectionStatus.error
        connection.last_error = None if ok else message
        if ok and not connection.connected_at:
            connection.connected_at = datetime.now(timezone.utc)

    if "label" in data:
        connection.label = data["label"]
    if "account_id" in data:
        connection.account_id = data["account_id"]
    if "api_base_url" in data:
        connection.api_base_url = data["api_base_url"]

    connection.updated_at = datetime.now(timezone.utc)
    db.add(connection)
    db.commit()
    db.refresh(connection)
    return _to_read(connection)


@router.post("/{connection_id}/test", response_model=EldConnectionRead)
async def test_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    connection = _get_connection(db, connection_id, current_user)
    token = decrypt_secret(connection.credentials_encrypted)
    if (connection.auth_method or "api_token") == "sandbox":
        ok, message = True, "Sandbox feed is always available."
    elif connection.auth_method == "simulator":
        ok, message = True, "World simulator feed is pushed by backend/seed_world_eld.py."
    elif (connection.auth_method or "api_token") == "terminal":
        try:
            vehicles = await fetch_terminal_vehicles(token)
            ok, message = True, f"Terminal connection OK ({len(vehicles)} vehicles visible)."
        except Exception as exc:  # noqa: BLE001
            ok, message = False, str(exc)[:400]
    else:
        ok, message = await test_provider_credentials(
            connection.provider,
            token,
            account_id=connection.account_id,
            api_base_url=connection.api_base_url,
        )
    connection.status = EldConnectionStatus.connected if ok else EldConnectionStatus.error
    connection.last_error = None if ok else message
    if ok and not connection.connected_at:
        connection.connected_at = datetime.now(timezone.utc)
    connection.updated_at = datetime.now(timezone.utc)
    db.add(connection)
    db.commit()
    db.refresh(connection)
    return _to_read(connection)


@router.post("/{connection_id}/sync", response_model=EldSyncResult)
async def sync_connection(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    connection = _get_connection(db, connection_id, current_user)
    try:
        result = await _sync_connection(db, connection, current_user)
        return result
    except Exception as exc:  # noqa: BLE001
        connection.status = EldConnectionStatus.error
        connection.last_error = str(exc)[:400]
        connection.updated_at = datetime.now(timezone.utc)
        db.add(connection)
        db.commit()
        raise HTTPException(status_code=400, detail=connection.last_error) from exc


@router.delete("/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect_provider(
    connection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    connection = _get_connection(db, connection_id, current_user)
    delete_connection_data(db, connection.id)
    db.delete(connection)
    db.commit()
    return None


@router.post("/sandbox", response_model=EldConnectionRead, status_code=status.HTTP_201_CREATED)
async def connect_sandbox(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = _scope_filter(
        db.query(EldConnection).filter(EldConnection.provider == EldProvider.sandbox), EldConnection, current_user
    ).first()
    if existing:
        await _sync_connection(db, existing, current_user)
        db.refresh(existing)
        return _to_read(existing)

    now = datetime.now(timezone.utc)
    connection = EldConnection(
        owner_user_id=None if current_user.company_id else current_user.id,
        company_id=current_user.company_id,
        provider=EldProvider.sandbox,
        label="ATONDA Sandbox ELD",
        status=EldConnectionStatus.connected,
        credentials_encrypted=encrypt_secret("sandbox"),
        token_hint="sandbox",
        auth_method="sandbox",
        vehicle_count=0,
        connected_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(connection)
    db.commit()
    db.refresh(connection)
    await _sync_connection(db, connection, current_user)
    db.refresh(connection)
    return _to_read(connection)
