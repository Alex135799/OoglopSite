from boto3.dynamodb.conditions import Key

from shared.ddb import Tables, query_all, table
from shared.http import (
    HttpError,
    get_email,
    get_user_id,
    handle_error,
    json_response,
    local_date_for,
    now_iso,
)
from shared.keys import (
    PROFILE_KEY,
    STAT_GLOBAL_KEY,
    stat_song_key,
)


def _add_days(local_date: str, delta: int) -> str:
    from datetime import date, timedelta

    year, month, day = (int(part) for part in local_date.split("-"))
    return (date(year, month, day) + timedelta(days=delta)).isoformat()


def _streaks(dates, today):
    active = sorted(set(dates))
    longest = 0
    run = 0
    previous = None
    for current in active:
        if previous and _add_days(previous, 1) == current:
            run += 1
        else:
            run = 1
        longest = max(longest, run)
        previous = current

    active_set = set(active)
    practiced_today = today in active_set
    cursor = today if practiced_today else _add_days(today, -1)
    current_streak = 0
    while cursor in active_set:
        current_streak += 1
        cursor = _add_days(cursor, -1)
    return {
        "current": current_streak,
        "longest": longest,
        "practicedToday": practiced_today,
    }


def _empty_global(user_id):
    return {
        "userId": user_id,
        "SK": STAT_GLOBAL_KEY,
        "entityType": "STAT_GLOBAL",
        "totalPerformances": 0,
        "totalPracticeMs": 0,
        "totalGraded": 0,
        "totalHit": 0,
        "totalMissed": 0,
        "totalAccuracySum": 0,
        "lastPracticedAt": None,
    }


def handler(event, context=None):
    try:
        user_id = get_user_id(event)
        method = event["requestContext"]["http"]["method"]
        song_id = (event.get("pathParameters") or {}).get("songId")

        if method == "GET" and song_id:
            stats_response = table(Tables.stats()).get_item(
                Key={"userId": user_id, "SK": stat_song_key(song_id)}
            )
            stats = stats_response.get("Item") or {
                "userId": user_id,
                "SK": stat_song_key(song_id),
                "entityType": "STAT_SONG",
                "songId": song_id,
                "attempts": 0,
                "totalPracticeMs": 0,
                "totalGraded": 0,
                "totalHit": 0,
                "totalMissed": 0,
                "totalAccuracySum": 0,
                "lastAccuracy": 0,
                "lastPracticedAt": "",
            }
            history_response = table(Tables.performances()).query(
                IndexName="SongHistoryIndex",
                KeyConditionExpression=Key("songHistoryKey").eq(
                    f"{user_id}#{song_id}"
                ),
                ScanIndexForward=False,
                Limit=20,
            )
            return json_response(
                200,
                {"stats": stats, "history": history_response.get("Items", [])},
            )

        if method == "GET" and not song_id:
            global_item = table(Tables.stats()).get_item(
                Key={"userId": user_id, "SK": STAT_GLOBAL_KEY}
            ).get("Item") or _empty_global(user_id)
            days = query_all(
                table(Tables.stats()),
                KeyConditionExpression=Key("userId").eq(user_id)
                & Key("SK").begins_with("STAT#DAY#"),
            )
            song_stats = query_all(
                table(Tables.stats()),
                KeyConditionExpression=Key("userId").eq(user_id)
                & Key("SK").begins_with("STAT#SONG#"),
            )
            profile = table(Tables.stats()).get_item(
                Key={"userId": user_id, "SK": PROFILE_KEY}
            ).get("Item") or {}
            timezone_name = profile.get("timezone") or "UTC"
            today = local_date_for(now_iso(), timezone_name)
            songs_response = query_all(
                table(Tables.songs()),
                KeyConditionExpression=Key("userId").eq(user_id)
                & Key("SK").begins_with("SONG#"),
            )
            titles = {song["songId"]: song.get("title", song["songId"]) for song in songs_response}
            songs = []
            for item in song_stats:
                song_id_value = item.get("songId") or item.get("SK", "").rsplit("#", 1)[-1]
                songs.append({**item, "songId": song_id_value, "title": titles.get(song_id_value, song_id_value)})
            return json_response(
                200,
                {
                    "global": global_item,
                    "days": days,
                    "streak": _streaks(
                        [day["localDate"] for day in days if day.get("performanceCount", 0) > 0],
                        today,
                    ),
                    "songs": songs,
                },
            )

        raise HttpError(405, "Method not allowed.")
    except Exception as error:
        return handle_error(error)


def me_handler(event, context=None):
    try:
        return json_response(200, {"userId": get_user_id(event), "email": get_email(event)})
    except Exception as error:
        return handle_error(error)
