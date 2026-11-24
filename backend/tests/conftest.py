import pytest

from app.database import Base, engine, ensure_sqlite_columns
import app.routers.auth as auth_router


@pytest.fixture(scope="session", autouse=True)
def setup_database():
    # Ensure SQLAlchemy models are created for tests
    Base.metadata.create_all(bind=engine)
    ensure_sqlite_columns()
    yield


@pytest.fixture(autouse=True)
def reset_auth_rate_limits():
    auth_router._login_windows.clear()
    auth_router._registration_windows.clear()
    auth_router._reset_windows.clear()
    auth_router._resend_last_sent.clear()