"""Public agency listings for the "Who you'll meet" section.

A traveller can pick an individual guide or the agency that offers the
experience; the agency card carries the guides it would assign, so choosing one
still ends in a normal guide-backed booking.  Agency availability comes from the
agency's own calendar, not from its guides' calendars.
"""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.v1.bookings import TRAVELER_OR_GUIDE
from app.core.database import get_db
from app.models.user import User
from app.schemas.agency import AgencyResponse
from app.services.agency_availability_service import AgencyAvailabilityService
from app.services.agency_service import (
    agency_catalog_guide_ids,
    get_agency,
    list_agencies,
)
from app.services.guide_availability_service import _nights, as_date

router = APIRouter(prefix="/agencies", tags=["agencies"])


@router.get("", response_model=list[AgencyResponse])
def list_experience_agencies(
    experience_id: Optional[int] = Query(default=None, ge=1),
    date: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    checkout: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
) -> list[dict]:
    """Active agencies that staff this experience (or all, without a filter)."""
    return list_agencies(db, experience_id, date=date, checkout=checkout)


@router.get("/{agency_id}", response_model=AgencyResponse)
def get_experience_agency(
    agency_id: int,
    experience_id: Optional[int] = Query(default=None, ge=1),
    db: Session = Depends(get_db),
) -> dict:
    """Fresh public profile of one agency, for the experience booking page."""
    card = get_agency(db, agency_id, experience_id)
    if card is None:
        raise HTTPException(status_code=404, detail="Agency not found")
    return card


@router.get("/{agency_id}/availability")
def agency_availability(
    agency_id: int,
    experience_id: int = Query(ge=1),
    date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"),
    checkout: Optional[str] = Query(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(TRAVELER_OR_GUIDE),
) -> dict:
    """Whether the agency opened the whole stay on its own calendar."""
    if not agency_catalog_guide_ids(db, agency_id, experience_id):
        return {"available": False, "remaining": 0, "price_per_person": None}

    service = AgencyAvailabilityService(db)
    try:
        first = as_date(date)
        last = as_date(checkout) if checkout else None
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    nights = _nights(first, last)
    entries = service.calendar(agency_id, nights[0], nights[-1], experience_id)
    if len(entries) != len(nights) or any(e["status"] != "available" for e in entries):
        return {"available": False, "remaining": 0, "price_per_person": None}
    first_entry = entries[0]
    return {
        "available": True,
        "remaining": first_entry["remaining"],
        "price_per_person": first_entry["price_per_person"],
    }
