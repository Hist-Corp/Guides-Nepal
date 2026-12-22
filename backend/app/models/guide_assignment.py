"""Guide-specific data on an experience assignment, and its approval workflow.

A guide is linked to an experience by a ``host_experience_guides`` row that a
Regional Manager owns.  The assignment itself must not be altered by the guide,
so the fields a guide contributes live in a side table keyed by the assignment
(:class:`GuideExperienceAssignmentDetails`).

Guides never write that table directly.  An edit is stored as a
:class:`GuideAssignmentChangeRequest` holding the frozen before/after values;
the live row is only written when a Regional Manager approves, which is what
keeps unpublished edits off the traveller-facing pages.

The change request follows the lifecycle documented in the TRD:

    draft -> pending -> approved (applied in the same transaction)
                     -> changes_requested -> pending
                     -> rejected
    any open state    -> withdrawn
    pending           -> cancelled (system, experience removed)

:class:`GuideExperienceAssignmentVersion` records every committed state so an
approval is never a blind overwrite and history survives later edits.
:class:`WorkflowAuditLog` is the append-only trail for every transition.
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

STATUS_DRAFT = "draft"
STATUS_PENDING = "pending"
STATUS_CHANGES_REQUESTED = "changes_requested"
STATUS_APPROVED = "approved"
STATUS_APPLIED = "applied"
STATUS_REJECTED = "rejected"
STATUS_WITHDRAWN = "withdrawn"
STATUS_CANCELLED = "cancelled"

# Backwards-compatible aliases (older code and stored rows use these names).
CHANGE_REQUEST_PENDING = STATUS_PENDING
CHANGE_REQUEST_APPROVED = STATUS_APPROVED
CHANGE_REQUEST_REJECTED = STATUS_REJECTED

# A change request is "open" while it still blocks a second edit of the same
# assignment: drafts, requests awaiting review, and requests sent back to the
# guide for rework.
OPEN_STATUSES = frozenset({STATUS_DRAFT, STATUS_PENDING, STATUS_CHANGES_REQUESTED})
# Statuses a guide may still edit or withdraw.
GUIDE_EDITABLE_STATUSES = frozenset({STATUS_DRAFT, STATUS_CHANGES_REQUESTED})
WITHDRAWABLE_STATUSES = frozenset(
    {STATUS_DRAFT, STATUS_PENDING, STATUS_CHANGES_REQUESTED}
)
TERMINAL_STATUSES = frozenset(
    {
        STATUS_APPROVED,
        STATUS_REJECTED,
        STATUS_WITHDRAWN,
        STATUS_CANCELLED,
    }
)

CHANGE_REQUEST_STATUSES = frozenset(
    OPEN_STATUSES | TERMINAL_STATUSES | {STATUS_APPLIED}
)

# The fields a guide owns on an assignment.  Kept here as well as in the
# schemas so the service can reject anything a client invents.
GUIDE_EDITABLE_FIELDS = (
    "guide_bio",
    "languages",
    "notes",
    "availability",
    "certifications",
    "max_guests",
)


class GuideExperienceAssignmentDetails(Base):
    """Live, guide-contributed information for one assignment."""

    __tablename__ = "guide_experience_assignment_details"
    __table_args__ = (
        UniqueConstraint(
            "assignment_id", name="uq_guide_assignment_details_assignment"
        ),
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
    max_guests = Column(Integer, nullable=True)

    # Optimistic-lock token for the live row.  Every approved change
    # increments it, and a change request records the version it was built
    # from, so a stale approval can never silently overwrite a newer edit.
    row_version = Column(Integer, nullable=False, default=0)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class GuideAssignmentChangeRequest(Base):
    """A guide's proposed edit to their own assignment details.

    ``previous_values`` / ``proposed_values`` hold the changed fields only and
    power the reviewer's side-by-side comparison.  ``before_snapshot`` and
    ``after_snapshot`` hold the complete editable state, frozen when the
    request is submitted, so the reviewer's record never drifts when live data
    changes later.
    """

    __tablename__ = "guide_assignment_change_requests"

    id = Column(Integer, primary_key=True, index=True)
    reference = Column(String(24), nullable=True, unique=True, index=True)
    assignment_id = Column(
        Integer,
        ForeignKey("host_experience_guides.id"),
        nullable=False,
        index=True,
    )
    guide_user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    # Frozen at submission: the region responsible when the request was filed.
    province = Column(String(60), nullable=True, index=True)
    # Assignment-details row_version the request was built from.
    base_version = Column(Integer, nullable=False, default=0)

    previous_values = Column(JSON, nullable=False, default=dict)
    proposed_values = Column(JSON, nullable=False, default=dict)
    before_snapshot = Column(JSON, nullable=False, default=dict)
    after_snapshot = Column(JSON, nullable=False, default=dict)

    request_note = Column(Text, nullable=True)
    status = Column(String, nullable=False, default=STATUS_PENDING, index=True)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now())

    decided_at = Column(DateTime(timezone=True), nullable=True)
    decided_by_user_id = Column(Integer, nullable=True)
    decided_by_role = Column(String, nullable=True)
    decision_notes = Column(Text, nullable=True)
    applied_at = Column(DateTime(timezone=True), nullable=True)
    applied_version = Column(Integer, nullable=True)
    withdrawn_at = Column(DateTime(timezone=True), nullable=True)

    # Replaying the same decision request returns the first outcome instead of
    # applying twice (double-click / network retry).
    idempotency_key = Column(String(64), nullable=True, unique=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class GuideExperienceAssignmentVersion(Base):
    """Immutable snapshot of assignment details after a committed change."""

    __tablename__ = "guide_experience_assignment_versions"
    __table_args__ = (
        UniqueConstraint(
            "assignment_id", "version", name="uq_guide_assignment_version"
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    assignment_id = Column(
        Integer,
        ForeignKey("host_experience_guides.id"),
        nullable=False,
        index=True,
    )
    version = Column(Integer, nullable=False)
    snapshot = Column(JSON, nullable=False, default=dict)
    change_request_id = Column(
        Integer, ForeignKey("guide_assignment_change_requests.id"), nullable=True
    )
    created_by_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class WorkflowAuditLog(Base):
    """Append-only trail of workflow actions (submit, approve, reject, apply)."""

    __tablename__ = "workflow_audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    entity_type = Column(String, nullable=False, index=True)
    entity_id = Column(Integer, nullable=False, index=True)
    action = Column(String, nullable=False, index=True)
    from_status = Column(String, nullable=True)
    to_status = Column(String, nullable=True)
    actor_user_id = Column(Integer, nullable=True)
    actor_role = Column(String, nullable=True)
    request_id = Column(String(64), nullable=True)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
