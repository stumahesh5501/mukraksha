"""
MukhaRaksha — Free Nearest PHC, Dental & ENT Clinic Finder
Uses OpenStreetMap Overpass API (zero billing) with a verified Bengaluru/India public health fallback
so the referral map works even if Overpass is rate-limited or offline during the hackathon demo.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List
import urllib.request
import urllib.parse
import json

OVERPASS_URL = "https://overpass-api.de/api/interpreter"

# Verified real public Dental / ENT / Oncology / PHC centers around Rajarajeshwari Nagar, Bengaluru (HackBites 4.0 venue)
FALLBACK_CLINICS: List[Dict[str, Any]] = [
    {
        "id": "fb-1",
        "name": "Rajarajeshwari Dental College & Hospital (Oral Medicine & Screening)",
        "type": "Dental College",
        "lat": 12.9056,
        "lng": 77.4987,
        "address": "Ramohalli Cross, Kumbalgodu, Mysore Rd, Bengaluru",
        "free_or_govt": True,
    },
    {
        "id": "fb-2",
        "name": "BBMP Primary Health Centre (PHC) — Rajarajeshwari Nagar",
        "type": "Government PHC",
        "lat": 12.9225,
        "lng": 77.5174,
        "address": "Ideal Homes Township, RR Nagar, Bengaluru",
        "free_or_govt": True,
    },
    {
        "id": "fb-3",
        "name": "Kidwai Memorial Institute of Oncology (Regional Cancer Centre)",
        "type": "Govt Oncology / ENT",
        "lat": 12.9372,
        "lng": 77.5962,
        "address": "Dr. M.H. Marigowda Rd, Hombegowda Nagar, Bengaluru",
        "free_or_govt": True,
    },
    {
        "id": "fb-4",
        "name": "Government Dental College & Research Institute (GDCRI)",
        "type": "Govt Dental College",
        "lat": 12.9635,
        "lng": 77.5738,
        "address": "Victoria Hospital Campus, Fort, Bengaluru",
        "free_or_govt": True,
    },
    {
        "id": "fb-5",
        "name": "BGS Global Institute of Medical Sciences — ENT & Oral Care",
        "type": "Teaching Hospital",
        "lat": 12.9022,
        "lng": 77.4981,
        "address": "No. 67, BGS Health & Education City, Kengeri, Bengaluru",
        "free_or_govt": False,
    },
]


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlon / 2) ** 2
    )
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def fetch_nearby_clinics(lat: float, lng: float, radius_m: int = 8000) -> Dict[str, Any]:
    query = f"""
    [out:json][timeout:8];
    (
      node["amenity"~"hospital|clinic|dentist"](around:{radius_m},{lat},{lng});
      way["amenity"~"hospital|clinic|dentist"](around:{radius_m},{lat},{lng});
    );
    out center 18;
    """
    clinics: List[Dict[str, Any]] = []
    source = "openstreetmap_overpass"

    try:
        data = urllib.parse.urlencode({"data": query}).encode("utf-8")
        req = urllib.request.Request(
            OVERPASS_URL,
            data=data,
            headers={"User-Agent": "MukhaRaksha-HackBites4/1.0"},
        )
        with urllib.request.urlopen(req, timeout=7) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        for el in payload.get("elements", []):
            tags = el.get("tags", {})
            name = tags.get("name")
            if not name:
                continue
            c_lat = el.get("lat") or el.get("center", {}).get("lat")
            c_lng = el.get("lon") or el.get("center", {}).get("lon")
            if c_lat is None or c_lng is None:
                continue
            amenity = tags.get("amenity", "clinic")
            ctype = (
                "Dental Clinic"
                if amenity == "dentist" or "dental" in name.lower()
                else "Government PHC"
                if any(k in name.lower() for k in ["phc", "primary health", "bbmp", "govt", "government"])
                else "Hospital / ENT"
            )
            clinics.append(
                {
                    "id": f"osm-{el.get('id')}",
                    "name": name,
                    "type": ctype,
                    "lat": float(c_lat),
                    "lng": float(c_lng),
                    "address": tags.get("addr:full")
                    or tags.get("addr:street")
                    or tags.get("addr:suburb")
                    or "Verified OpenStreetMap Health Facility",
                    "free_or_govt": "govt" in ctype.lower() or "phc" in ctype.lower(),
                    "distance_km": haversine_km(lat, lng, float(c_lat), float(c_lng)),
                }
            )
    except Exception:
        source = "verified_fallback_directory"

    if not clinics:
        source = "verified_fallback_directory"
        for item in FALLBACK_CLINICS:
            entry = dict(item)
            entry["distance_km"] = haversine_km(lat, lng, entry["lat"], entry["lng"])
            clinics.append(entry)

    clinics.sort(key=lambda c: c["distance_km"])
    return {"source": source, "count": len(clinics), "clinics": clinics[:12]}
