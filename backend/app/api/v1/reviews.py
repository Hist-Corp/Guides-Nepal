from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.roles import TRAVELER
from app.models.booking import Booking, BookingStatus
from app.models.review import Review
from app.models.review_audit import ReviewAudit
from app.models.user import User
from app.schemas.review import (
    ReviewCreate,
    ReviewUpdate,
    ReviewResponse,
    CanReviewResponse,
)

router = APIRouter()


def _booking_matches(
    user: User,
    *,
    experience_id: Optional[int] = None,
    guide_id: Optional[int] = None,
    booking_id: Optional[int] = None,
) -> list:
    """Filters for the traveller's completed booking that already took place."""
    filters = [
        Booking.user_id == user.id,
        Booking.status == BookingStatus.completed,
        or_(
            Booking.completed_at.is_(None),
            Booking.completed_at <= datetime.now(timezone.utc).replace(tzinfo=None),
        ),
    ]
    if booking_id is not None:
        filters.append(Booking.id == booking_id)
    if experience_id is not None:
        filters.append(Booking.experience_id == experience_id)
    if guide_id is not None:
        filters.append(Booking.guide_user_id == guide_id)
    return filters


def _existing_review(
    db: Session, user: User, booking: Booking, experience_id: int
) -> Optional[Review]:
    """One review per booking, and one per traveller and experience."""
    return (
        db.query(Review)
        .filter(
            or_(
                Review.booking_id == booking.id,
                (Review.user_id == user.id) & (Review.experience_id == experience_id),
            )
        )
        .first()
    )


def _require_traveler(current_user: User) -> User:
    if current_user.role != TRAVELER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only travellers can leave reviews.",
        )
    return current_user


@router.get("/", response_model=List[ReviewResponse])
def list_reviews(
    experience_id: Optional[int] = Query(
        None, description="Experience to list reviews for."
    ),
    guide_id: Optional[int] = Query(None, description="Guide to list reviews for."),
    db: Session = Depends(get_db),
) -> List[Review]:
    """Public: list all reviews for an experience or guide (newest first)."""
    q = db.query(Review).options(joinedload(Review.user))
    q = q.filter(Review.deleted_at.is_(None))
    if experience_id is not None:
        q = q.filter(Review.experience_id == experience_id)
    if guide_id is not None:
        q = q.filter(Review.guide_id == guide_id)
    return q.order_by(Review.created_at.desc()).all()


@router.get("/me", response_model=List[ReviewResponse])
def my_reviews(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[Review]:
    """Reviews left by the currently authenticated traveller."""
    _require_traveler(current_user)
    return (
        db.query(Review)
        .filter(Review.user_id == current_user.id)
        .order_by(Review.created_at.desc())
        .all()
    )


@router.get("/can-review", response_model=CanReviewResponse)
def can_review(
    experience_id: Optional[int] = Query(
        None, description="Experience to check eligibility for."
    ),
    guide_id: Optional[int] = Query(
        None, description="Guide to check eligibility for."
    ),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CanReviewResponse:
    """Tell the frontend whether the current traveller may review a target.

    A traveller may review only when they have at least one completed booking for
    the experience (or for the guide, from a profile page) and have not already
    left a review.
    """
    _require_traveler(current_user)

    if experience_id is None and guide_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide an experience_id or a guide_id.",
        )

    booking = (
        db.query(Booking)
        .filter(
            *_booking_matches(
                current_user, experience_id=experience_id, guide_id=guide_id
            )
        )
        .first()
    )
    if not booking:
        return CanReviewResponse(
            can_review=False,
            reason="You can only review experiences you have taken.",
        )

    if _existing_review(db, current_user, booking, booking.experience_id):
        return CanReviewResponse(
            can_review=False,
            reason="You have already reviewed this experience.",
        )

    return CanReviewResponse(can_review=True, booking_id=booking.id)


@router.post("/", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: ReviewCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Review:
    """Leave a review for an experience, or for a guide from their profile.

    Restricted to travellers who have a completed booking for the experience
    (or for the guide) and who have not already reviewed it.
    """
    _require_traveler(current_user)

    if payload.experience_id is None and payload.guide_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide an experience_id or a guide_id.",
        )

    # A guide-profile review sends guide_id; the experience then comes from the
    # traveller's own completed booking with that guide.
    booking = (
        db.query(Booking)
        .filter(
            *_booking_matches(
                current_user,
                experience_id=payload.experience_id,
                guide_id=payload.guide_id,
                booking_id=payload.booking_id,
            )
        )
        .first()
    )
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only review experiences you have taken.",
        )

    experience_id = payload.experience_id or booking.experience_id

    if _existing_review(db, current_user, booking, experience_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already reviewed this experience.",
        )

    review = Review(
        booking_id=booking.id,
        experience_id=experience_id,
        guide_id=getattr(booking, "guide_user_id", None),
        user_id=current_user.id,
        rating=payload.rating,
        title=payload.title,
        comment=payload.comment,
        status="published",
    )
    db.add(review)
    db.flush()
    audit = ReviewAudit(
        review_id=review.id,
        actor_id=current_user.id,
        action="created",
        notes="live publish",
    )
    db.add(audit)
    db.commit()
    db.refresh(review)
    return review


@router.put("/{review_id}", response_model=ReviewResponse)
def update_review(
    review_id: int,
    payload: ReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Review:
    """Edit your own review."""
    _require_traveler(current_user)

    review = db.query(Review).filter(Review.id == review_id).first()
    if not review:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Review not found"
        )
    if review.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own reviews.",
        )

    if payload.rating is not None:
        review.rating = payload.rating
    if payload.title is not None:
        review.title = payload.title
    if payload.comment is not None:
        review.comment = payload.comment
    audit = ReviewAudit(review_id=review.id, actor_id=current_user.id, action="edited")
    db.add(audit)
    db.commit()
    db.refresh(review)
    return review


@router.delete("/{review_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_review(
    review_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete your own review."""
    _require_traveler(current_user)

    review = db.query(Review).filter(Review.id == review_id).first()
    if not review:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Review not found"
        )
    if review.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own reviews.",
        )

    from datetime import datetime, timezone

    review.deleted_at = datetime.now(timezone.utc).replace(tzinfo=None)
    review.status = "hidden"
    audit = ReviewAudit(
        review_id=review.id,
        actor_id=current_user.id,
        action="deleted",
        notes="soft delete",
    )
    db.add(audit)
    db.commit()
    return None
