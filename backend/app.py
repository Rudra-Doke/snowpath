
import json
import os
from datetime import datetime, timezone


def handler(event, context):
    """
    Initial SNOWPATH AWS Lambda health-check handler.
    """

    response_body = {
        "service": "snowpath-api",
        "status": "healthy",
        "environment": os.getenv("ENVIRONMENT", "local"),
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "message": "SNOWPATH backend is operational."
    }

    return {
        "statusCode": 200,
        "headers": {
            "Content-Type": "application/json",
            "Cache-Control": "no-store"
        },
        "body": json.dumps(response_body)
    }
