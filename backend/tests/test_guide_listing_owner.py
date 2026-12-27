"""A guide-owned listing puts its own guide in "Who you'll meet"."""

from app.core.roles import GUIDE
from app.models.guide import Guide
from app.models.guide_listing import GuideListing
from app.models.host_guide import HostGuide
from app.models.user import User


def _user(db, email: str) -> User:
    user = User(
        email=email,
        firstName="Guide",
        lastName="Test",
        hashed_password="not-a-real-hash",
        role=GUIDE,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _catalog_guide(db, name: str) -> Guide:
    guide = Guide(
        name=name,
        image="https://example.com/guide.jpg",
        role="Experience Guide",
        rating=4.9,
        reviews=3,
        bio="",
        languages=["English"],
        cities=["Kathmandu"],
        gallery=[],
        is_active=True,
    )
    db.add(guide)
    db.commit()
    db.refresh(guide)
    return guide


def _listing(db, owner: User, city: str = "Kathmandu", **overrides) -> GuideListing:
    data = {
        "guide_user_id": owner.id,
        "title": "Owned Walk",
        "category": "tour",
        "city": city,
        "description": "A walk led by the guide who listed it.",
        "duration": "2 hours",
        "price": 50.0,
        "max_guests": 8,
        "is_active": True,
    }
    data.update(overrides)
    listing = GuideListing(**data)
    db.add(listing)
    db.commit()
    db.refresh(listing)
    return listing


def _link(db, host: User, guide_user: User, catalog_guide_id: int) -> None:
    db.add(
        HostGuide(
            host_id=host.id,
            guide_user_id=guide_user.id,
            guide_id=catalog_guide_id,
            full_name="Linked Guide",
            email=guide_user.email,
            documents=[],
            status="active",
        )
    )
    db.commit()


def _guides(client, listing: GuideListing) -> list[dict]:
    response = client.get(f"/api/v1/experiences/guide-{listing.id}")
    assert response.status_code == 200, response.text
    return response.json().get("guides", [])


def test_guide_listing_exposes_its_owner(client, db_session):
    owner = _user(db_session, "owner-listing@example.com")
    catalog = _catalog_guide(db_session, "Owner Guide")
    _link(db_session, owner, owner, catalog.id)

    guides = _guides(client, _listing(db_session, owner))

    assert [guide["id"] for guide in guides] == [catalog.id]
    assert guides[0]["userId"] == owner.id


def test_unlinked_owner_still_leads_her_listing(client, db_session):
    owner = _user(db_session, "unlinked-owner@example.com")

    guides = _guides(client, _listing(db_session, owner))

    # The account id is what the booking path resolves back to this guide.
    assert [guide["id"] for guide in guides] == [owner.id]
    assert guides[0]["userId"] == owner.id


def test_owner_is_hidden_when_her_account_id_belongs_to_another_guide(
    client, db_session
):
    owner = _user(db_session, "claimed-id-owner@example.com")
    other = _user(db_session, "claims-that-id@example.com")
    # A catalog profile id equal to the owner's account id is linked to a
    # different account, so that id would resolve to the wrong guide.
    _link(db_session, owner, other, owner.id)

    assert _guides(client, _listing(db_session, owner)) == []


def test_owner_keeps_her_card_when_the_link_points_back_to_her(client, db_session):
    owner = _user(db_session, "self-linked-owner@example.com")
    _link(db_session, owner, owner, owner.id)

    assert [guide["id"] for guide in _guides(client, _listing(db_session, owner))] == [
        owner.id
    ]


def test_guide_listing_experience_keeps_its_city(client, db_session):
    owner = _user(db_session, "pokhara-owner@example.com")
    listing = _listing(db_session, owner, city="Pokhara")

    detail = client.get(f"/api/v1/experiences/guide-{listing.id}")
    assert detail.status_code == 200, detail.text
    assert detail.json()["city"] == "Pokhara"

    feed = client.get("/api/v1/experiences")
    assert feed.status_code == 200, feed.text
    row = next(
        item for item in feed.json() if item["slug"] == f"guide-{listing.id}"
    )
    assert row["city"] == "Pokhara"


def test_guide_listing_experience_returns_detail_fields(client, db_session):
    owner = _user(db_session, "detail-fields-owner@example.com")
    itinerary = "Morning: walk along Phewa Lake.\nAfternoon: visit the old village."
    listing = _listing(
        db_session,
        owner,
        city="Pokhara",
        category="specialized",
        area="Lakeside",
        difficulty="Moderate",
        meeting_point="Phewa Lake gate",
        itinerary=itinerary,
    )
    expected = {
        "category": "Workshop",
        "area": "Lakeside",
        "difficulty": "Moderate",
        "meetingPoint": "Phewa Lake gate",
        "itinerary": itinerary,
    }

    detail = client.get(f"/api/v1/experiences/guide-{listing.id}")
    assert detail.status_code == 200, detail.text
    for key, value in expected.items():
        assert detail.json()[key] == value

    feed = client.get("/api/v1/experiences")
    assert feed.status_code == 200, feed.text
    row = next(
        item for item in feed.json() if item["slug"] == f"guide-{listing.id}"
    )
    for key, value in expected.items():
        assert row[key] == value
