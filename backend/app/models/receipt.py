from datetime import datetime

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, LargeBinary, Numeric, String, Text

from app.database import Base


class Receipt(Base):
    __tablename__ = "receipts"

    id = Column(Integer, primary_key=True)
    driver_id = Column(Integer, ForeignKey("drivers.id"), nullable=False, index=True)
    truck_id = Column(Integer, ForeignKey("trucks.id"), nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=True)
    extracted_data = Column(Text, nullable=True)
    vendor = Column(String(160), nullable=False)
    amount = Column(Numeric(12, 2), nullable=False)
    receipt_date = Column(Date, nullable=False)
    expense_type = Column(String(30), nullable=False)
    truck_number = Column(String(64), nullable=True)
    photo = Column(LargeBinary, nullable=False)
    photo_type = Column(String(20), nullable=False)
    status = Column(String(20), nullable=False, default="pending")


class ReceiptReview(Base):
    __tablename__ = "receipt_reviews"

    receipt_id = Column(Integer, ForeignKey("receipts.id"), primary_key=True)
    reviewer_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    reason = Column(String(500), nullable=True)
