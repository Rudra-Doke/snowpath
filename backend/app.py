import base64
import json
import os
import traceback

from datetime import datetime, timezone

from project_sidewalk import fetch_accessibility_clusters

from hazards import (
    HazardStorageError,
    HazardValidationError,
    create_hazard_report,
    list_hazard_reports,
)

from route_evidence import attach_route_evidence

from route_feedback import (
    FeedbackStorageError,
    FeedbackValidationError,
    create_route_feedback,
    list_route_feedback,
)

from routing import (
    RoutingProviderError,
    RoutingValidationError,
    calculate_route,
)


CORS_HEADERS = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": os.getenv("FRONTEND_ORIGIN", "http://localhost:3000"),
    "Access-Control-Allow-Headers": "content-type,authorization",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
}


class RequestBodyError(ValueError):
    """Raised when an API request body is missing or invalid."""


def make_response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": CORS_HEADERS,
        "body": json.dumps(body, ensure_ascii=False),
    }


def get_request_body(event):
    """Decode and validate an API Gateway JSON request body."""

    body = event.get("body")

    if not body:
        raise RequestBodyError(
            "Request body is required."
        )

    if event.get("isBase64Encoded"):
        try:
            body = base64.b64decode(body).decode("utf-8")
        except Exception as exc:
            raise RequestBodyError(
                "Request body contains invalid encoded data."
            ) from exc

    try:
        payload = json.loads(body)

    except (ValueError, TypeError, UnicodeDecodeError) as exc:
        raise RequestBodyError(
            "Request body must contain valid JSON."
        ) from exc

    if not isinstance(payload, dict):
        raise RequestBodyError(
            "Request body must be a JSON object."
        )

    return payload


def handler(event, context):
    """SNOWPATH API entry point."""

    request_context = event.get("requestContext") or {}
    http_context = request_context.get("http") or {}

    method = (
            http_context.get("method")
            or event.get("httpMethod", "GET")
    )

    path = event.get("rawPath") or event.get("path", "/")

    # CORS preflight
    if method == "OPTIONS":
        return {
            "statusCode": 204,
            "headers": CORS_HEADERS,
            "body": "",
        }

    # Health endpoint
    if method == "GET" and path == "/v1/health":
        return make_response(200, {
            "service": "snowpath-api",
            "status": "healthy",
            "environment": os.getenv("ENVIRONMENT", "local"),
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "message": "SNOWPATH backend is operational.",
        })

    # Project Sidewalk accessibility data
    if method == "GET" and path == "/v1/accessibility":
        query = event.get("queryStringParameters") or {}

        try:
            result = fetch_accessibility_clusters(
                query.get("bbox")
            )

            return make_response(200, result)

        except ValueError as exc:
            return make_response(400, {
                "error": "INVALID_BBOX",
                "message": str(exc),
            })

        except Exception:
            print("========== ACCESSIBILITY API ERROR ==========")
            traceback.print_exc()
            print("========== END ACCESSIBILITY ERROR ==========")

            return make_response(502, {
                "error": "ACCESSIBILITY_SOURCE_UNAVAILABLE",
                "message": (
                    "The Project Sidewalk data source "
                    "could not be reached."
                ),
            })

    # Calculate a wheelchair or pedestrian route
    if method == "POST" and path == "/v1/routes":
        try:
            payload = get_request_body(event)
            result = calculate_route(payload)

            # Evidence sources are independent: a failure in one source must
            # not erase a valid network route or be presented as zero hazards.
            accessibility_data = None
            hazard_data = None
            evidence_source_errors = {}

            try:
                accessibility_data = fetch_accessibility_clusters()
            except Exception as exc:
                print("Route evidence: Project Sidewalk unavailable:", str(exc))
                evidence_source_errors["accessibility"] = "UNAVAILABLE"

            try:
                hazard_data = list_hazard_reports(limit=500)
            except Exception as exc:
                print("Route evidence: hazard reports unavailable:", str(exc))
                evidence_source_errors["winterHazards"] = "UNAVAILABLE"

            result = attach_route_evidence(
                result,
                accessibility=accessibility_data,
                hazards=hazard_data,
            )
            result["evidenceSourceErrors"] = evidence_source_errors

            return make_response(200, result)

        except (RequestBodyError, RoutingValidationError) as exc:
            return make_response(400, {
                "error": "INVALID_ROUTE_REQUEST",
                "message": str(exc),
            })

        except RoutingProviderError as exc:
            print(
                "Routing provider request failed:",
                exc.error_code,
                str(exc),
            )

            return make_response(exc.status_code, {
                "error": exc.error_code,
                "message": str(exc),
            })

        except Exception:
            print("========== UNEXPECTED ROUTING ERROR ==========")
            traceback.print_exc()
            print("========== END ROUTING ERROR ==========")

            return make_response(500, {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected routing error occurred.",
            })

    # Retrieve community winter hazard reports
    if method == "GET" and path == "/v1/hazards":
        query = event.get("queryStringParameters") or {}

        try:
            result = list_hazard_reports(
                raw_bbox=query.get("bbox"),
                limit=query.get("limit", 200),
            )

            return make_response(200, result)

        except HazardValidationError as exc:
            return make_response(400, {
                "error": "INVALID_REQUEST",
                "message": str(exc),
            })

        except HazardStorageError:
            print("========== HAZARD RETRIEVAL DEBUG ==========")
            traceback.print_exc()
            print("========== END HAZARD RETRIEVAL DEBUG ==========")

            return make_response(503, {
                "error": "HAZARD_STORAGE_UNAVAILABLE",
                "message": (
                    "Hazard reports are temporarily unavailable."
                ),
            })

        except Exception:
            print("========== UNEXPECTED HAZARD RETRIEVAL ERROR ==========")
            traceback.print_exc()
            print("========== END UNEXPECTED ERROR ==========")

            return make_response(500, {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
            })

    # Submit a community winter hazard report
    if method == "POST" and path == "/v1/hazards":
        try:
            payload = get_request_body(event)
            result = create_hazard_report(payload)

            return make_response(201, {
                "message": "Hazard report submitted successfully.",
                "report": result,
            })

        except (RequestBodyError, HazardValidationError) as exc:
            return make_response(400, {
                "error": "INVALID_HAZARD_REPORT",
                "message": str(exc),
            })

        except HazardStorageError:
            print("========== HAZARD SUBMISSION DEBUG ==========")
            traceback.print_exc()
            print("========== END HAZARD SUBMISSION DEBUG ==========")

            return make_response(503, {
                "error": "HAZARD_STORAGE_UNAVAILABLE",
                "message": "The hazard report could not be saved.",
            })

        except Exception:
            print("========== UNEXPECTED HAZARD SUBMISSION ERROR ==========")
            traceback.print_exc()
            print("========== END UNEXPECTED ERROR ==========")

            return make_response(500, {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
            })

    # Retrieve community route-experience feedback
    if method == "GET" and path == "/v1/feedback":
        query = event.get("queryStringParameters") or {}
        try:
            result = list_route_feedback(limit=query.get("limit", 100))
            return make_response(200, result)
        except FeedbackValidationError as exc:
            return make_response(400, {
                "error": "INVALID_FEEDBACK_QUERY",
                "message": str(exc),
            })
        except FeedbackStorageError:
            print("========== ROUTE FEEDBACK RETRIEVAL DEBUG ==========")
            traceback.print_exc()
            print("========== END ROUTE FEEDBACK RETRIEVAL DEBUG ==========")
            return make_response(503, {
                "error": "FEEDBACK_STORAGE_UNAVAILABLE",
                "message": "Route feedback is temporarily unavailable.",
            })
        except Exception:
            print("========== UNEXPECTED ROUTE FEEDBACK RETRIEVAL ERROR ==========")
            traceback.print_exc()
            print("========== END UNEXPECTED ROUTE FEEDBACK ERROR ==========")
            return make_response(500, {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
            })

    # Submit community route-experience feedback
    if method == "POST" and path == "/v1/feedback":
        try:
            payload = get_request_body(event)
            result = create_route_feedback(payload)
            return make_response(201, {
                "message": "Route feedback submitted successfully.",
                "feedback": result,
            })
        except (RequestBodyError, FeedbackValidationError) as exc:
            return make_response(400, {
                "error": "INVALID_ROUTE_FEEDBACK",
                "message": str(exc),
            })
        except FeedbackStorageError:
            print("========== ROUTE FEEDBACK SUBMISSION DEBUG ==========")
            traceback.print_exc()
            print("========== END ROUTE FEEDBACK SUBMISSION DEBUG ==========")
            return make_response(503, {
                "error": "FEEDBACK_STORAGE_UNAVAILABLE",
                "message": "Route feedback could not be saved.",
            })
        except Exception:
            print("========== UNEXPECTED ROUTE FEEDBACK SUBMISSION ERROR ==========")
            traceback.print_exc()
            print("========== END UNEXPECTED ROUTE FEEDBACK ERROR ==========")
            return make_response(500, {
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
            })

    # Unknown endpoint
    return make_response(404, {
        "error": "NOT_FOUND",
        "message": "The requested endpoint does not exist.",
    })
