"""Persist community-submitted route experience feedback for SNOWPATH."""

import math
import uuid
from datetime import datetime, timezone
from decimal import Decimal

from boto3.dynamodb.conditions import Key
from botocore.exceptions import BotoCoreError, ClientError

from hazards import get_table, json_safe
from project_sidewalk import MADISON_BBOX


FEEDBACK_TYPES = {
    "PASSABLE",
    "PARTIALLY_BLOCKED",
    "BLOCKED",
    "ACCESSIBILITY_ISSUE",
    "OTHER",
}


class FeedbackValidationError(ValueError):
    """Raised when submitted route feedback is invalid."""


class FeedbackStorageError(RuntimeError):
    """Raised when route feedback cannot be read or written."""


def utc_now():
    return datetime.now(timezone.utc).isoformat()


def _validate_route_point(value, label):
    if value is None:
        return None

    if not isinstance(value, (list, tuple)) or len(value) != 2:
        raise FeedbackValidationError(
            f"{label} must be [longitude, latitude]."
        )

    try:
        longitude = float(value[0])
        latitude = float(value[1])
    except (TypeError, ValueError):
        raise FeedbackValidationError(
            f"{label} must contain valid numeric coordinates."
        )

    if not math.isfinite(longitude) or not math.isfinite(latitude):
        raise FeedbackValidationError(
            f"{label} coordinates must be finite numbers."
        )

    west, south, east, north = MADISON_BBOX
    if not (west <= longitude <= east and south <= latitude <= north):
        raise FeedbackValidationError(
            f"{label} must be inside the verified Madison pilot area."
        )

    return [Decimal(str(longitude)), Decimal(str(latitude))]


def create_route_feedback(payload):
    """Validate and persist one community route-experience record."""

    if not isinstance(payload, dict):
        raise FeedbackValidationError("Request body must be a JSON object.")

    feedback_type = str(payload.get("feedbackType", "")).strip().upper()
    if feedback_type not in FEEDBACK_TYPES:
        raise FeedbackValidationError(
            "Choose PASSABLE, PARTIALLY_BLOCKED, BLOCKED, "
            "ACCESSIBILITY_ISSUE or OTHER."
        )

    comment = payload.get("comment", "")
    if not isinstance(comment, str):
        raise FeedbackValidationError("Feedback comment must be text.")
    comment = comment.strip()
    if len(comment) < 5:
        raise FeedbackValidationError(
            "Please provide at least 5 characters describing the route experience."
        )
    if len(comment) > 500:
        raise FeedbackValidationError("Feedback cannot exceed 500 characters.")

    route_id = payload.get("routeId")
    route_label = payload.get("routeLabel")
    if route_id is not None:
        if not isinstance(route_id, str) or not route_id.strip() or len(route_id.strip()) > 128:
            raise FeedbackValidationError("Route ID must be a short text value.")
        route_id = route_id.strip()

    if route_label is not None:
        if not isinstance(route_label, str) or len(route_label.strip()) > 120:
            raise FeedbackValidationError("Route label cannot exceed 120 characters.")
        route_label = route_label.strip() or None

    start_point = _validate_route_point(payload.get("startPoint"), "Starting point")
    destination_point = _validate_route_point(
        payload.get("destinationPoint"), "Destination"
    )
    if (start_point is None) != (destination_point is None):
        raise FeedbackValidationError(
            "Both route endpoints are required when attaching route coordinates."
        )

    feedback_id = str(uuid.uuid4())
    created_at = utc_now()

    item = {
        "PK": f"FEEDBACK#{feedback_id}",
        "SK": "FEEDBACK",
        "GSI1PK": "FEEDBACK",
        "GSI1SK": f"{created_at}#{feedback_id}",
        "feedbackId": feedback_id,
        "feedbackType": feedback_type,
        "comment": comment,
        "routeId": route_id or "",
        "routeLabel": route_label or "",
        "startPoint": start_point or [],
        "destinationPoint": destination_point or [],
        "createdAt": created_at,
        "status": "RECEIVED",
        "verificationStatus": "UNVERIFIED",
        "source": "COMMUNITY",
        "schemaVersion": 1,
    }

    try:
        table = get_table()
        table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(PK)",
        )
    except (BotoCoreError, ClientError) as exc:
        raise FeedbackStorageError(
            f"Could not save route feedback: {exc}"
        ) from exc
    except Exception as exc:
        raise FeedbackStorageError(
            f"Unexpected route feedback storage error: {exc}"
        ) from exc

    public_item = {
        key: value
        for key, value in item.items()
        if key not in {"PK", "SK", "GSI1PK", "GSI1SK"}
    }
    return json_safe(public_item)


def list_route_feedback(limit=100):
    """Return recent community route feedback using the existing GSI1 index."""

    try:
        limit = int(limit)
    except (TypeError, ValueError):
        raise FeedbackValidationError("Limit must be a valid integer.")

    if not 1 <= limit <= 500:
        raise FeedbackValidationError("Limit must be between 1 and 500.")

    try:
        table = get_table()
        response = table.query(
            IndexName="GSI1",
            KeyConditionExpression=Key("GSI1PK").eq("FEEDBACK"),
            ScanIndexForward=False,
            Limit=limit,
        )
        records = []
        for item in response.get("Items", []):
            public_item = {
                key: value
                for key, value in item.items()
                if key not in {"PK", "SK", "GSI1PK", "GSI1SK"}
            }
            records.append(json_safe(public_item))

        return {
            "source": "SNOWPATH community route feedback",
            "city": "Madison, Wisconsin, USA",
            "recordCount": len(records),
            "retrievedAt": utc_now(),
            "features": records,
        }
    except (BotoCoreError, ClientError) as exc:
        raise FeedbackStorageError(
            f"Could not retrieve route feedback: {exc}"
        ) from exc
    except Exception as exc:
        raise FeedbackStorageError(
            f"Unexpected route feedback retrieval error: {exc}"
        ) from exc
