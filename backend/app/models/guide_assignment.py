"""Guide-specific data on an experience assignment, and its approval workflow.

A guide is linked to an experience by a ``host_experience_guides`` row that a
Regional Manager owns.  The assignment itself must not be altered by the guide,
so the fields a guide contributes live in a side table keyed by the assignment
(:class:`GuideExperienceAssignmentDetails`).

Guides never write that table directly.  An edit is stored as a
:class:`GuideAssignmentChangeRequest` holding the previous and the proposed
values; the live row is only written when a Regional Manager approves, which is
what keeps unpublished edits off the traveller-facing pages.

:class:`WorkflowAuditLog` is the shared audit trail for those decisions.
"""

from sqlalchemy import (
    JSON,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.sql import func

from app.core.database import Base

CHANGE_REQUEST_PENDING = "pending"
CHANGE_REQUEST_APPROVED = "approved"
CHANGE_REQUEST_REJECTED = "rejected"

CHANGE_REQUEST_STATUSES = frozenset(
    {CHANGE_REQUEST_PENDING, CHANGE_REQUEST_APPROVED, CHANGE_REQUEST_REJECTED}
)

# The fields a guide owns on an assignment.  Kept here as well as in the
# schemas so the service can reject anything a client invents.
GUIDE_EDITABLE_FIELDS = (
    "guide_bio",
    "languages",
    "notes",
    "availability",
    "certifications",
)


class GuideExperienceAssignmentDetails(Base):
    """Live, guide-contributed information for one assignment."""

    __tablename__ = "guide_experience_assignment_details"
    __table_args__ = (
        UniqueConstraint("assignment_id", name="uq_guide_assignment_details_assignment"),
    )

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(
        Integer,
        ForeignKey("host_experience_guides.id"),
        nullable=False,
        index=True,
    )
    guide_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    guide_bio = Column(Text, nullable=True)
    languages = Column(JSON, nullable=False, default=list)
    notes = Column(Text, nullable=True)
    availability = Column(Text, nullable=True)
    certifications = Column(JSON, nullable=False, default=list)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class GuideAssignmentChangeRequest(Base):
    """A guide's proposed edit to their own assignment details.

    ``previous_values`` is snapshotted server-side at submission time so the
    reviewer sees exactly what the live data was, even if it changes later.
    """

    __tablename__ = "guide_assignment_change_requests"

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(
        Integer,
        ForeignKey("host_experience_guides.id"),
        nullable=False,
        index=True,
    )
    guide_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    previous_values = Column(JSON, nullable=False, default=dict)
    proposed_values = Column(JSON, nullable=False, default=dict)

    status = Column(String, nullable=False, default=CHANGE_REQUEST_PENDING, index=True)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now())

    decided_at = Column(DateTime(timezone=True), nullable=True)
    decided_by_user_id = Column(Integer, nullable=True)
    decided_by_role = Column(String, nullable=True)
    decision_notes = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class WorkflowAuditLog(Base):
    """Append-only trail of workflow actions (submit, approve, reject, apply)."""

    __tablename__ = "workflow_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String, nullable=False, index=True)
    entity_id = Column(Integer, nullable=False, index=True)
    action = Column(String, nullable=False, index=True)
    actor_user_id = Column(Integer, nullable=True)
    actor_role = Column(String, nullable=True)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
