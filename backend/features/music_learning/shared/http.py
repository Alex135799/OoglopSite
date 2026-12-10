import base64
import json
from datetime import datetime, timezone
from decimal import Decimal

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover - Lambda images include tzdata
    ZoneInfo = None


class HttpError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def json_default(value):
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, set):
        return sorted(value)
    return str(value)


def json_response(status_code: int, body):
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body, default=json_default),
    }


def no_content():
    return {"statusCode": 204}


def handle_error(error):
    if isinstance(error, HttpError):
        return json_response(error.status_code, {"message": error.message})
    print(f"Unhandled error: {error!r}")
    return json_response(500, {"message": "Internal server error."})


def _claims(event):
    return (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )


def get_user_id(event) -> str:
    sub = _claims(event).get("sub")
    if not isinstance(sub, str) or not sub:
        raise HttpError(401, "Unauthorized")
    return sub


def get_email(event) -> str:
    email = _claims(event).get("email")
    return email if isinstance(email, str) else ""


def parse_body(event):
    body = event.get("body")
    if body is None:
        raise HttpError(400, "A JSON body is required.")
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8")
    try:
        return json.loads(body)
    except (TypeError, ValueError):
        raise HttpError(400, "The request body is not valid JSON.")


def require_path_param(event, name: str) -> str:
    value = (event.get("pathParameters") or {}).get(name)
    if not value:
        raise HttpError(400, f"Missing path parameter {name}.")
    return value


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def local_date_for(iso_value: str, timezone_name: str) -> str:
    if ZoneInfo is None:
        return iso_value[:10]
    try:
        parsed = datetime.fromisoformat(iso_value.replace("Z", "+00:00"))
        return parsed.astimezone(ZoneInfo(timezone_name)).date().isoformat()
    except Exception:
        return iso_value[:10]


def require_dict(value, field: str):
    if not isinstance(value, dict):
        raise HttpError(400, f"{field} must be an object.")
    return value


def require_list(value, field: str):
    if not isinstance(value, list):
        raise HttpError(400, f"{field} must be an array.")
    return value


def require_string(value, field: str, allow_empty=False) -> str:
    if not isinstance(value, str) or (not allow_empty and not value.strip()):
        raise HttpError(400, f"{field} must be a non-empty string.")
    return value


def optional_string(value, field: str, default=""):
    if value is None:
        return default
    if not isinstance(value, str):
        raise HttpError(400, f"{field} must be a string.")
    return value


def require_number(value, field: str):
    if isinstance(value, bool) or not isinstance(value, (int, float, Decimal)):
        raise HttpError(400, f"{field} must be a number.")
    return value


def require_int(value, field: str):
    number = require_number(value, field)
    if isinstance(number, Decimal):
        number = int(number)
    if not isinstance(number, int):
        raise HttpError(400, f"{field} must be an integer.")
    return number
