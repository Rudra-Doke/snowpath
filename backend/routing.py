
import json
import math
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from project_sidewalk import MADISON_BBOX


ORS_BASE_URL = "https://api.heigit.org/openrouteservice"
ORS_TIMEOUT_SECONDS = 45
DEFAULT_ALTERNATIVE_ROUTES = {
    "target_count": 3,
    "share_factor": 0.6,
    "weight_factor": 1.4,
}

ALLOWED_PROFILES = {
    "wheelchair",
    "foot-walking",
}


class RoutingValidationError(ValueError):
    """Raised when a route request contains invalid input."""


class RoutingProviderError(RuntimeError):
    """Raised when the external routing provider fails."""

    def __init__(self, message, status_code=502, error_code="ROUTING_PROVIDER_ERROR"):
        super().__init__(message)
        self.status_code = status_code
        self.error_code = error_code


def validate_route_coordinates(coordinates):
    """Validate exactly two [longitude, latitude] points in Madison."""

    if not isinstance(coordinates, list) or len(coordinates) != 2:
        raise RoutingValidationError(
            "Coordinates must contain exactly a start and destination point."
        )

    west, south, east, north = MADISON_BBOX
    validated = []

    for index, point in enumerate(coordinates):
        if not isinstance(point, (list, tuple)) or len(point) != 2:
            raise RoutingValidationError(
                f"Coordinate {index + 1} must be [longitude, latitude]."
            )

        longitude, latitude = point

        if isinstance(longitude, bool) or isinstance(latitude, bool):
            raise RoutingValidationError("Coordinates must be numeric.")

        try:
            lon = float(longitude)
            lat = float(latitude)
        except (TypeError, ValueError):
            raise RoutingValidationError("Coordinates must be numeric.")

        if not math.isfinite(lon) or not math.isfinite(lat):
            raise RoutingValidationError("Coordinates must be finite numbers.")

        if not (west <= lon <= east and south <= lat <= north):
            raise RoutingValidationError(
                "Both route points must be inside the Madison pilot area."
            )

        validated.append([lon, lat])

    return validated


def extract_provider_message(raw_body):
    """Extract a readable error message without exposing credentials."""

    try:
        data = json.loads(raw_body)
        error = data.get("error", data)

        if isinstance(error, dict):
            return (
                    error.get("message")
                    or error.get("description")
                    or "The routing provider rejected the request."
            )
    except (ValueError, TypeError):
        pass

    return "The routing provider returned an unreadable error response."


def request_provider_route(coordinates, profile, request_alternatives=True):
    """Request one or more GeoJSON routes from HeiGIT openrouteservice."""

    api_key = os.getenv("ORS_API_KEY")

    if not api_key:
        raise RoutingProviderError(
            "The server routing key is not configured.",
            503,
            "ROUTING_KEY_NOT_CONFIGURED",
        )

    endpoint = (
        f"{ORS_BASE_URL}/v2/directions/{profile}/geojson"
    )

    request_body = {
        "coordinates": coordinates,
        "instructions": True,
        "units": "m",
        "language": "en",
        "extra_info": [
            "surface",
            "steepness",
            "waytype",
        ],
    }

    if request_alternatives:
        request_body["alternative_routes"] = DEFAULT_ALTERNATIVE_ROUTES.copy()

    request = Request(
        endpoint,
        data=json.dumps(request_body).encode("utf-8"),
        headers={
            "Authorization": api_key,
            "Content-Type": "application/json",
            "Accept": "application/geo+json, application/json",
        },
        method="POST",
    )

    try:
        with urlopen(
                request,
                timeout=ORS_TIMEOUT_SECONDS,
        ) as response:
            response_body = response.read().decode("utf-8")

        return json.loads(response_body)

    except HTTPError as exc:
        raw_body = exc.read().decode("utf-8", errors="replace")
        provider_message = extract_provider_message(raw_body)

        if exc.code in (401, 403):
            raise RoutingProviderError(
                "HeiGIT rejected the routing credentials. Check the server key.",
                502,
                "ROUTING_PROVIDER_AUTH_FAILED",
            ) from exc

        if exc.code == 429:
            raise RoutingProviderError(
                "The routing provider rate limit was reached.",
                503,
                "ROUTING_PROVIDER_RATE_LIMITED",
            ) from exc

        raise RoutingProviderError(
            f"HeiGIT routing request failed: {provider_message}",
            502,
            "ROUTING_PROVIDER_REQUEST_FAILED",
        ) from exc

    except URLError as exc:
        raise RoutingProviderError(
            "Could not connect to the HeiGIT routing service.",
            503,
            "ROUTING_PROVIDER_UNAVAILABLE",
        ) from exc

    except TimeoutError as exc:
        raise RoutingProviderError(
            "The routing provider took too long to respond.",
            504,
            "ROUTING_PROVIDER_TIMEOUT",
        ) from exc

    except (ValueError, UnicodeDecodeError) as exc:
        raise RoutingProviderError(
            "The routing provider returned invalid JSON.",
            502,
            "ROUTING_PROVIDER_INVALID_RESPONSE",
        ) from exc


def calculate_route(payload):
    """Validate input, request a route, and normalize the GeoJSON response."""

    if not isinstance(payload, dict):
        raise RoutingValidationError(
            "Request body must be a JSON object."
        )

    profile = str(
        payload.get("profile", "wheelchair")
    ).strip().lower()

    if profile not in ALLOWED_PROFILES:
        raise RoutingValidationError(
            "Profile must be wheelchair or foot-walking."
        )

    coordinates = validate_route_coordinates(
        payload.get("coordinates")
    )

    provider_data = request_provider_route(
        coordinates,
        profile,
        request_alternatives=True,
    )

    features = provider_data.get("features", [])

    if not features:
        raise RoutingProviderError(
            "No route was found between the selected points.",
            422,
            "NO_ROUTE_FOUND",
        )

    routes = []

    for feature in features:
        properties = feature.get("properties") or {}
        summary = properties.get("summary") or {}
        geometry = feature.get("geometry")

        if not geometry or not geometry.get("coordinates"):
            continue

        route_number = len(routes) + 1
        routes.append({
            "routeId": f"route-{route_number}",
            "routeNumber": route_number,
            "label": "Provider recommended" if route_number == 1 else f"Alternative {route_number}",
            "distanceMeters": summary.get("distance"),
            "durationSeconds": summary.get("duration"),
            "geometry": geometry,
            "segments": properties.get("segments", []),
            "extras": properties.get("extras", {}),
        })

    if not routes:
        raise RoutingProviderError(
            "The provider returned a route without usable geometry.",
            502,
            "ROUTING_GEOMETRY_MISSING",
        )

    return {
        "provider": "HeiGIT openrouteservice",
        "profile": profile,
        "routeCount": len(routes),
        "requestedRouteCount": DEFAULT_ALTERNATIVE_ROUTES["target_count"],
        "alternativesAvailable": len(routes) > 1,
        "routes": routes,
        "disclaimer": (
            "This route is calculated from mapped network attributes. "
            "It does not guarantee current sidewalk accessibility or "
            "the absence of winter hazards."
        ),
    }
