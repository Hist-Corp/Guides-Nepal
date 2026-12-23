"""Regression tests for the local trek/hike calendar and booking paths.

All twelve treks and hikes live in the frontend trek catalogue with their own
raw experience ids, so their availability depends on the seed linking their
local guides to those ids. Routes 1-10 were moved to ids 311-320 so they no
longer share the Kathmandu city tours' ids 1-10.
"""

from datetime import date, timedelta

import pytest

from app.models.guide import Guide
from app.models.host_guide import HostGuide
from app.models.user import User
from app.schemas.booking import BookingCreate
from app.services.booking_service import BookingService
from app.services.guide_availability_service import (
    GuideAvailabilityService,
    invalidate_availability_cache,
)
from scripts.seed_city_availability import (
    TREK_TOURS,
    ensure_experience_guides,
)

OPEN_DAY = date.today() + timedelta(days=7)
SECOND_OPEN_DAY = OPEN_DAY + timedelta(days=1)

HIKES = [
    pytest.param(
        "Shivapuri",
        11,
        "Shivapuri National Park Hike",
        29.0,
        [(198, "Dorje"), (267, "Tashi")],
        id="shivapuri",
    ),
    pytest.param(
        "Nagarkot",
        12,
        "Nagarkot to Dhulikhel Ridge Hike",
        99.0,
        [(321, "Nima"), (156, "Mingma")],
        id="nagarkot-dhulikhel",
    ),
    pytest.param(
        "TrekRoutes",
        311,
        "Everest Base Camp Trek",
        899.0,
        [(445, "Lhakpa"), (342, "Tenzin"), (321, "Nima")],
        id="everest-base-camp",
    ),
    pytest.param(
        "TrekRoutes",
        312,
        "Annapurna Base Camp Trek",
        549.0,
        [(287, "Pema"), (342, "Tenzin")],
        id="annapurna-base-camp",
    ),
    pytest.param(
        "TrekRoutes",
        313,
        "Annapurna Circuit Trek",
        749.0,
        [(287, "Pema"), (156, "Mingma")],
        id="annapurna-circuit",
    ),
    pytest.param(
        "TrekRoutes",
        314,
        "Ghorepani Poon Hill Trek",
        349.0,
        [(203, "Pasang"), (321, "Nima")],
        id="ghorepani-poon-hill",
    ),
    pytest.param(
        "TrekRoutes",
        315,
        "Langtang Valley Trek",
        649.0,
        [(198, "Dorje"), (342, "Tenzin")],
        id="langtang-valley",
    ),
    pytest.param(
        "TrekRoutes",
        316,
        "Mardi Himal Trek",
        499.0,
        [(287, "Pema"), (203, "Pasang")],
        id="mardi-himal",
    ),
    pytest.param(
        "TrekRoutes",
        317,
        "Sarangkot Sunrise Hike",
        45.0,
        [(321, "Nima"), (287, "Pema")],
        id="sarangkot-sunrise",
    ),
    pytest.param(
        "TrekRoutes",
        318,
        "Changu Narayan Hike",
        39.0,
        [(198, "Dorje"), (203, "Pasang")],
        id="changu-narayan",
    ),
    pytest.param(
        "TrekRoutes",
        319,
        "Khopra Ridge Trek",
        629.0,
        [(203, "Pasang"), (198, "Dorje"), (287, "Pema")],
        id="khopra-ridge",
    ),
    pytest.param(
        "TrekRoutes",
        320,
        "Helambu & Gosainkunda Trek",
        529.0,
        [(267, "Tashi"), (342, "Tenzin")],
        id="helambu-gosainkunda",
    ),
]


def _user(db, email: str, role: str, first_name: str) -> User:
    user = User(
        email=email,
        firstName=first_name,
        lastName="Test",
        hashed_password="not-a-real-hash",
        role=role,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _seed_hike(db, key, hike_id, profiles, price):
    host = _user(db, f"hike-{hike_id}-host@example.com", "host", "Host")
    traveller = _user(db, f"hike-{hike_id}-traveller@example.com", "traveler", "Traveller")
    accounts = []
    for profile_id, name in profiles:
        account = _user(db, f"hike-{hike_id}-{name.lower()}@example.com", "guide", name)
        accounts.append(account)
        db.add(
            Guide(
                id=profile_id,
                name=name,
                image="/images/placeholder.svg",
                role="Local Guide",
                bio="Leads this hike.",
                languages=["English", "Nepali"],
                cities=["Kathmandu"],
                is_active=True,
            )
        )
        db.commit()
        db.add(
            HostGuide(
                host_id=host.id,
                guide_user_id=account.id,
                guide_id=profile_id,
                full_name=name,
                email=account.email,
                status="active",
            )
        )
        db.commit()

    assert TREK_TOURS[key][hike_id] == (price, [pid for pid, _ in profiles])
    assert ensure_experience_guides(db, hike_id, [pid for pid, _ in profiles]) == len(
        profiles
    )

    availability = GuideAvailabilityService(db)
    for index, account in enumerate(accounts):
        day = OPEN_DAY if index == 0 else SECOND_OPEN_DAY
        availability.set_dates(
            account.id,
            [day.isoformat()],
            "available",
            experience_id=hike_id,
            max_slots=4,
            price_per_person=price,
        )
    invalidate_availability_cache()
    return traveller, profiles[1][0]


@pytest.mark.parametrize("key,hike_id,title,price,profiles", HIKES)
def test_hike_opens_its_assigned_guides_dates(
    db_session, key, hike_id, title, price, profiles
):
    _seed_hike(db_session, key, hike_id, profiles, price)
    service = BookingService(db_session)

    unavailable = service.unavailable_dates(
        OPEN_DAY.year, OPEN_DAY.month, experience_id=hike_id
    )
    assert OPEN_DAY.isoformat() not in unavailable
    assert SECOND_OPEN_DAY.isoformat() not in unavailable
    assert len(unavailable) > 0

    detail = service.month_detail(
        OPEN_DAY.year, OPEN_DAY.month, experience_id=hike_id
    )
    assert detail[OPEN_DAY.isoformat()]["price_per_person"] == price
    assert detail[OPEN_DAY.isoformat()]["remaining"] == 4

    second_guide_id = profiles[1][0]
    assert (
        service.availability_for_date(
            OPEN_DAY.isoformat(), guide_id=second_guide_id, experience_id=hike_id
        )["available"]
        is False
    )
    assert service.availability_for_date(
        SECOND_OPEN_DAY.isoformat(), guide_id=second_guide_id, experience_id=hike_id
    )["available"] is True


@pytest.mark.parametrize("key,hike_id,title,price,profiles", HIKES)
def test_hike_booking_succeeds_for_its_guide(
    db_session, key, hike_id, title, price, profiles
):
    traveller, second_guide_id = _seed_hike(
        db_session, key, hike_id, profiles, price
    )
    booking = BookingService(db_session).create_booking(
        traveller.id,
        BookingCreate(
            experience_id=hike_id,
            experience_title=title,
            city="Kathmandu",
            date=SECOND_OPEN_DAY,
            guests=1,
            price=price,
            guide_id=second_guide_id,
        ),
    )
    assert booking.experience_id == hike_id
    assert booking.guide_user_id is not None
    assert booking.status.value == "upcoming"


@pytest.mark.parametrize("key,hike_id,title,price,profiles", HIKES)
def test_public_guide_calendar_accepts_hike_experience_id(
    client, db_session, key, hike_id, title, price, profiles
):
    _seed_hike(db_session, key, hike_id, profiles, price)
    second_guide_id = profiles[1][0]
    response = client.get(
        f"/api/v1/guides/{second_guide_id}/availability"
        f"?year={SECOND_OPEN_DAY.year}&month={SECOND_OPEN_DAY.month}"
        f"&experience_ids={hike_id}"
    )
    assert response.status_code == 200, response.text
    days = {day["date"]: day["status"] for day in response.json()["days"]}
    assert days[SECOND_OPEN_DAY.isoformat()] == "available"
