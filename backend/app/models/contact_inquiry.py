from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Integer, String

from app.database import Base


class ContactInquiry(Base):
    __tablename__ = "contact_inquiries"

    id = Column(Integer, primary_key=True)
    fleet_size = Column(String(20), nullable=False)
    name = Column(String(120), nullable=False)
    role = Column(String(120), nullable=False)
    phone = Column(String(40), nullable=True)
    email = Column(String(320), nullable=False, index=True)
    company = Column(String(160), nullable=False)
    help = Column(String(100), nullable=False)
    status = Column(String(20), nullable=False, default="new", server_default="new")
    created_at = Column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True)
