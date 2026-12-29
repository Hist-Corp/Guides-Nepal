from datetime import datetime

from pydantic import BaseModel, EmailStr, Field


class HostGuideDocument(BaseModel):
    kind: str = Field(min_length=1, max_length=80)
    name: str = Field(min_length=1, max_length=255)


class HostGuideCreate(BaseModel):
    """Mirrors the frontend BecomeGuidePage registration payload exactly.

    Personal: full_name, email, password, phone.
    Professional/metadata: role_title, bio, languages, cities, lives_in,
    image, gallery, nin_number, city, region, documents.
    """

    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: str = Field(min_length=5, max_length=40)
    nin_number: str = Field(min_length=3, max_length=80)
    # Catalog profile fields (guides table)
    role_title: str = Field(min_length=2, max_length=120)
    bio: str = Field(min_length=30, max_length=5000)
    languages: list[str] = Field(min_length=1)
    cities: list[str] = Field(min_length=1)
    lives_in: str | None = Field(default=None, max_length=120)
    image: str | None = Field(default=None, max_length=2000)
    gallery: list[str] = Field(default_factory=list)
    # Verification metadata (guide_applications table)
    city: str | None = Field(default=None, max_length=120)
    region: str | None = Field(default=None, max_length=120)
    documents: list[HostGuideDocument] = Field(default_factory=list)


class HostGuideResponse(BaseModel):
    id: int
    host_id: int
    guide_user_id: int | None = None
    guide_id: int | None = None
    full_name: str
    email: str
    phone: str | None = None
    nin_number: str | None = None
    city: str | None = None
    region: str | None = None
    documents: list = Field(default_factory=list)
    status: str
    # Joined catalog profile (for assignment pickers + previews)
    name: str | None = None
    role_title: str | None = None
    image: str | None = None
    bio: str | None = None
    languages: list = Field(default_factory=list)
    cities: list = Field(default_factory=list)
    verified: bool = False
    rating: float = 0.0
    reviews: int = 0
    # Dashboard data points for the agency's guide list.
    progress_status: str = "pending"
    progress_label: str = "Pending"
    is_assigned: bool = False
    assigned_experiences: list[dict] = Field(default_factory=list)
    availability_status: str = "free"

    class Config:
        from_attributes = True


class HostExperienceGuideAssign(BaseModel):
    guide_id: int
    is_primary: bool = True


class HostExperienceGuideResponse(BaseModel):
    id: int
    host_id: int
    experience_id: int
    guide_id: int
    is_primary: bool
    created_at: datetime | None = None

    class Config:
        from_attributes = True
