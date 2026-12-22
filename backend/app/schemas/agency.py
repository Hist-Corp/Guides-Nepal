from typing import List, Optional

from pydantic import BaseModel


class AgencyGuideSummary(BaseModel):
    """One guide an agency can put on an experience."""

    id: int
    name: str
    image: str
    role: Optional[str] = None


class AgencyResponse(BaseModel):
    """A host/agency offering an experience, as shown in "Who you'll meet"."""

    id: int
    name: str
    image: str
    bio: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    region: Optional[str] = None
    verified: bool = False
    rating: float = 0.0
    reviews: int = 0
    guide_count: int = 0
    guide_ids: List[int] = []
    guides: List[AgencyGuideSummary] = []
    # Whether the agency opened the requested date on its own calendar.
    available: bool = True
