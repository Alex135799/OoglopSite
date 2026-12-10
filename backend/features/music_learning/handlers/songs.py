import os
import uuid

import boto3
from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from shared.ddb import Tables, batch_delete, batch_put, query_all, table
from shared.http import (
    HttpError,
    get_user_id,
    handle_error,
    json_response,
    no_content,
    now_iso,
    optional_string,
    parse_body,
    require_int,
    require_list,
    require_number,
    require_path_param,
    require_string,
)
from shared.keys import score_key, song_key
from shared.validation import (
    CONTENT_TYPES,
    MAX_UPLOAD_BYTES,
    validate_upload,
)

_s3 = boto3.client("s3")


def _bucket() -> str:
    value = os.environ.get("UPLOADS_BUCKET")
    if not value:
        raise RuntimeError("Missing UPLOADS_BUCKET")
    return value


def _get_song(user_id, song_id):
    response = table(Tables.songs()).get_item(
        Key={"userId": user_id, "SK": song_key(song_id)}
    )
    item = response.get("Item")
    if not item or item.get("deletedAt"):
        raise HttpError(404, "Song not found.")
    return item


def _assert_folder(user_id, folder_id):
    if not folder_id:
        return
    response = table(Tables.folders()).get_item(
        Key={"userId": user_id, "folderId": folder_id}
    )
    if not response.get("Item"):
        raise HttpError(404, "Folder not found.")


def _delete_score_chunks(user_id, song_id):
    items = query_all(
        table(Tables.songs()),
        KeyConditionExpression=Key("userId").eq(user_id)
        & Key("SK").begins_with(f"SCORE#{song_id}#"),
    )
    keys = [{"userId": user_id, "SK": item["SK"]} for item in items]
    if keys:
        batch_delete(Tables.songs(), keys)


def _validated_score(body):
    events = require_list(body.get("events"), "events")
    chords = require_list(body.get("chords", []), "chords")
    if len(events) > 50_000:
        raise HttpError(400, "This score has too many events.")
    track_names = require_list(body.get("trackNames", []), "trackNames")
    return {
        "events": events,
        "chords": chords,
        "trackNames": [str(name) for name in track_names],
        "durationMs": require_number(body.get("durationMs", 0), "durationMs"),
        "tempo": require_number(body.get("tempo", 0), "tempo"),
        "timeSignature": optional_string(body.get("timeSignature"), "timeSignature"),
        "tuning": optional_string(body.get("tuning"), "tuning"),
        "capo": require_int(body.get("capo", 0), "capo"),
        "gradedNoteCount": require_int(body.get("gradedNoteCount", 0), "gradedNoteCount"),
        "chordBeatCount": require_int(body.get("chordBeatCount", 0), "chordBeatCount"),
    }


def _submit_score(user_id, song_id, body):
    song = _get_song(user_id, song_id)
    parsed = _validated_score(body)
    _delete_score_chunks(user_id, song_id)

    chunk_size = 400
    events = parsed["events"]
    chunk_count = (len(events) + chunk_size - 1) // chunk_size
    chunks = []
    for index in range(chunk_count):
        chunks.append(
            {
                "userId": user_id,
                "SK": score_key(song_id, index),
                "songId": song_id,
                "chunkIndex": index,
                "chunkCount": chunk_count,
                "events": events[index * chunk_size : (index + 1) * chunk_size],
            }
        )
    if chunks:
        batch_put(Tables.songs(), chunks)

    updated = {
        **song,
        **parsed,
        "status": "READY",
        "parseError": None,
        "updatedAt": now_iso(),
    }
    table(Tables.songs()).put_item(
        Item=updated,
        ConditionExpression="attribute_exists(userId)",
    )
    return updated


def handler(event, context=None):
    try:
        user_id = get_user_id(event)
        method = event["requestContext"]["http"]["method"]
        path = event.get("rawPath", "")
        song_id = (event.get("pathParameters") or {}).get("songId")

        if not song_id and method == "GET":
            songs = [
                song
                for song in query_all(
                    table(Tables.songs()),
                    KeyConditionExpression=Key("userId").eq(user_id)
                    & Key("SK").begins_with("SONG#"),
                )
                if not song.get("deletedAt")
            ]
            return json_response(200, {"songs": songs})

        if not song_id and method == "POST":
            body = parse_body(event)
            title = require_string(body.get("title"), "title")
            artist = optional_string(body.get("artist"), "artist")
            folder_id = body.get("folderId")
            if folder_id is not None and not isinstance(folder_id, str):
                raise HttpError(400, "folderId must be a string or null.")
            source_format = require_string(body.get("sourceFormat"), "sourceFormat")
            file_name = require_string(body.get("fileName"), "fileName")
            size_bytes = require_int(body.get("sizeBytes"), "sizeBytes")
            file_format = validate_upload(file_name, source_format, size_bytes)
            _assert_folder(user_id, folder_id)

            new_song_id = str(uuid.uuid4())
            key = f"users/{user_id}/songs/{new_song_id}/original.{file_format}"
            content_type = CONTENT_TYPES.get(file_format, "application/octet-stream")
            upload = _s3.generate_presigned_post(
                Bucket=_bucket(),
                Key=key,
                Fields={"Content-Type": content_type},
                Conditions=[
                    ["content-length-range", 1, MAX_UPLOAD_BYTES],
                    ["eq", "$Content-Type", content_type],
                    ["eq", "$key", key],
                ],
                ExpiresIn=900,
            )

            timestamp = now_iso()
            song = {
                "userId": user_id,
                "SK": song_key(new_song_id),
                "songId": new_song_id,
                "entityType": "SONG",
                "title": title.strip(),
                "artist": artist.strip(),
                "folderId": folder_id,
                "sourceFormat": file_format,
                "s3Key": key,
                "sizeBytes": size_bytes,
                "status": "UPLOADED",
                "trackNames": [],
                "durationMs": 0,
                "tempo": 0,
                "timeSignature": "",
                "tuning": "",
                "capo": 0,
                "gradedNoteCount": 0,
                "chordBeatCount": 0,
                "chords": [],
                "createdAt": timestamp,
                "updatedAt": timestamp,
            }
            table(Tables.songs()).put_item(
                Item=song,
                ConditionExpression="attribute_not_exists(userId)",
            )
            return json_response(201, {"songId": new_song_id, "upload": upload})

        if song_id and path.endswith("/file") and method == "GET":
            song = _get_song(user_id, song_id)
            url = _s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": _bucket(), "Key": song["s3Key"]},
                ExpiresIn=900,
            )
            return json_response(200, {"url": url})

        if song_id and path.endswith("/score") and method == "GET":
            song = _get_song(user_id, song_id)
            items = query_all(
                table(Tables.songs()),
                KeyConditionExpression=Key("userId").eq(user_id)
                & Key("SK").begins_with(f"SCORE#{song_id}#"),
            )
            events = []
            for item in sorted(items, key=lambda value: value["SK"]):
                events.extend(item.get("events", []))
            return json_response(
                200,
                {
                    "events": events,
                    "trackNames": song.get("trackNames", []),
                    "durationMs": song.get("durationMs", 0),
                },
            )

        if song_id and path.endswith("/score") and method == "POST":
            updated = _submit_score(user_id, song_id, parse_body(event))
            return json_response(200, {"song": updated})

        if song_id and method == "GET":
            return json_response(200, {"song": _get_song(user_id, song_id)})

        if song_id and method == "PATCH":
            song = _get_song(user_id, song_id)
            body = parse_body(event)
            if "folderId" in body:
                _assert_folder(user_id, body.get("folderId"))
            title = (
                require_string(body.get("title"), "title").strip()
                if body.get("title") is not None
                else song["title"]
            )
            artist = optional_string(body.get("artist"), "artist", song.get("artist", "")).strip()
            updated = {
                **song,
                "title": title,
                "artist": artist,
                "folderId": body["folderId"] if "folderId" in body else song.get("folderId"),
                "updatedAt": now_iso(),
            }
            table(Tables.songs()).put_item(
                Item=updated,
                ConditionExpression="attribute_exists(userId)",
            )
            return json_response(200, {"song": updated})

        if song_id and method == "DELETE":
            song = _get_song(user_id, song_id)
            table(Tables.songs()).put_item(
                Item={
                    **song,
                    "folderId": None,
                    "deletedAt": now_iso(),
                    "updatedAt": now_iso(),
                }
            )
            return no_content()

        if song_id:
            require_path_param(event, "songId")
        raise HttpError(405, "Method not allowed.")
    except Exception as error:
        return handle_error(error)
