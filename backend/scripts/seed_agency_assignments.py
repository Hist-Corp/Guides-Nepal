#!/usr/bin/env python3
"""Seed HostGuide ownership and HostExperienceGuide assignment rows so the
"Who you'll meet" Agencies tab shows agencies on experience pages.

Run from backend/:  .venv/bin/python scripts/seed_agency_assignments.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app import models  # noqa: F401
from app.core.database import Base, SessionLocal, engine
from app.models.guide import Guide
from app.models.host_guide import HostExperienceGuide, HostGuide
from app.models.user import User

Base.metadata.create_all(bind=engine)
db = SessionLocal()

# Existing host (id=7) created by create_agencies.py
host = db.query(User).filter(User.id == 7).first()
print(f"Host: id={host.id} email={host.email} role={host.role}")

# Existing guides
guides = db.query(Guide).all()
print(f"Guides: {[g.id for g in guides]}")

# Create HostExperience rows if none exist (host 7 owns them all)
from app.models.booking import HostExperience

existing_exps = db.query(HostExperience).all()
if not existing_exps:
    experiences_data = [
        (
            1,
            "Kathmandu Heritage Temple Tour",
            "Kathmandu",
            "Heritage & Culture",
            "Explore ancient temples and Durbar Squares with a local guide.",
            45.0,
        ),
        (
            2,
            "Nagarkot Sunrise Hike",
            "Kathmandu",
            "Nature & Adventure",
            "Early-morning hike to watch the sunrise over the Himalayas.",
            55.0,
        ),
        (
            3,
            "Patan Durbar Square Walk",
            "Lalitpur",
            "Heritage & Culture",
            "Guided walk through Patan's historic Durbar Square.",
            40.0,
        ),
        (
            4,
            "Bhaktapur Pottery Workshop",
            "Bhaktapur",
            "Arts & Crafts",
            "Hands-on pottery and Newari culture workshop.",
            35.0,
        ),
        (
            5,
            "Pokhara Lakeside Sunrise Walk",
            "Pokhara",
            "Nature & Adventure",
            "Peaceful lakeside stroll at sunrise with views of Annapurna.",
            40.0,
        ),
        (
            6,
            "Chitwan Jungle Safari",
            "Bharatpur",
            "Outdoor Activities",
            "Jeep safari and canoe ride in Chitwan National Park.",
            90.0,
        ),
        (
            7,
            "Bardia Wildlife Trek",
            "Bardiya",
            "Nature & Adventure",
            "Guided trek through Bardia National Park.",
            85.0,
        ),
        (
            8,
            "Lumbini Heritage Tour",
            "Lumbini",
            "Heritage & Culture",
            "Visit the birthplace of Buddha with a local guide.",
            50.0,
        ),
        (
            9,
            "Everest View Trek",
            "Lukla",
            "Trekking",
            "Scenic trek to Everest viewpoint with Sherpa guides.",
            120.0,
        ),
        (
            10,
            "Annapurna Base Camp Trek",
            "Pokhara",
            "Trekking",
            "Classic trek to Annapurna Base Camp.",
            1450.0,
        ),
    ]
    for exp_id, title, city, category, description, price in experiences_data:
        exp = HostExperience(
            id=exp_id,
            host_id=7,
            slug=title.lower().replace(" ", "-").replace("&", "and"),
            title=title,
            city=city,
            category=category,
            description=description,
            price=price,
            duration="1 day",
            is_active=True,
        )
        db.add(exp)
        print(f"  Created HostExperience: id={exp_id} title={title}")
    db.flush()
else:
    print(f"  HostExperience rows already exist: {[e.id for e in existing_exps]}")

# Create HostGuide ownership rows for host 7 with all existing guides
for g in guides:
    existing = (
        db.query(HostGuide)
        .filter(
            HostGuide.host_id == 7,
            HostGuide.guide_id == g.id,
        )
        .first()
    )
    if not existing:
        hg = HostGuide(
            host_id=7,
            guide_user_id=8,  # guide@guides-nepal.com
            guide_id=g.id,
            full_name=g.name,
            email=f"guide-{g.id}@guides-nepal.com",
            status="active",
        )
        db.add(hg)
        print(f"  Created HostGuide: host=7 guide={g.id} ({g.name})")
    else:
        print(f"  HostGuide exists: host=7 guide={g.id}")
db.flush()

# Create HostExperienceGuide assignments: host 7 staffs experiences 1-10
assignments = [
    (1, 1),
    (1, 2),
    (2, 1),
    (3, 4),
    (4, 2),
    (5, 1),
    (6, 2),
    (7, 3),
    (8, 3),
    (9, 4),
    (10, 2),
]
for exp_id, guide_id in assignments:
    existing = (
        db.query(HostExperienceGuide)
        .filter(
            HostExperienceGuide.host_id == 7,
            HostExperienceGuide.experience_id == exp_id,
            HostExperienceGuide.guide_id == guide_id,
        )
        .first()
    )
    if not existing:
        heg = HostExperienceGuide(
            host_id=7,
            experience_id=exp_id,
            guide_id=guide_id,
            is_primary=True,
        )
        db.add(heg)
        print(f"  Created HostExperienceGuide: host=7 exp={exp_id} guide={guide_id}")
    else:
        print(f"  HostExperienceGuide exists: host=7 exp={exp_id} guide={guide_id}")

db.commit()
print("\nDone seeding agency assignments!")
db.close()
