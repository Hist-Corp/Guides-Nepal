from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from sqlalchemy.sql import func
from app.core.database import Base


class ReviewAudit(Base):
    """Immutable audit trail for review actions."""

    __tablename__ = "review_audit"

    id = Column(Integer, primary_key=True, index=True)
    review_id = Column(Integer, ForeignKey("reviews.id"), nullable=True, index=True)
    actor_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    action = Column(
        String(32), nullable=False
    )  # created | edited | moderated | deleted
    ip_hash = Column(String(128), nullable=True)
    ua_hash = Column(String(128), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
