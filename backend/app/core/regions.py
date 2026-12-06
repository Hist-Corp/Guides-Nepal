"""Nepal province helpers.

Region authorization for the change-approval workflow is a security boundary.
The TRD denormalises ``province`` onto an experience and freezes it onto the
change request at submission time, so this module owns the single canonical
``city -> province`` mapping used for both.

The mapping is deliberately a plain dict: adding a city is a data change, and
an unknown city falls back to ``None`` (the caller then uses the guide's or
host's region rather than inventing a scope).
"""

from __future__ import annotations

PROVINCES = (
    "Koshi Province",
    "Madhesh Province",
    "Bagmati Province",
    "Gandaki Province",
    "Lumbini Province",
    "Karnali Province",
    "Sudurpashchim Province",
)

# Cities that appear in the catalogue and seeds.  Keys are compared lowercased.
CITY_TO_PROVINCE: dict[str, str] = {
    # Koshi
    "biratnagar": "Koshi Province",
    "dharan": "Koshi Province",
    "itahari": "Koshi Province",
    "dhankuta": "Koshi Province",
    "bhedetar": "Koshi Province",
    "ilam": "Koshi Province",
    "khandbari": "Koshi Province",
    "taplejung": "Koshi Province",
    # Madhesh
    "janakpur": "Madhesh Province",
    "birgunj": "Madhesh Province",
    "rajbiraj": "Madhesh Province",
    "kalaiya": "Madhesh Province",
    "lahan": "Madhesh Province",
    # Bagmati
    "kathmandu": "Bagmati Province",
    "lalitpur": "Bagmati Province",
    "patan": "Bagmati Province",
    "bhaktapur": "Bagmati Province",
    "kirtipur": "Bagmati Province",
    "banepa": "Bagmati Province",
    "dhulikhel": "Bagmati Province",
    "nagarkot": "Bagmati Province",
    "hetauda": "Bagmati Province",
    "bharatpur": "Bagmati Province",
    "chitwan": "Bagmati Province",
    "sauraha": "Bagmati Province",
    "nagarkot ": "Bagmati Province",
    # Gandaki
    "pokhara": "Gandaki Province",
    "bandipur": "Gandaki Province",
    "gorkha": "Gandaki Province",
    "besishahar": "Gandaki Province",
    "baglung": "Gandaki Province",
    "dhampus": "Gandaki Province",
    "ghandruk": "Gandaki Province",
    "beni": "Gandaki Province",
    "jomsom": "Gandaki Province",
    "muktinath": "Gandaki Province",
    "kaski": "Gandaki Province",
    # Lumbini
    "butwal": "Lumbini Province",
    "bhairahawa": "Lumbini Province",
    "palpa": "Lumbini Province",
    "tansen": "Lumbini Province",
    "lumbini": "Lumbini Province",
    "nepalgunj": "Lumbini Province",
    "dang": "Lumbini Province",
    "ghorahi": "Lumbini Province",
    # Karnali
    "birendranagar": "Karnali Province",
    "surkhet": "Karnali Province",
    "jumla": "Karnali Province",
    "sinja": "Karnali Province",
    # Sudurpashchim
    "dhangadhi": "Sudurpashchim Province",
    "mahendranagar": "Sudurpashchim Province",
    "bhimdatta": "Sudurpashchim Province",
    "dadeldhura": "Sudurpashchim Province",
}

_PROVINCE_ALIASES = {
    "koshi": "Koshi Province",
    "koshi province": "Koshi Province",
    "province 1": "Koshi Province",
    "madhesh": "Madhesh Province",
    "madhesh province": "Madhesh Province",
    "province 2": "Madhesh Province",
    "bagmati": "Bagmati Province",
    "bagmati province": "Bagmati Province",
    "province 3": "Bagmati Province",
    "gandaki": "Gandaki Province",
    "gandaki province": "Gandaki Province",
    "province 4": "Gandaki Province",
    "lumbini": "Lumbini Province",
    "lumbini province": "Lumbini Province",
    "province 5": "Lumbini Province",
    "karnali": "Karnali Province",
    "karnali province": "Karnali Province",
    "province 6": "Karnali Province",
    "sudurpashchim": "Sudurpashchim Province",
    "sudurpaschim": "Sudurpashchim Province",
    "sudurpashchim province": "Sudurpashchim Province",
    "sudurpaschim province": "Sudurpashchim Province",
    "province 7": "Sudurpashchim Province",
}


def province_for_city(city: str | None) -> str | None:
    """Return the canonical province for a city name, or ``None``."""
    key = (city or "").strip().lower()
    if not key:
        return None
    if key in CITY_TO_PROVINCE:
        return CITY_TO_PROVINCE[key]
    # Tolerate "Kathmandu, Nepal" and similar catalogue spellings.
    first = key.split(",")[0].strip()
    return CITY_TO_PROVINCE.get(first)


def normalize_province(value: str | None) -> str:
    """Normalise a stored region/province to its comparable canonical form."""
    cleaned = (value or "").strip().lower()
    return _PROVINCE_ALIASES.get(cleaned, cleaned)


def same_province(left: str | None, right: str | None) -> bool:
    """True when both values name the same province, whatever the spelling."""
    if not left or not right:
        return False
    return normalize_province(left) == normalize_province(right)
