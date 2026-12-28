"""Per-experience lockup periods and guide exception requests.

A lockup period is a mandatory buffer configured by a Content Manager for one
experience.  Guides cannot open booking availability for any date that falls
inside the locked window.  A guide can ask for an exception with a formal
reason; a Content Manager approves or denies it.  Approval opens the requested
(or narrowed) interval on the requesting guide's calendar only.

Model summary
-------------
``ExperienceLockup``          one row per public experience id.
``LockupExceptionRequest``    one row per guide exception request; approved
                              rows carry the exact interval the manager opened
                              so the override can be revoked safely later.
"""

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.sql import func

from app.core.database import Base

LOCKUP_REQUEST_PENDING = "pending"
LOCKUP_REQUEST_APPROVED = "approved"
LOCKUP_REQUEST_REJECTED = "rejected"
LOCKUP_REQUEST_CANCELLED = "cancelled"

LOCKUP_REQUEST_STATUSES = frozenset(
    {
        LOCKUP_REQUEST_PENDING,
        LOCKUP_REQUEST_APPROVED,
        LOCKUP_REQUEST_REJECTED,
        LOCKUP_REQUEST_CANCELLED,
    }
)


class ExperienceLockup(Base):
    """The lockup rule for one experience (public experience id)."""

    __tablename__ = "experience_lockups"

    id = Column(Integer, primary_key=True, index=True)
    # Public experience id (100000 + host experience id, 200000 + listing id,
    # or a catalogue id), so the rule follows the same id travellers book.
    experience_id = Column(Integer, nullable=False, unique=True, index=True)
    experience_title = Column(String, nullable=True)
    # 0 turns the lockup off without deleting the configured row.
    lockup_days = Column(Integer, nullable=False, default=0)
    # Start of the experience period.  When set, the locked window is the
    # ``lockup_days`` days before it.  When null, the window is rolling:
    # today through today + lockup_days - 1.
    experience_start_date = Column(Date, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    updated_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class LockupExceptionRequest(Base):
    """A guide's formal request to open dates inside a locked period."""

    __tablename__ = "lockup_exception_requests"

    id = Column(Integer, primary_key=True, index=True)
    lockup_id = Column(
        Integer, ForeignKey("experience_lockups.id"), nullable=False, index=True
    )
    experience_id = Column(Integer, nullable=False, index=True)
    guide_user_id = Column(
        Integer, ForeignKey("users.id"), nullable=False, index=True
    )
    interval_start = Column(Date, nullable=False)
    interval_end = Column(Date, nullable=False)
    # Formal justification supplied by the guide; required and non-empty.
    reason = Column(Text, nullable=False, default="")
    status = Column(
        String(16), nullable=False, default=LOCKUP_REQUEST_PENDING, index=True
    )
    # Exact interval the Content Manager opened on approval.  Defaults to the
    # requested interval, but may be narrowed or adjusted inside the locked
    # window as a manual override.
    approved_start = Column(Date, nullable=True)
    approved_end = Column(Date, nullable=True)
    decided_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    decided_by_role = Column(String(40), nullable=True)
    decided_at = Column(DateTime(timezone=True), nullable=True)
    decision_notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    __table_args__ = (
        Index("ix_lockup_request_experience_status", "experience_id", "status"),
        Index("ix_lockup_request_guide_status", "guide_user_id", "status"),
    )
