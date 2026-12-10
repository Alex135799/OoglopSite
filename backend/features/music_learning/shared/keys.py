def song_key(song_id: str) -> str:
    return f"SONG#{song_id}"


def score_key(song_id: str, index: int) -> str:
    return f"SCORE#{song_id}#{index:04d}"


def performance_key(created_at: str, performance_id: str) -> str:
    return f"PERF#{created_at}#{performance_id}"


def performance_notes_pk(user_id: str, performance_id: str) -> str:
    return f"{user_id}#{performance_id}"


def note_chunk_key(index: int) -> str:
    return f"CHUNK#{index:04d}"


def song_history_key(user_id: str, song_id: str) -> str:
    return f"{user_id}#{song_id}"


STAT_GLOBAL_KEY = "STAT#GLOBAL"


def stat_song_key(song_id: str) -> str:
    return f"STAT#SONG#{song_id}"


def stat_day_key(local_date: str) -> str:
    return f"STAT#DAY#{local_date}"


def processed_key(performance_id: str) -> str:
    return f"PROCESSED#{performance_id}"


PROFILE_KEY = "PROFILE"
