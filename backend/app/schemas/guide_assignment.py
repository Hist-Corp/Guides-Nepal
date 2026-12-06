"""Schemas for guide-specific assignment edits and their approval workflow."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

# Manager decisions accepted by the API.  ``request_changes`` is the wording
# used by the UI; ``changes_requested`` is the stored status.  Both are
# accepted and normalised by the service.
Decision = Literal[
    "approved",
    "rejected",
    "changes_requested",
    "request_changes",
    "approve",
    "reject",
]

# Fields the guide may change on an assignment they do not own.
ASSIGNMENT_EDITABLE_FIELDS = (
    "guide_bio",
    "languages",
    "notes",
    "availability",
    "certifications",
    "max_guests",
)


class GuideAssignmentDetailsUpdate(BaseModel):
    """The guide-managed portion of an assignment.

    ``extra="forbid"`` is the first layer of the field allowlist: a body that
    tries to write ``experience_id``, ``guide_user_id``, ``host_id`` or
    ``province`` is rejected with 422 instead of being silently ignored.
    """

    model_config = ConfigDict(extra="forbid")

    guide_bio: Optional[str] = Field(default=None, max_length=5000)
    languages: Optional[List[str]] = Field(default=None, max_length=12)
    notes: Optional[str] = Field(default=None, max_length=5000)
    availability: Optional[str] = Field(default=None, max_length=2000)
    certifications: Optional[List[str]] = Field(default=None, max_length=20)
    max_guests: Optional[int] = Field(default=None, ge=1, le=100)


class GuideAssignmentChangeRequestCreate(GuideAssignmentDetailsUpdate):
    """A guide creating an edit.

    ``submit=False`` stores a server-side draft so closing the tab never loses
    work; the default submits immediately for existing clients.
    """

    submit: bool = True
    request_note: Optional[str] = Field(default=None, max_length=2000)


class GuideAssignmentChangeRequestUpdate(GuideAssignmentDetailsUpdate):
    """Rewrite a draft, or a request the manager sent back for changes."""

    request_note: Optional[str] = Field(default=None, max_length=2000)


class GuideAssignmentChangeRequestResponse(BaseModel):
    id: int
    reference: Optional[str] = None
    assignment_id: int
    guide_user_id: int
    province: Optional[str] = None
    base_version: int = 0
    previous_values: dict
    proposed_values: dict
    before_snapshot: dict = {}
    after_snapshot: dict = {}
    request_note: Optional[str] = None
    status: str
    submitted_at: Optional[datetime] = None
    decided_at: Optional[datetime] = None
    decided_by_user_id: Optional[int] = None
    decided_by_role: Optional[str] = None
    decision_notes: Optional[str] = None
    applied_at: Optional[datetime] = None
    applied_version: Optional[int] = None
    withdrawn_at: Optional[datetime] = None
    created_at: Optional[datetime] = None
    experience_name: Optional[str] = None
    experience_id: Optional[int] = None

    class Config:
        from_attributes = True


class GuideAssignmentReviewRequest(BaseModel):
    """A Regional Manager's decision on a pending change request.

    ``status`` is kept for the existing Review button; ``decision`` is the
    documented payload.  Exactly one of them must be supplied.
    """

    model_config = ConfigDict(extra="forbid")

    status: Optional[Decision] = None
    decision: Optional[Decision] = None
    decision_notes: Optional[str] = Field(default=None, max_length=2000)
    note: Optional[str] = Field(default=None, max_length=2000)
    expected_version: Optional[int] = None
    idempotency_key: Optional[str] = Field(default=None, max_length=64)
