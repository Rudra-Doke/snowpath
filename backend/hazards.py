
import math
import os
import uuid

from datetime import datetime, timezone
from decimal import Decimal

import boto3
from boto3.dynamodb.conditions import Key
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from project_sidewalk import MADISON_BBOX, parse_bbox


HAZARD_TYPES = {
    "SNOW_COVER",
    "ICE",
    "SLUSH",
    "SNOWBANK",
    "BLOCKED_CURB_RAMP",
    "OTHER",
}

SEVERITY_LEVELS = {"LOW", "MEDIUM", "HIGH"}

GRID_SIZE = 100


class HazardValidationError(ValueError):
    """Raised when a submitted hazard report is invalid."""


class HazardStorageError(RuntimeError):
    """Raised when hazard storage operations fail."""


def is_local_environment():
    """Determine whether the application is running locally."""

    environment = os.getenv("ENVIRONMENT", "").lower()
    sam_local = os.getenv("AWS_SAM_LOCAL", "").lower()

    return (
            environment in {"local", "development", "dev"}
            or sam_local == "true"
            or bool(os.getenv("DYNAMODB_ENDPOINT"))
    )


def get_table():
    """Connect to DynamoDB using local or deployed AWS credentials."""

    region = (
            os.getenv("AWS_DEFAULT_REGION")
            or os.getenv("AWS_REGION")
            or "ap-south-1"
    )

    table_name = os.getenv("TABLE_NAME", "SnowPathData")

    local_mode = is_local_environment()

    try:
        if local_mode:
            # SAM runs the Lambda inside Docker.
            # host.docker.internal reaches DynamoDB Local on the host.
            endpoint = (
                    os.getenv("DYNAMODB_ENDPOINT")
                    or "http://host.docker.internal:8000"
            )

            # Create an isolated session with dummy local credentials.
            # This prevents expired AWS credentials and session tokens
            # from being inherited by the local DynamoDB client.
            session = boto3.Session(
                aws_access_key_id="local",
                aws_secret_access_key="local",
                region_name=region,
            )

            database = session.resource(
                "dynamodb",
                endpoint_url=endpoint,
                config=Config(
                    signature_version="v4",
                    connect_timeout=5,
                    read_timeout=10,
                    retries={"max_attempts": 2},
                ),
            )

            print(
                f"SNOWPATH DynamoDB: LOCAL mode | "
                f"endpoint={endpoint} | region={region}"
            )

        else:
            # In AWS Lambda, use the normal IAM execution role.
            session = boto3.Session(region_name=region)

            database = session.resource(
                "dynamodb",
                config=Config(
                    connect_timeout=5,
                    read_timeout=10,
                    retries={"max_attempts": 3},
                ),
            )

            print(
                f"SNOWPATH DynamoDB: AWS mode | "
                f"region={region} | table={table_name}"
            )

        return database.Table(table_name)

    except Exception as exc:
        raise HazardStorageError(
            f"Could not initialize DynamoDB: {exc}"
        ) from exc


def utc_now():
    """Return the current UTC timestamp."""

    return datetime.now(timezone.utc).isoformat()


def json_safe(value):
    """Convert DynamoDB Decimal values into JSON-compatible values."""

    if isinstance(value, Decimal):
        if value == value.to_integral_value():
            return int(value)

        return float(value)

    if isinstance(value, dict):
        return {
            key: json_safe(item)
            for key, item in value.items()
        }

    if isinstance(value, list):
        return [
            json_safe(item)
            for item in value
        ]

    return value


def validate_coordinates(latitude, longitude):
    """Validate coordinates against the Madison pilot boundaries."""

    try:
        if isinstance(latitude, bool) or isinstance(longitude, bool):
            raise ValueError

        lat = float(latitude)
        lon = float(longitude)

        if not math.isfinite(lat) or not math.isfinite(lon):
            raise ValueError

    except (TypeError, ValueError):
        raise HazardValidationError(
            "Latitude and longitude must be valid numbers."
        )

    west, south, east, north = MADISON_BBOX

    if not (
            south <= lat <= north
            and west <= lon <= east
    ):
        raise HazardValidationError(
            "The location must be inside the verified Madison pilot area."
        )

    return lat, lon


def normalize_observed_at(value):
    """Validate and normalize a user-provided observation timestamp."""

    if value is None or value == "":
        return utc_now()

    try:
        parsed = datetime.fromisoformat(
            str(value).replace("Z", "+00:00")
        )

        if parsed.tzinfo is None:
            raise ValueError

        return parsed.astimezone(timezone.utc).isoformat()

    except (TypeError, ValueError):
        raise HazardValidationError(
            "observedAt must be an ISO 8601 timestamp with a timezone."
        )


def geo_partition(latitude, longitude):
    """Generate a geographic partition key."""

    lat_cell = math.floor((latitude + 90) * GRID_SIZE)
    lon_cell = math.floor((longitude + 180) * GRID_SIZE)

    return f"GEO#{lat_cell}#{lon_cell}"


def create_hazard_report(payload):
    """Validate and persist a community-submitted winter hazard."""

    if not isinstance(payload, dict):
        raise HazardValidationError(
            "Request body must be a JSON object."
        )

    hazard_type = str(
        payload.get("type", "")
    ).upper()

    if hazard_type not in HAZARD_TYPES:
        raise HazardValidationError(
            "Unsupported hazard type. Choose SNOW_COVER, ICE, SLUSH, "
            "SNOWBANK, BLOCKED_CURB_RAMP or OTHER."
        )

    severity = str(
        payload.get("severity", "MEDIUM")
    ).upper()

    if severity not in SEVERITY_LEVELS:
        raise HazardValidationError(
            "Severity must be LOW, MEDIUM or HIGH."
        )

    latitude, longitude = validate_coordinates(
        payload.get("latitude"),
        payload.get("longitude"),
    )

    description = payload.get("description", "")

    if not isinstance(description, str):
        raise HazardValidationError(
            "Description must be text."
        )

    description = description.strip()

    if len(description) > 500:
        raise HazardValidationError(
            "Description cannot exceed 500 characters."
        )

    observed_at = normalize_observed_at(
        payload.get("observedAt")
    )

    report_id = str(uuid.uuid4())
    created_at = utc_now()

    item = {
        "PK": f"HAZARD#{report_id}",
        "SK": "REPORT",
        "GSI1PK": geo_partition(latitude, longitude),
        "GSI1SK": f"{created_at}#{report_id}",
        "reportId": report_id,
        "type": hazard_type,
        "severity": severity,
        "description": description,
        "latitude": Decimal(str(latitude)),
        "longitude": Decimal(str(longitude)),
        "observedAt": observed_at,
        "createdAt": created_at,
        "verificationStatus": "UNVERIFIED",
        "status": "ACTIVE",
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
        raise HazardStorageError(
            f"Could not save the hazard report: {exc}"
        ) from exc

    except Exception as exc:
        raise HazardStorageError(
            f"Unexpected hazard storage error: {exc}"
        ) from exc

    public_item = {
        key: value
        for key, value in item.items()
        if key not in {"PK", "SK", "GSI1PK", "GSI1SK"}
    }

    return json_safe(public_item)


def list_hazard_reports(raw_bbox=None, limit=200):
    """Retrieve community hazard reports inside a geographic bounding box."""

    try:
        bbox = parse_bbox(raw_bbox)

    except ValueError as exc:
        raise HazardValidationError(str(exc)) from exc

    try:
        limit = int(limit)

    except (TypeError, ValueError):
        raise HazardValidationError(
            "Limit must be a valid integer."
        )

    if not 1 <= limit <= 500:
        raise HazardValidationError(
            "Limit must be between 1 and 500."
        )

    west, south, east, north = bbox

    lat_start = math.floor((south + 90) * GRID_SIZE)
    lat_end = math.floor((north + 90) * GRID_SIZE)

    lon_start = math.floor((west + 180) * GRID_SIZE)
    lon_end = math.floor((east + 180) * GRID_SIZE)

    reports = []

    try:
        table = get_table()

        for lat_cell in range(lat_start, lat_end + 1):

            for lon_cell in range(lon_start, lon_end + 1):

                partition = f"GEO#{lat_cell}#{lon_cell}"

                query_args = {
                    "IndexName": "GSI1",
                    "KeyConditionExpression": Key("GSI1PK").eq(
                        partition
                    ),
                    "ScanIndexForward": False,
                }

                while True:
                    response = table.query(**query_args)

                    for item in response.get("Items", []):

                        lat = float(item["latitude"])
                        lon = float(item["longitude"])

                        # Verify the exact coordinates after the
                        # geographic partition query.
                        if not (
                                south <= lat <= north
                                and west <= lon <= east
                        ):
                            continue

                        public_item = {
                            key: value
                            for key, value in item.items()
                            if key not in {
                                "PK",
                                "SK",
                                "GSI1PK",
                                "GSI1SK",
                            }
                        }

                        reports.append(json_safe(public_item))

                        if len(reports) >= limit:
                            break

                    if len(reports) >= limit:
                        break

                    last_key = response.get("LastEvaluatedKey")

                    if not last_key:
                        break

                    query_args["ExclusiveStartKey"] = last_key

                if len(reports) >= limit:
                    break

            if len(reports) >= limit:
                break

    except (BotoCoreError, ClientError) as exc:
        raise HazardStorageError(
            f"Could not retrieve hazard reports: {exc}"
        ) from exc

    except Exception as exc:
        raise HazardStorageError(
            f"Unexpected hazard retrieval error: {exc}"
        ) from exc

    reports.sort(
        key=lambda report: report["createdAt"],
        reverse=True,
    )

    return {
        "source": "SNOWPATH community reports",
        "city": "Madison, Wisconsin, USA",
        "recordCount": len(reports),
        "bbox": list(bbox),
        "retrievedAt": utc_now(),
        "features": reports,
    }
