"""Transparent, corridor-based evidence summaries for SNOWPATH routes.

This module intentionally does not calculate a safety score or declare a route safe.
"""
from datetime import datetime, timezone
from math import cos, radians, sqrt

CORRIDOR_METERS = 35
HAZARD_FRESH_HOURS = 6
HAZARD_RECENT_HOURS = 24
HAZARD_AGING_HOURS = 72


def _parse_datetime(value):
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except (TypeError, ValueError):
        return None


def _point_segment_distance_m(point, start, end):
    """Local equirectangular point-to-segment distance; inputs are lon/lat."""
    lon0, lat0 = point
    ref_lat = radians(lat0)
    scale_x = 111_320 * cos(ref_lat)
    scale_y = 111_320
    px, py = 0.0, 0.0
    ax, ay = (start[0] - lon0) * scale_x, (start[1] - lat0) * scale_y
    bx, by = (end[0] - lon0) * scale_x, (end[1] - lat0) * scale_y
    dx, dy = bx - ax, by - ay
    denom = dx * dx + dy * dy
    t = 0.0 if denom == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / denom))
    nearest_x, nearest_y = ax + t * dx, ay + t * dy
    return sqrt((px - nearest_x) ** 2 + (py - nearest_y) ** 2)


def distance_to_route_m(longitude, latitude, geometry):
    coords = (geometry or {}).get("coordinates") or []
    if len(coords) < 2:
        return None
    point = (float(longitude), float(latitude))
    best = None
    for index in range(len(coords) - 1):
        try:
            start = coords[index][:2]
            end = coords[index + 1][:2]
            distance = _point_segment_distance_m(point, start, end)
        except (TypeError, ValueError, IndexError):
            continue
        best = distance if best is None else min(best, distance)
    return best


def _freshness(observed_at, now):
    observed = _parse_datetime(observed_at)
    if observed is None:
        return {"classification": "UNKNOWN", "ageHours": None}
    age_hours = max(0.0, (now - observed).total_seconds() / 3600)
    if age_hours <= HAZARD_FRESH_HOURS:
        label = "FRESH"
    elif age_hours <= HAZARD_RECENT_HOURS:
        label = "RECENT"
    elif age_hours <= HAZARD_AGING_HOURS:
        label = "AGING"
    else:
        label = "STALE"
    return {"classification": label, "ageHours": round(age_hours, 1)}


def summarize_route_evidence(route, accessibility, hazards, now=None):
    now = now or datetime.now(timezone.utc)
    geometry = route.get("geometry") or {}

    sidewalk_available = isinstance(accessibility, dict) and isinstance(accessibility.get("features"), list)
    hazard_available = isinstance(hazards, dict) and isinstance(hazards.get("features"), list)

    nearby_accessibility = []
    if sidewalk_available:
        for item in accessibility["features"]:
            distance = distance_to_route_m(item.get("longitude"), item.get("latitude"), geometry)
            if distance is not None and distance <= CORRIDOR_METERS:
                nearby_accessibility.append((item, distance))

    nearby_hazards = []
    if hazard_available:
        for item in hazards["features"]:
            if item.get("status", "ACTIVE") != "ACTIVE":
                continue
            distance = distance_to_route_m(item.get("longitude"), item.get("latitude"), geometry)
            if distance is not None and distance <= CORRIDOR_METERS:
                freshness = _freshness(item.get("observedAt"), now)
                nearby_hazards.append((item, distance, freshness))

    freshness_counts = {"FRESH": 0, "RECENT": 0, "AGING": 0, "STALE": 0, "UNKNOWN": 0}
    for _, _, freshness in nearby_hazards:
        freshness_counts[freshness["classification"]] += 1

    return {
        "method": "route-corridor proximity",
        "corridorWidthMeters": CORRIDOR_METERS * 2,
        "accessibility": {
            "status": "AVAILABLE" if sidewalk_available else "UNAVAILABLE",
            "source": "Project Sidewalk" if sidewalk_available else None,
            "nearbyObservationCount": len(nearby_accessibility),
            "nearestObservationMeters": round(min((d for _, d in nearby_accessibility), default=0), 1) if nearby_accessibility else None,
            "observationTypes": dict(sorted({str(item.get("type") or "Unclassified"): sum(1 for x, _ in nearby_accessibility if str(x.get("type") or "Unclassified") == str(item.get("type") or "Unclassified")) for item, _ in nearby_accessibility}.items())) if nearby_accessibility else {},
            "sourceRetrievedAt": accessibility.get("retrievedAt") if sidewalk_available else None,
            "note": "Historical accessibility observations are not proof of current conditions." if sidewalk_available else "Accessibility source could not be evaluated for this route.",
        },
        "winterHazards": {
            "status": "AVAILABLE" if hazard_available else "UNAVAILABLE",
            "source": "SNOWPATH community reports" if hazard_available else None,
            "nearbyActiveReportCount": len(nearby_hazards),
            "freshnessCounts": freshness_counts,
            "reports": [
                {
                    "reportId": item.get("reportId"),
                    "type": item.get("type"),
                    "severity": item.get("severity"),
                    "verificationStatus": item.get("verificationStatus", "UNVERIFIED"),
                    "observedAt": item.get("observedAt"),
                    "ageHours": freshness["ageHours"],
                    "freshness": freshness["classification"],
                    "distanceFromRouteMeters": round(distance, 1),
                }
                for item, distance, freshness in sorted(nearby_hazards, key=lambda row: row[1])
            ],
            "sourceRetrievedAt": hazards.get("retrievedAt") if hazard_available else None,
            "note": "Community reports are observations, not independently verified ground truth. No report does not mean no hazard." if hazard_available else "Hazard reports could not be evaluated for this route.",
        },
        "coverage": {
            "corridorWidthMeters": CORRIDOR_METERS * 2,
            "accessibilitySourceAvailable": sidewalk_available,
            "hazardSourceAvailable": hazard_available,
            "bothSourcesAvailable": sidewalk_available and hazard_available,
            "interpretation": "Counts describe records found near the route, not the percentage of the route that is accessible or hazard-free.",
        },
        "safetyScore": None,
        "safetyVerdict": None,
    }


def attach_route_evidence(route_result, accessibility=None, hazards=None):
    for route in route_result.get("routes", []):
        route["evidence"] = summarize_route_evidence(route, accessibility, hazards)
    route_result["evidenceMethod"] = "35 m corridor around each returned route geometry"
    route_result["disclaimer"] = (
            route_result.get("disclaimer", "") + " Evidence counts are proximity summaries, "
                                                 "not a safety score or guarantee. Missing reports do not mean no hazard."
    ).strip()
    return route_result
