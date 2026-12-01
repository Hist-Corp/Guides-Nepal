"""Schemas for guide-specific assignment edits and their approval workflow."""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

Decision = Literal["approved", "rejected"]

# Fields the guide may change on an assignment they do not own.
ASSIGNMENT_EDITABLE_FIELDS = (
    "guide_bio",
    "languages",
    "notes",
    "availability",
    "certifications",
)


class GuideAssignmentDetailsUpdate(BaseModel):
    """The guide-managed portion of an assignment.

    Only these five fields are ever proposed or applied; ownership, price and
    scheduling stay with the Regional Manager.
    """

    guide_bio: Optional[str] = Field(default=None, max_length=5000)
    languages: Optional[List[str]] = None
    notes: Optional[str] = Field(default=None, max_length=5000)
    availability: Optional[str] = Field(default=None, max_length=2000)
    certifications: Optional[List[str]] = None


class GuideAssignmentChangeRequestCreate(GuideAssignmentDetailsUpdate):
    """A guide submitting an edit for approval."""


class GuideAssignmentChangeRequestResponse(BaseModel):
    id: int
    assignment_id: int
    guide_user_id: int
    previous_values: dict
    proposed_values: dict
    status: str
    submitted_at: Optional[datetime] = None
    decided_at: Optional[datetime] = None
    decided_by_user_id: Optional[int] = None
    decided_by_role: Optional[str] = None
    decision_notes: Optional[str] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class GuideAssignmentReviewRequest(BaseModel):
    """A Regional Manager's decision on a pending change request."""

    status: Decision
    decision_notes: Optional[str] = Field(default=None, max_length=2000)
