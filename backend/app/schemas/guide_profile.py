from pydantic import BaseModel, Field
from typing import List, Optional


class GuideProfileDoc(BaseModel):
    id: int
    label: str
    doc_type: str
    stored_name: str
    content_type: str
    uploaded_at: str

    class Config:
        from_attributes = True


class GuideProfileDocsResponse(BaseModel):
    profile_documents: List[GuideProfileDoc] = []
    # Free text the guide wrote about the support they offer during a trip.
    trip_support: str = ""
    # Specialties the guide lists, shown as capsules on the public profile.
    specialties: List[str] = []
    # Public profile URL slug, used to open the live preview.
    public_slug: str = ""


class GuideProfileDocDeleteResponse(BaseModel):
    status: str = "ok"


class GuideTripSupportUpdate(BaseModel):
    trip_support: str = Field(default="", max_length=1000)


class GuideTripSupportResponse(BaseModel):
    trip_support: str = ""
    public_slug: str = ""


class GuideSpecialties(BaseModel):
    specialties: List[str] = []

class GuideProfileSettingsUpdate(BaseModel):
    """Every guide-owned field the live preview can edit."""

    name: Optional[str] = Field(default=None, max_length=120)
    role: Optional[str] = Field(default=None, max_length=120)
    bio: Optional[str] = Field(default=None, max_length=5000)
    trip_support: Optional[str] = Field(default=None, max_length=1000)
    specialties: Optional[List[str]] = None
    lives_in: Optional[str] = Field(default=None, max_length=120)
    cities: Optional[List[str]] = None
    languages: Optional[List[str]] = None
    region: Optional[str] = Field(default=None, max_length=120)
    response_time: Optional[str] = Field(default=None, max_length=80)
    gallery: Optional[List[str]] = None
    image: Optional[str] = Field(default=None, max_length=500)
