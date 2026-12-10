from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from shared.ddb import Tables, client, query_all, serialize_item as _serialized, table
from shared.http import (
    HttpError,
    get_user_id,
    handle_error,
    json_response,
    local_date_for,
    now_iso,
    parse_body,
    require_dict,
    require_list,
    require_string,
)
from shared.keys import (
    note_chunk_key,
    performance_key,
    performance_notes_pk,
    song_history_key,
    song_key,
)

LOOKUP_PREFIX = "PERFID#"


def _get_song(user_id, song_id):
    response = table(Tables.songs()).get_item(
        Key={"userId": user_id, "SK": song_key(song_id)}
    )
    song = response.get("Item")
    if not song or song.get("deletedAt"):
        raise HttpError(404, "Song not found.")
    return song


def _get_lookup(user_id, performance_id):
    response = table(Tables.performances()).get_item(
        Key={"userId": user_id, "SK": f"{LOOKUP_PREFIX}{performance_id}"}
    )
    return response.get("Item")


def _get_summary_by_key(user_id, summary_key):
    response = table(Tables.performances()).get_item(
        Key={"userId": user_id, "SK": summary_key}
    )
    summary = response.get("Item")
    if not summary:
        raise HttpError(404, "Performance not found.")
    return summary


def _limit(value, fallback):
    try:
        parsed = int(value or fallback)
    except (TypeError, ValueError):
        return fallback
    return max(1, min(50, parsed))


def _validated_summary(body):
    summary = require_dict(body.get("summary"), "summary")
    require_string(summary.get("performanceId"), "summary.performanceId")
    if summary.get("kind") not in ("PERFORMANCE", "PRACTICE"):
        raise HttpError(400, "summary.kind must be PERFORMANCE or PRACTICE.")
    require_string(summary.get("songId"), "summary.songId")
    require_string(summary.get("songTitleSnapshot", ""), "summary.songTitleSnapshot", allow_empty=True)
    require_string(summary.get("timezone") or "UTC", "summary.timezone")
    chunks = require_list(body.get("chunks", []), "chunks")
    if len(chunks) > 90:
        raise HttpError(400, "The performance has too many note-result chunks.")
    return summary, chunks


def _save(user_id, song_id, body):
    song = _get_song(user_id, song_id)
    summary_input, chunks_input = _validated_summary(body)
    if summary_input["songId"] != song_id:
        raise HttpError(400, "The performance does not belong to this song.")

    created_at = now_iso()
    performance_id = summary_input["performanceId"]
    summary_key = performance_key(created_at, performance_id)
    is_performance = summary_input["kind"] == "PERFORMANCE"
    chunks = chunks_input if is_performance else []
    timezone_name = summary_input.get("timezone") or "UTC"

    summary = {
        **summary_input,
        "userId": user_id,
        "SK": summary_key,
        "songId": song_id,
        "songTitleSnapshot": song.get("title", ""),
        "createdAt": created_at,
        "localDate": local_date_for(created_at, timezone_name),
        "noteChunkCount": len(chunks),
        "songHistoryKey": song_history_key(user_id, song_id),
        "entityType": "PERFORMANCE",
    }

    transact_items = [
        {
            "Put": {
                "TableName": Tables.performances(),
                "Item": _serialized(
                    {
                        "userId": user_id,
                        "SK": f"{LOOKUP_PREFIX}{performance_id}",
                        "performanceKey": summary_key,
                        "songId": song_id,
                        "createdAt": created_at,
                    }
                ),
                "ConditionExpression": "attribute_not_exists(userId)",
            }
        },
        {
            "Put": {
                "TableName": Tables.performances(),
                "Item": _serialized(summary),
            }
        },
    ]
    for index, results in enumerate(chunks):
        transact_items.append(
            {
                "Put": {
                    "TableName": Tables.performance_notes(),
                    "Item": _serialized(
                        {
                            "PK": performance_notes_pk(user_id, performance_id),
                            "SK": note_chunk_key(index),
                            "userId": user_id,
                            "performanceId": performance_id,
                            "songId": song_id,
                            "chunkIndex": index,
                            "chunkCount": len(chunks),
                            "results": results,
                        }
                    ),
                }
            }
        )

    if len(transact_items) > 100:
        raise HttpError(400, "The performance is too long to save.")

    try:
        client().transact_write_items(TransactItems=transact_items)
        return 201, {"summary": summary}
    except ClientError as error:
        if error.response["Error"]["Code"] == "TransactionCanceledException":
            lookup = _get_lookup(user_id, performance_id)
            if lookup and lookup.get("performanceKey"):
                return 200, {"summary": _get_summary_by_key(user_id, lookup["performanceKey"])}
        raise


def handler(event, context=None):
    try:
        user_id = get_user_id(event)
        method = event["requestContext"]["http"]["method"]
        performance_id = (event.get("pathParameters") or {}).get("performanceId")
        song_id = (event.get("pathParameters") or {}).get("songId")

        if performance_id and method == "GET":
            lookup = _get_lookup(user_id, performance_id)
            if not lookup or not lookup.get("performanceKey"):
                raise HttpError(404, "Performance not found.")
            summary = _get_summary_by_key(user_id, lookup["performanceKey"])
            notes = query_all(
                table(Tables.performance_notes()),
                KeyConditionExpression=Key("PK").eq(
                    performance_notes_pk(user_id, performance_id)
                ),
            )
            results = []
            for item in sorted(notes, key=lambda value: value["SK"]):
                results.extend(item.get("results", []))
            results.sort(
                key=lambda value: value.get("expectedMs")
                if value.get("expectedMs") is not None
                else (value.get("playedMs") or 0)
            )
            return json_response(200, {"summary": summary, "results": results})

        if not performance_id and not song_id and method == "GET":
            limit = _limit((event.get("queryStringParameters") or {}).get("limit"), 10)
            response = table(Tables.performances()).query(
                KeyConditionExpression=Key("userId").eq(user_id)
                & Key("SK").begins_with("PERF#"),
                ScanIndexForward=False,
                Limit=limit,
            )
            return json_response(200, {"performances": response.get("Items", [])})

        if song_id and not performance_id and method == "GET":
            limit = _limit((event.get("queryStringParameters") or {}).get("limit"), 20)
            response = table(Tables.performances()).query(
                IndexName="SongHistoryIndex",
                KeyConditionExpression=Key("songHistoryKey").eq(
                    song_history_key(user_id, song_id)
                ),
                ScanIndexForward=False,
                Limit=limit,
            )
            return json_response(200, {"performances": response.get("Items", [])})

        if song_id and method == "POST":
            status, body = _save(user_id, song_id, parse_body(event))
            return json_response(status, body)

        if song_id:
            raise HttpError(405, "Method not allowed.")
        raise HttpError(405, "Method not allowed.")
    except Exception as error:
        return handle_error(error)
