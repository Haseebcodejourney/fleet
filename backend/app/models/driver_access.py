from sqlalchemy import Column, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base


class DriverAccess(Base):
    __tablename__ = "driver_access"

    id = Column(Integer, primary_key=True)
    driver_id = Column(Integer, ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False, unique=True)
    username = Column(String(64), nullable=False, unique=True, index=True)
    hashed_password = Column(String, nullable=False)
    token_nonce = Column(String, nullable=False)
    # Encrypted copy so company owners/admins can view and edit the driver's login; null for legacy rows.
    password_encrypted = Column(String, nullable=True)

    driver = relationship("Driver", back_populates="access")
