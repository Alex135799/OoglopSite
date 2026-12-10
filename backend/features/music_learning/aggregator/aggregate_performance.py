import time

from botocore.exceptions import ClientError

from shared.ddb import Tables, client, deserialize_item, serialize_item, serialize_value
from shared.keys import STAT_GLOBAL_KEY, processed_key, stat_day_key, stat_song_key


def _update(table_name, key, expression, names, values):
    return {
        "Update": {
            "TableName": table_name,
            "Key": serialize_item(key),
            "UpdateExpression": expression,
            "ExpressionAttributeNames": names,
            "ExpressionAttributeValues": {
                name: serialize_value(value) for name, value in values.items()
            },
        }
    }


def handler(event, context=None):
    for record in event.get("Records", []):
        if record.get("eventName") != "INSERT":
            continue
        image = record.get("dynamodb", {}).get("NewImage")
        if not image:
            continue
        summary = deserialize_item(image)
        if summary.get("entityType") != "PERFORMANCE" or not summary.get("userId"):
            continue

        user_id = summary["userId"]
        performance = summary.get("kind") == "PERFORMANCE"
        one = 1 if performance else 0
        practice_ms = summary.get("activePracticeMs", 0) or 0
        graded = (summary.get("notesGraded", 0) or 0) if performance else 0
        hit = (summary.get("notesHit", 0) or 0) if performance else 0
        missed = (summary.get("notesMissed", 0) or 0) if performance else 0
        accuracy = (summary.get("accuracy", 0) or 0) if performance else 0
        created_at = summary.get("createdAt", "")
        local_date = summary.get("localDate") or created_at[:10]

        global_values = {
            ":one": one,
            ":practice": practice_ms,
            ":graded": graded,
            ":hit": hit,
            ":missed": missed,
            ":acc": accuracy,
            ":createdAt": created_at,
            ":global": "STAT_GLOBAL",
        }
        global_update = (
            "ADD totalPerformances :one, totalPracticeMs :practice, totalGraded :graded, "
            "totalHit :hit, totalMissed :missed, totalAccuracySum :acc "
            "SET #entity = :global, #last = :createdAt"
        )

        song_values = {
            ":practice": practice_ms,
            ":createdAt": created_at,
            ":song": "STAT_SONG",
            ":songId": summary["songId"],
        }
        song_names = {
            "#entity": "entityType",
            "#last": "lastPracticedAt",
            "#songId": "songId",
        }
        song_update = (
            "ADD totalPracticeMs :practice "
            "SET #entity = :song, #last = :createdAt, #songId = :songId"
        )
        if performance:
            song_values.update(
                {
                    ":one": 1,
                    ":graded": graded,
                    ":hit": hit,
                    ":missed": missed,
                    ":acc": accuracy,
                }
            )
            song_names["#lastAcc"] = "lastAccuracy"
            song_update = (
                "ADD attempts :one, totalPracticeMs :practice, totalGraded :graded, "
                "totalHit :hit, totalMissed :missed, totalAccuracySum :acc "
                "SET #entity = :song, #last = :createdAt, #songId = :songId, #lastAcc = :acc"
            )

        items = [
            {
                "Put": {
                    "TableName": Tables.stats(),
                    "Item": serialize_item(
                        {
                            "userId": user_id,
                            "SK": processed_key(summary["performanceId"]),
                            "entityType": "PROCESSED",
                            "performanceId": summary["performanceId"],
                            "expiresAt": int(time.time()) + 90 * 24 * 60 * 60,
                        }
                    ),
                    "ConditionExpression": "attribute_not_exists(userId)",
                }
            },
            _update(
                Tables.stats(),
                {"userId": user_id, "SK": STAT_GLOBAL_KEY},
                global_update,
                {"#entity": "entityType", "#last": "lastPracticedAt"},
                global_values,
            ),
            _update(
                Tables.stats(),
                {"userId": user_id, "SK": stat_song_key(summary["songId"])},
                song_update,
                song_names,
                song_values,
            ),
            _update(
                Tables.stats(),
                {"userId": user_id, "SK": stat_day_key(local_date)},
                "ADD practiceMs :practice, performanceCount :one "
                "SET #entity = :day, #localDate = :localDate",
                {"#entity": "entityType", "#localDate": "localDate"},
                {
                    ":practice": practice_ms,
                    ":one": 1,
                    ":day": "STAT_DAY",
                    ":localDate": local_date,
                },
            ),
        ]

        try:
            client().transact_write_items(TransactItems=items)
        except ClientError as error:
            if error.response["Error"]["Code"] == "TransactionCanceledException":
                continue
            raise
