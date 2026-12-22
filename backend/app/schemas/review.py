from pydantic import BaseModel, Field, ConfigDict
from typing import Optional
from datetime import datetime


class ReviewBase(BaseModel):
    experience_id: int
    rating: int = Field(..., ge=1, le=5)
    title: Optional[str] = None
    comment: Optional[str] = None


class ReviewCreate(ReviewBase):
    # A guide-profile review targets the guide; the experience is taken from
    # the traveller's completed booking with that guide.
    experience_id: Optional[int] = None
    guide_id: Optional[int] = None
    booking_id: Optional[int] = None


class ReviewUpdate(BaseModel):
    rating: Optional[int] = Field(None, ge=1, le=5)
    title: Optional[str] = None
    comment: Optional[str] = None


class ReviewResponse(ReviewBase):
    id: int
    booking_id: Optional[int] = None
    guide_id: Optional[int] = None
    user_id: int
    status: str = "published"
    user_name: Optional[str] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class CanReviewResponse(BaseModel):
    can_review: bool
    booking_id: Optional[int] = None
    reason: Optional[str] = None
