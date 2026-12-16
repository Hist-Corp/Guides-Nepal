#!/usr/bin/env python3
"""Create 5 agency (host) accounts with experiences and print credentials."""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import models  # noqa: F401  (register all models on Base)
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models.booking import HostExperience
from app.models.host_application import HostApplication
from app.models.user import User

Base.metadata.create_all(bind=engine)

AGENCY_PASSWORD = "Agency@2024"

# email, first, last, region, bio
AGENCIES = [
    (
        "himalayan-trails@guides-nepal.com",
        "Himalayan Trails",
        "Collective",
        "Bagmati",
        "A Kathmandu-based collective of licensed trekking and heritage guides.",
    ),
    (
        "pokhara-mountain-guides@guides-nepal.com",
        "Pokhara Mountain",
        "Guides",
        "Gandaki",
        "Lakeside agency running sunrise treks and Annapurna foothill walks.",
    ),
    (
        "everest-summit-agency@guides-nepal.com",
        "Everest Summit",
        "Agency",
        "Koshi",
        "High-altitude trekking specialists in the Everest region.",
    ),
    (
        "chitwan-jungle-agency@guides-nepal.com",
        "Chitwan Jungle",
        "Agency",
        "Lumbini",
        "Jungle safari and wildlife experiences in Chitwan National Park.",
    ),
    (
        "bhaktapur-culture-agency@guides-nepal.com",
        "Bhaktapur Culture",
        "Agency",
        "Bagmati",
        "Heritage walks and Newari cultural experiences in Bhaktapur.",
    ),
]

# email -> list of (title, city, category, description, price, duration)
EXPERIENCES = {
    "himalayan-trails@guides-nepal.com": [
        (
            "Kathmandu Heritage Temple Tour",
            "Kathmandu",
            "Heritage & Culture",
            "Explore ancient temples and Durbar Squares with a local guide.",
            45.0,
            "6h",
        ),
        (
            "Nagarkot Sunrise Hike",
            "Kathmandu",
            "Nature & Adventure",
            "Early-morning hike to watch the sunrise over the Himalayas.",
            55.0,
            "5h",
        ),
    ],
    "pokhara-mountain-guides@guides-nepal.com": [
        (
            "Pokhara Lakeside Sunrise Walk",
            "Pokhara",
            "Nature & Adventure",
            "Peaceful lakeside stroll at sunrise with views of Annapurna.",
            40.0,
            "4h",
        ),
        (
            "Annapurna Foothill Trek",
            "Pokhara",
            "Trekking",
            "Guided trek through the Annapurna foothills.",
            120.0,
            "2 days",
        ),
    ],
    "everest-summit-agency@guides-nepal.com": [
        (
            "Everest Base Camp Expedition",
            "Lukla",
            "Trekking",
            "Classic trek to Everest Base Camp with Sherpa guides.",
            1450.0,
            "14 days",
        ),
    ],
    "chitwan-jungle-agency@guides-nepal.com": [
        (
            "Chitwan Jungle Safari",
            "Bharatpur",
            "Outdoor Activities",
            "Jeep safari and canoe ride in Chitwan National Park.",
            90.0,
            "1 day",
        ),
    ],
    "bhaktapur-culture-agency@guides-nepal.com": [
        (
            "Bhaktapur Pottery & Culture Workshop",
            "Bhaktapur",
            "Arts & Crafts",
            "Hands-on pottery and Newari culture workshop.",
            35.0,
            "3h",
        ),
    ],
}

db = SessionLocal()
try:
    results = []
    for email, first, last, region, bio in AGENCIES:
        agency = db.query(User).filter(User.email == email).first()
        created = False
        if agency is None:
            agency = User(
                email=email,
                firstName=first,
                lastName=last,
                hashed_password=get_password_hash(AGENCY_PASSWORD),
                role="host",
                region=region,
                bio=bio,
                is_active=True,
            )
            db.add(agency)
            db.flush()
            created = True
        else:
            agency.role = "host"
            agency.is_active = True
            agency.region = region
            agency.bio = bio
        db.flush()

        # Approve a HostApplication so the host account can log in
        # (login is gated on an approved application).
        app = (
            db.query(HostApplication)
            .filter(HostApplication.email == email.lower())
            .order_by(HostApplication.id.desc())
            .first()
        )
        if app is None:
            db.add(
                HostApplication(
                    email=email.lower(),
                    host_name=f"{first} {last}",
                    region=region,
                    status="approved",
                    user_id=agency.id,
                )
            )
        else:
            app.status = "approved"
            app.user_id = agency.id

        exps = EXPERIENCES.get(email, [])
        exp_count = 0
        for title, city, category, description, price, duration in exps:
            slug = (
                title.lower()
                .replace(" ", "-")
                .replace("&", "and")
                .replace(",", "")
                .replace(".", "")
            )
            existing = (
                db.query(HostExperience)
                .filter(
                    HostExperience.host_id == agency.id, HostExperience.slug == slug
                )
                .first()
            )
            if existing:
                continue
            exp = HostExperience(
                host_id=agency.id,
                slug=slug,
                title=title,
                city=city,
                category=category,
                description=description,
                price=price,
                duration=duration,
                is_active=True,
            )
            db.add(exp)
            exp_count += 1
        db.commit()
        results.append((email, agency.id, first, last, exp_count))

    print(f"Created {len(results)} agency accounts:\n")
    for email, aid, first, last, exp_count in results:
        print(f"  {email}  (id={aid})  {first} {last}  -> {exp_count} experience(s)")
    print(f"\nPassword for all: {AGENCY_PASSWORD}")
finally:
    db.close()
