from .http import HttpError

MAX_UPLOAD_BYTES = 15 * 1024 * 1024
ALLOWED_FORMATS = {
    "gp3",
    "gp4",
    "gp5",
    "gpx",
    "gp",
    "musicxml",
    "xml",
    "mxl",
    "cap",
    "capx",
}

CONTENT_TYPES = {
    "gp3": "application/octet-stream",
    "gp4": "application/octet-stream",
    "gp5": "application/octet-stream",
    "gpx": "application/zip",
    "gp": "application/zip",
    "musicxml": "application/xml",
    "xml": "application/xml",
    "mxl": "application/zip",
    "cap": "application/xml",
    "capx": "application/zip",
}


def normalize_format(value: str) -> str:
    fmt = value.lstrip(".").lower()
    if fmt not in ALLOWED_FORMATS:
        raise HttpError(400, "Unsupported score format.")
    return fmt


def validate_upload(file_name: str, file_format: str, size_bytes: int) -> str:
    fmt = normalize_format(file_format)
    file_ext = ""
    if "." in file_name:
        file_ext = file_name.rsplit(".", 1)[1].lower()
    if file_ext and file_ext != fmt:
        raise HttpError(400, "The file extension does not match the declared format.")
    if size_bytes > MAX_UPLOAD_BYTES:
        raise HttpError(400, "Song files must be 15 MB or smaller.")
    return fmt
