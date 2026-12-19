
import json
from datetime import datetime, timezone
from math import isfinite
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


API_URL = (
    "https://sidewalk-madison.cs.washington.edu"
    "/v3/api/labelClusters"
)

SOURCE_URL = (
    "https://sidewalk-madison.cs.washington.edu"
    "/v3/api-docs/labelClusters"
)

# Official geographic coverage returned by the Madison dataset API.
# Order: west, south, east, north.
MADISON_BBOX = (
    -89.39688018,
    43.12942069,
    -89.35386021,
    43.14927731,
)


def parse_bbox(raw_bbox=None):
    """Validate a requested bounding box against Madison coverage."""

    if not raw_bbox:
        return MADISON_BBOX

    try:
        values = tuple(float(value) for value in raw_bbox.split(","))

        if len(values) != 4 or not all(isfinite(v) for v in values):
            raise ValueError

    except (TypeError, ValueError):
        raise ValueError(
            "bbox must contain four valid coordinates: "
            "minLng,minLat,maxLng,maxLat"
        )

    west, south, east, north = values
    data_west, data_south, data_east, data_north = MADISON_BBOX

    if west >= east or south >= north:
        raise ValueError("Invalid bounding box dimensions")

    if (
            west < data_west
            or south < data_south
            or east > data_east
            or north > data_north
    ):
        raise ValueError(
            "Requested area must remain within the "
            "verified Madison dataset coverage."
        )

    return values


def fetch_accessibility_clusters(raw_bbox=None):
    """Fetch and normalize real Project Sidewalk Madison clusters."""

    bbox = parse_bbox(raw_bbox)

    params = {
        "bbox": ",".join(str(value) for value in bbox),
        "filetype": "geojson",
        "inline": "true",
    }

    request = Request(
        f"{API_URL}?{urlencode(params)}",
        headers={
            "Accept": "application/geo+json, application/json",
            "User-Agent": "SNOWPATH/1.0",
        },
    )

    try:
        with urlopen(request, timeout=30) as response:
            collection = json.loads(response.read().decode("utf-8"))

    except HTTPError as exc:
        raise RuntimeError(
            f"Project Sidewalk returned HTTP {exc.code}"
        ) from exc

    except (URLError, TimeoutError) as exc:
        raise RuntimeError(
            "Could not reach the Project Sidewalk service."
        ) from exc

    if collection.get("type") != "FeatureCollection":
        raise RuntimeError("Unexpected Project Sidewalk response format.")

    normalized = []

    for feature in collection.get("features", []):
        properties = feature.get("properties") or {}
        geometry = feature.get("geometry") or {}

        coordinates = geometry.get("coordinates", [])

        if (
                geometry.get("type") != "Point"
                or not isinstance(coordinates, list)
                or len(coordinates) < 2
        ):
            continue

        longitude, latitude = coordinates[:2]

        try:
            longitude = float(longitude)
            latitude = float(latitude)
        except (TypeError, ValueError):
            continue

        if not isfinite(longitude) or not isfinite(latitude):
            continue

        normalized.append({
            "id": properties.get("label_cluster_id"),
            "type": properties.get("label_type"),
            "severity": properties.get("median_severity"),
            "clusterSize": properties.get("cluster_size"),
            "agreeCount": properties.get("agree_count", 0),
            "disagreeCount": properties.get("disagree_count", 0),
            "unsureCount": properties.get("unsure_count", 0),
            "labelDate": properties.get("avg_label_date"),
            "imageCaptureDate": properties.get("avg_image_capture_date"),
            "streetEdgeId": properties.get("street_edge_id"),
            "osmWayId": properties.get("osm_way_id"),
            "regionName": properties.get("region_name"),
            "tags": properties.get("tag_counts") or {},
            "latitude": latitude,
            "longitude": longitude,
        })

    return {
        "source": "Project Sidewalk",
        "sourceDocumentation": SOURCE_URL,
        "city": "Madison, Wisconsin, USA",
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "recordCount": len(normalized),
        "bbox": list(bbox),
        "features": normalized,
    }
