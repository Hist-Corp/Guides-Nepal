"""Tests for the guide assignment edit workflow (My Listed Experiences)."""

import pytest

from app.core.roles import ADMIN, GUIDE, HOST, REGIONAL_HEAD
from app.core.security import create_access_token, get_password_hash
from app.models.booking import HostExperience
from app.models.guide import Guide
from app.models.guide_assignment import (
    GuideAssignmentChangeRequest,
    GuideExperienceAssignmentDetails,
    WorkflowAuditLog,
)
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User


def _user(db_session, email, role, region=None) -> User:
    user = User(
        email=email,
        hashed_password=get_password_hash("Passw0rd!23"),
        firstName=email.split("@")[0].title(),
        lastName="Tester",
        role=role,
        region=region,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def _bearer(user: User) -> dict:
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _guide(db_session, email, region="Bagmati") -> tuple[User, Guide]:
    user = _user(db_session, email, GUIDE, region)
    profile = Guide(
        name=f"Guide {email}",
        image="https://example.com/g.jpg",
        role="Cultural Guide",
        bio="A knowledgeable local guide.",
    )
    db_session.add(profile)
    db_session.commit()
    db_session.refresh(profile)
    db_session.add(
        HostGuide(
            host_id=1,
            guide_user_id=user.id,
            guide_id=profile.id,
            full_name=f"Guide {email}",
            email=email,
            region=region,
            documents=[],
        )
    )
    db_session.commit()
    return user, profile


def _experience(db_session, host, title, category="Cooking Class", city="Kathmandu"):
    exp = HostExperience(
        host_id=host.id,
        title=title,
        slug=title.lower().replace(" ", "-"),
        city=city,
        category=category,
        description=f"{title} description",
        price=45.0,
        duration="3 hours",
    )
    db_session.add(exp)
    db_session.commit()
    db_session.refresh(exp)
    return exp


def _assign(db_session, host, profile, experience):
    row = HostExperienceGuide(
        host_id=host.id,
        experience_id=experience.id,
        guide_id=profile.id,
        is_primary=True,
    )
    db_session.add(row)
    db_session.commit()
    db_session.refresh(row)
    return row


@pytest.fixture
def scenario(db_session):
    host = _user(db_session, "host@example.com", HOST, "Bagmati")
    rm = _user(db_session, "rm@example.com", REGIONAL_HEAD, "Bagmati")
    other_rm = _user(db_session, "rm2@example.com", REGIONAL_HEAD, "Gandaki")
    guide, profile = _guide(db_session, "guide@example.com", "Bagmati")
    other_guide, other_profile = _guide(db_session, "other@example.com", "Bagmati")

    cooking = _experience(db_session, host, "Dal Bhat Cooking Class", "Cooking Class")
    trek = _experience(
        db_session, host, "Annapurna Base Camp Trek", "Trekking", "Pokhara"
    )
    unassigned = _experience(db_session, host, "Unrelated Tour", "Cultural Tour")

    assignment = _assign(db_session, host, profile, cooking)
    _assign(db_session, host, other_profile, trek)

    return {
        "host": host,
        "rm": rm,
        "other_rm": other_rm,
        "guide": guide,
        "profile": profile,
        "other_guide": other_guide,
        "assignment": assignment,
        "cooking": cooking,
        "trek": trek,
        "unassigned": unassigned,
    }


def test_my_experiences_only_returns_own_assignments(client, scenario):
    headers = _bearer(scenario["guide"])
    res = client.get("/api/v1/guide/my-experiences", headers=headers)
    assert res.status_code == 200, res.text
    rows = res.json()
    assert [row["experience_name"] for row in rows] == ["Dal Bhat Cooking Class"]

    row = rows[0]
    assert row["assignment_id"] == scenario["assignment"].id
    assert row["experience_type"] == "Cooking Class"
    assert row["category"] == "specialized"
    assert row["location"] == "Kathmandu"
    assert row["status_label"].startswith("Assigned")
    assert row["assigned_guide"]["email"] == "guide@example.com"
    assert row["guide_details"]["languages"] == []
    assert row["pending_request"] is None
    assert row["can_edit"] is True

    # The other guide's trek is not theirs, and neither is the unassigned tour.
    other = client.get(
        "/api/v1/guide/my-experiences", headers=_bearer(scenario["other_guide"])
    ).json()
    assert [row["experience_name"] for row in other] == ["Annapurna Base Camp Trek"]


def test_guide_without_assignments_gets_empty_list(client, db_session):
    guide, _ = _guide(db_session, "fresh@example.com", "Lumbini")
    res = client.get("/api/v1/guide/my-experiences", headers=_bearer(guide))
    assert res.status_code == 200
    assert res.json() == []


def test_submitted_edit_does_not_change_live_data(client, db_session, scenario):
    headers = _bearer(scenario["guide"])
    assignment_id = scenario["assignment"].id

    res = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={
            "guide_bio": "I have cooked Newari food for 12 years.",
            "languages": ["English", "Nepali", "Newari"],
            "availability": "Weekdays",
        },
        headers=headers,
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["status"] == "pending"
    assert body["proposed_values"]["guide_bio"].startswith("I have cooked")
    assert body["previous_values"]["guide_bio"] is None

    # Live data is untouched while the request waits for review.
    rows = client.get("/api/v1/guide/my-experiences", headers=headers).json()
    assert rows[0]["guide_details"]["guide_bio"] is None
    assert rows[0]["pending_request"]["id"] == body["id"]

    audit = db_session.query(WorkflowAuditLog).all()
    assert any(log.action == "change_request_submitted" for log in audit)


def test_duplicate_and_noop_requests_are_rejected(client, db_session, scenario):
    headers = _bearer(scenario["guide"])
    assignment_id = scenario["assignment"].id

    first = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={"notes": "Meet at the old courtyard gate."},
        headers=headers,
    )
    assert first.status_code == 201, first.text

    duplicate = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={"notes": "Second attempt while pending."},
        headers=headers,
    )
    assert duplicate.status_code == 422

    empty = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={"guide_bio": None},
        headers=headers,
    )
    assert empty.status_code == 422


def test_guide_cannot_edit_someone_elses_assignment(client, db_session, scenario):
    headers = _bearer(scenario["other_guide"])
    res = client.post(
        f"/api/v1/guide/my-experiences/{scenario['assignment'].id}/change-requests",
        json={"notes": "not mine"},
        headers=headers,
    )
    assert res.status_code == 404


def test_approval_applies_values_and_logs_audit(client, db_session, scenario):
    assignment_id = scenario["assignment"].id
    created = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={
            "guide_bio": "Approved bio about cooking.",
            "languages": ["English", "Nepali"],
            "certifications": ["Food safety level 2"],
        },
        headers=_bearer(scenario["guide"]),
    )
    assert created.status_code == 201, created.text
    request_id = created.json()["id"]

    queue = client.get(
        "/api/v1/operations/guide-assignment-requests",
        params={"status_filter": "pending"},
        headers=_bearer(scenario["rm"]),
    )
    assert queue.status_code == 200, queue.text
    rows = queue.json()
    assert len(rows) == 1
    assert rows[0]["guide_email"] == "guide@example.com"
    assert rows[0]["previous_values"]["guide_bio"] is None
    assert rows[0]["proposed_values"]["guide_bio"] == "Approved bio about cooking."
    assert rows[0]["submitted_at"]
    assert rows[0]["experience_name"] == "Dal Bhat Cooking Class"

    # A manager from another region sees nothing and cannot decide.
    other_queue = client.get(
        "/api/v1/operations/guide-assignment-requests",
        headers=_bearer(scenario["other_rm"]),
    )
    assert other_queue.status_code == 200
    assert other_queue.json() == []

    forbidden = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{request_id}/review",
        json={"status": "approved"},
        headers=_bearer(scenario["other_rm"]),
    )
    assert forbidden.status_code == 403

    approved = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{request_id}/review",
        json={"status": "approved"},
        headers=_bearer(scenario["rm"]),
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    rows = client.get(
        "/api/v1/guide/my-experiences", headers=_bearer(scenario["guide"])
    ).json()
    assert rows[0]["guide_details"]["guide_bio"] == "Approved bio about cooking."
    assert rows[0]["guide_details"]["certifications"] == ["Food safety level 2"]
    assert rows[0]["pending_request"] is None
    assert rows[0]["last_decision"]["status"] == "approved"

    details = db_session.query(GuideExperienceAssignmentDetails).all()
    assert len(details) == 1 and details[0].assignment_id == assignment_id

    actions = {log.action for log in db_session.query(WorkflowAuditLog).all()}
    assert {
        "change_request_submitted",
        "change_request_approved",
        "assignment_details_updated",
    } <= actions

    again = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{request_id}/review",
        json={"status": "approved"},
        headers=_bearer(scenario["rm"]),
    )
    assert again.status_code == 422


def test_rejection_keeps_live_data_and_requires_notes(client, db_session, scenario):
    assignment_id = scenario["assignment"].id
    headers = _bearer(scenario["guide"])

    # Approve a first edit so there is live data to protect.
    first = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={"notes": "Live note"},
        headers=headers,
    ).json()
    client.patch(
        f"/api/v1/operations/guide-assignment-requests/{first['id']}/review",
        json={"status": "approved"},
        headers=_bearer(scenario["rm"]),
    )

    second = client.post(
        f"/api/v1/guide/my-experiences/{assignment_id}/change-requests",
        json={"notes": "Rejected note"},
        headers=headers,
    )
    assert second.status_code == 201, second.text
    request_id = second.json()["id"]
    assert second.json()["previous_values"]["notes"] == "Live note"

    no_notes = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{request_id}/review",
        json={"status": "rejected"},
        headers=_bearer(scenario["rm"]),
    )
    assert no_notes.status_code == 422

    rejected = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{request_id}/review",
        json={"status": "rejected", "decision_notes": "Please add local details."},
        headers=_bearer(scenario["rm"]),
    )
    assert rejected.status_code == 200, rejected.text

    rows = client.get("/api/v1/guide/my-experiences", headers=headers).json()
    assert rows[0]["guide_details"]["notes"] == "Live note"
    assert rows[0]["last_decision"]["status"] == "rejected"
    assert rows[0]["last_decision"]["decision_notes"] == "Please add local details."


def test_requests_endpoint_lists_guide_history(client, db_session, scenario):
    client.post(
        f"/api/v1/guide/my-experiences/{scenario['assignment'].id}/change-requests",
        json={"languages": ["English"]},
        headers=_bearer(scenario["guide"]),
    )
    res = client.get(
        "/api/v1/guide/my-experiences/requests", headers=_bearer(scenario["guide"])
    )
    assert res.status_code == 200
    rows = res.json()
    assert len(rows) == 1
    assert rows[0]["experience_name"] == "Dal Bhat Cooking Class"
    assert rows[0]["status"] == "pending"
    assert db_session.query(GuideAssignmentChangeRequest).count() == 1


def test_guide_cannot_reach_review_queue(client, scenario):
    res = client.get(
        "/api/v1/operations/guide-assignment-requests",
        headers=_bearer(scenario["guide"]),
    )
    assert res.status_code == 403


def test_admin_can_review_any_region(client, db_session, scenario):
    created = client.post(
        f"/api/v1/guide/my-experiences/{scenario['assignment'].id}/change-requests",
        json={"notes": "Admin reviewed"},
        headers=_bearer(scenario["guide"]),
    ).json()
    admin = _user(db_session, "admin@example.com", ADMIN)
    review = client.patch(
        f"/api/v1/operations/guide-assignment-requests/{created['id']}/review",
        json={"status": "approved"},
        headers=_bearer(admin),
    )
    assert review.status_code == 200, review.text


def test_assignment_listing_updates_after_new_assignment(client, db_session, scenario):
    """New assignments show up without any separate sync step."""
    before = client.get(
        "/api/v1/guide/my-experiences", headers=_bearer(scenario["guide"])
    ).json()
    assert len(before) == 1

    extra = _experience(db_session, scenario["host"], "Pokhara Lakeside Walk", "Tours")
    _assign(db_session, scenario["host"], scenario["profile"], extra)

    after = client.get(
        "/api/v1/guide/my-experiences", headers=_bearer(scenario["guide"])
    ).json()
    assert len(after) == 2
    names = {row["experience_name"] for row in after}
    assert names == {"Dal Bhat Cooking Class", "Pokhara Lakeside Walk"}
