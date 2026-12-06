"""Tests for the TRD change-approval workflow (guide + regional manager)."""

import pytest

from app.core.roles import ADMIN, GUIDE, HOST, REGIONAL_HEAD
from app.core.security import create_access_token, get_password_hash
from app.models.booking import HostExperience
from app.models.guide import Guide
from app.models.guide_assignment import (
    GuideAssignmentChangeRequest,
    GuideExperienceAssignmentDetails,
    GuideExperienceAssignmentVersion,
)
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User


def _user(db, email, role, region=None):
    user = User(
        email=email,
        hashed_password=get_password_hash("Passw0rd!23"),
        firstName=email.split("@")[0].title(),
        lastName="Tester",
        role=role,
        region=region,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _bearer(user):
    return {"Authorization": f"Bearer {create_access_token(user.id)}"}


def _guide(db, email, region):
    user = _user(db, email, GUIDE, region)
    profile = Guide(
        name=f"Guide {email}",
        image="https://example.com/g.jpg",
        role="Cultural Guide",
        bio="Local guide.",
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)
    db.add(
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
    db.commit()
    return user, profile


def _experience(db, host, title, category, city):
    row = HostExperience(
        host_id=host.id,
        title=title,
        slug=title.lower().replace(" ", "-"),
        city=city,
        category=category,
        description=f"{title} description",
        price=45.0,
        duration="3 hours",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def _assign(db, host, profile, experience):
    row = HostExperienceGuide(
        host_id=host.id,
        experience_id=experience.id,
        guide_id=profile.id,
        is_primary=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@pytest.fixture
def scenario(db_session):
    host = _user(db_session, "host@example.com", HOST, "Bagmati Province")
    bagmati_rm = _user(
        db_session, "bagmati.rm@example.com", REGIONAL_HEAD, "Bagmati Province"
    )
    gandaki_rm = _user(
        db_session, "gandaki.rm@example.com", REGIONAL_HEAD, "Gandaki"
    )
    no_region_rm = _user(db_session, "nowhere.rm@example.com", REGIONAL_HEAD, None)
    admin = _user(db_session, "admin@example.com", ADMIN)

    cooking_guide, cooking_profile = _guide(
        db_session, "cook@example.com", "Bagmati Province"
    )
    trek_guide, trek_profile = _guide(db_session, "trek@example.com", "Gandaki")

    cooking = _experience(
        db_session, host, "Dal Bhat Cooking Class", "Cooking Class", "Kathmandu"
    )
    trek = _experience(
        db_session, host, "Annapurna Sunrise Trek", "Trekking", "Pokhara"
    )
    cooking_assignment = _assign(db_session, host, cooking_profile, cooking)
    trek_assignment = _assign(db_session, host, trek_profile, trek)

    return {
        "host": host,
        "bagmati_rm": bagmati_rm,
        "gandaki_rm": gandaki_rm,
        "no_region_rm": no_region_rm,
        "admin": admin,
        "cooking_guide": cooking_guide,
        "trek_guide": trek_guide,
        "cooking_assignment": cooking_assignment,
        "trek_assignment": trek_assignment,
    }


def _create(client, scenario, payload=None, submit=True, assignment=None):
    assignment = assignment or scenario["cooking_assignment"]
    body = {"notes": "Meet at the courtyard gate.", **(payload or {})}
    body["submit"] = submit
    res = client.post(
        f"/api/v1/guide/me/experiences/{assignment.id}/change-requests",
        json=body,
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert res.status_code == 201, res.text
    return res.json()


def test_list_page_supports_filters_and_reports_actions(client, scenario):
    res = client.get(
        "/api/v1/guide/me/experiences",
        params={"q": "dal", "sort": "title", "page": 1, "page_size": 5},
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["total"] == 1
    assert body["page"] == 1
    assert body["items"][0]["experience_name"] == "Dal Bhat Cooking Class"
    assert body["items"][0]["province"] == "Bagmati Province"
    assert body["items"][0]["allowed_actions"] == ["view", "request_change"]

    none = client.get(
        "/api/v1/guide/me/experiences",
        params={"experience_type": "trekking"},
        headers=_bearer(scenario["cooking_guide"]),
    ).json()
    assert none["total"] == 0


def test_meta_and_detail_endpoints(client, scenario):
    meta = client.get(
        "/api/v1/guide/me/experiences/meta",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert meta.status_code == 200
    assert "editable_fields" in meta.json()

    detail = client.get(
        f"/api/v1/guide/me/experiences/{scenario['cooking_assignment'].id}",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert detail.status_code == 200
    assert detail.json()["assignment_id"] == scenario["cooking_assignment"].id

    other = client.get(
        f"/api/v1/guide/me/experiences/{scenario['trek_assignment'].id}",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert other.status_code == 404


def test_draft_is_server_side_and_submit_freeszes_values(client, db_session, scenario):
    draft = _create(client, scenario, {"guide_bio": "Draft bio"}, submit=False)
    assert draft["status"] == "draft"
    assert draft["reference"].startswith("CR-")

    # A draft blocks a second edit but is editable and submittable.
    blocked = client.post(
        f"/api/v1/guide/me/experiences/{scenario['cooking_assignment'].id}/change-requests",
        json={"notes": "another", "submit": True},
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert blocked.status_code == 422

    edited = client.patch(
        f"/api/v1/guide/me/experiences/change-requests/{draft['id']}",
        json={"guide_bio": "Final bio"},
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["proposed_values"]["guide_bio"] == "Final bio"

    submitted = client.post(
        f"/api/v1/guide/me/experiences/change-requests/{draft['id']}/submit",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["status"] == "pending"
    assert submitted.json()["submitted_at"]

    live = client.get(
        "/api/v1/guide/me/experiences", headers=_bearer(scenario["cooking_guide"])
    ).json()["items"][0]
    assert live["guide_details"]["guide_bio"] is None
    assert live["allowed_actions"] == ["view", "view_request"]


def test_withdraw_allows_a_new_request(client, db_session, scenario):
    created = _create(client, scenario, {"notes": "withdraw me"})
    res = client.post(
        f"/api/v1/guide/me/experiences/change-requests/{created['id']}/withdraw",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "withdrawn"

    again = _create(client, scenario, {"notes": "a different note"})
    assert again["status"] == "pending"
    assert db_session.query(GuideAssignmentChangeRequest).count() == 2


def test_request_changes_sends_request_back_with_note(client, db_session, scenario):
    created = _create(client, scenario, {"notes": "needs work"})
    short = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json={"decision": "request_changes", "note": "short"},
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert short.status_code == 422

    sent_back = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json={
            "decision": "request_changes",
            "note": "Please add meeting details and a second language.",
        },
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert sent_back.status_code == 200, sent_back.text
    assert sent_back.json()["status"] == "changes_requested"

    # Guide resumes the same request.
    updated = client.patch(
        f"/api/v1/guide/me/experiences/change-requests/{created['id']}",
        json={"notes": "Meet at the courtyard gate at 10:00."},
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert updated.status_code == 200, updated.text
    resubmitted = client.post(
        f"/api/v1/guide/me/experiences/change-requests/{created['id']}/submit",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert resubmitted.status_code == 200
    assert resubmitted.json()["status"] == "pending"


def test_queue_is_scoped_by_experience_province(client, scenario):
    # The trek lives in Pokhara (Gandaki) even though its guide is Bagmati.
    res = client.post(
        f"/api/v1/guide/me/experiences/{scenario['trek_assignment'].id}/change-requests",
        json={"notes": "Treks need a new meeting point.", "submit": True},
        headers=_bearer(scenario["trek_guide"]),
    )
    assert res.status_code == 201, res.text
    trek_id = res.json()["id"]

    gandaki = client.get(
        "/api/v1/regional-manager/change-requests",
        params={"status": "pending"},
        headers=_bearer(scenario["gandaki_rm"]),
    )
    assert gandaki.status_code == 200, gandaki.text
    assert [row["id"] for row in gandaki.json()["items"]] == [trek_id]

    bagmati = client.get(
        "/api/v1/regional-manager/change-requests",
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert bagmati.status_code == 200
    assert all(row["province"] == "Gandaki Province" for row in gandaki.json()["items"])
    assert trek_id not in [row["id"] for row in bagmati.json()["items"]]

    forbidden = client.get(
        f"/api/v1/regional-manager/change-requests/{trek_id}",
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert forbidden.status_code == 403


def test_regionless_manager_fails_closed(client, scenario):
    res = client.get(
        "/api/v1/regional-manager/change-requests",
        headers=_bearer(scenario["no_region_rm"]),
    )
    assert res.status_code == 403


def test_guide_cannot_reach_manager_routes(client, scenario):
    created = _create(client, scenario, {"notes": "guide self review"})
    decide = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json={"decision": "approve"},
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert decide.status_code == 403
    queue = client.get(
        "/api/v1/regional-manager/change-requests",
        headers=_bearer(scenario["cooking_guide"]),
    )
    assert queue.status_code == 403


def test_stale_approval_is_rejected(client, db_session, scenario):
    created = _create(client, scenario, {"notes": "version one"})
    # Simulate a concurrent approved write moving the live row forward.
    details = GuideExperienceAssignmentDetails(
        assignment_id=scenario["cooking_assignment"].id,
        guide_user_id=scenario["cooking_guide"].id,
        guide_bio="someone else edited",
        languages=[],
        certifications=[],
        row_version=5,
    )
    db_session.add(details)
    db_session.commit()

    res = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json={"decision": "approve"},
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert res.status_code == 409, res.text
    assert res.json()["detail"]["code"] == "VERSION_CONFLICT"

    # A failed approval must not decide the request.
    db_session.expire_all()
    assert (
        db_session.get(GuideAssignmentChangeRequest, created["id"]).status
        == "pending"
    )


def test_approval_writes_version_and_audit(client, db_session, scenario):
    created = _create(client, scenario, {"guide_bio": "Approved bio"})
    res = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json={"decision": "approve", "expected_version": 0},
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "approved"
    assert body["applied_version"] == 1
    assert body["applied_at"]

    versions = db_session.query(GuideExperienceAssignmentVersion).all()
    assert len(versions) == 1
    assert versions[0].snapshot["guide_bio"] == "Approved bio"

    audit = client.get(
        f"/api/v1/regional-manager/change-requests/{created['id']}/audit",
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert audit.status_code == 200
    actions = [event["action"] for event in audit.json()]
    assert "change_request_submitted" in actions
    assert "change_request_approved" in actions


def test_idempotent_decision_applies_once(client, db_session, scenario):
    created = _create(client, scenario, {"guide_bio": "Idempotent bio"})
    key = "6a0f3f9e-2c1a-4f7d-9a3e-0b1f7c2d5e11"
    payload = {"decision": "approve", "idempotency_key": key}
    first = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json=payload,
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert first.status_code == 200, first.text
    second = client.post(
        f"/api/v1/regional-manager/change-requests/{created['id']}/decision",
        json=payload,
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert second.status_code == 200, second.text
    assert second.json()["id"] == created["id"]
    assert db_session.query(GuideExperienceAssignmentVersion).count() == 1


def test_counts_endpoint(client, scenario):
    _create(client, scenario, {"notes": "count me"})
    res = client.get(
        "/api/v1/regional-manager/change-requests/counts",
        headers=_bearer(scenario["bagmati_rm"]),
    )
    assert res.status_code == 200
    assert res.json()["pending"] == 1
    assert res.json()["decided_today"] == 0


def test_admin_sees_all_regions(client, scenario):
    _create(client, scenario, {"notes": "admin sees this"})
    res = client.get(
        "/api/v1/regional-manager/change-requests",
        params={"province": "Bagmati"},
        headers=_bearer(scenario["admin"]),
    )
    assert res.status_code == 200
    assert res.json()["total"] == 1
