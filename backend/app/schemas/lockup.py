"""Request schemas for experience lockup periods and exception requests."""

from datetime import date
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


class LockupUpsert(BaseModel):
    """Create or update the lockup rule for one experience."""

    lockup_days: int = Field(ge=0, le=365)
    experience_start_date: Optional[date] = None
    is_active: bool = True


class LockupExceptionCreate(BaseModel):
    """A guide's request to open an interval inside a locked period."""

    experience_id: int = Field(gt=0)
    interval_start: date
    interval_end: date
    # A formal reason is mandatory.  The 10-character floor stops empty or
    # placeholder reasons such as "x" from reaching the review queue.
    reason: str = Field(min_length=10, max_length=4000)

    @field_validator("reason")
    @classmethod
    def _reason_must_be_formal(cls, value: str) -> str:
        cleaned = (value or "").strip()
        if len(cleaned) < 10:
            raise ValueError("A formal reason of at least 10 characters is required.")
        return cleaned


class LockupDecision(BaseModel):
    """Content Manager decision on one exception request."""

    action: Literal["approve", "reject", "deny"]
    notes: Optional[str] = Field(default=None, max_length=4000)
    # Manual override: the manager may open a narrower (or adjusted) interval
    # inside the locked window instead of the exact requested range.
    override_start: Optional[date] = None
    override_end: Optional[date] = None


class LockupRevoke(BaseModel):
    """Content Manager revocation of an approved override."""

    notes: Optional[str] = Field(default=None, max_length=4000)
