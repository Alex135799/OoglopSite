import time
import uuid

from boto3.dynamodb.conditions import Key
from botocore.exceptions import ClientError

from shared.ddb import Tables, query_all, table
from shared.folder_rules import assert_folder_change, name_key
from shared.http import (
    HttpError,
    get_user_id,
    handle_error,
    json_response,
    no_content,
    now_iso,
    parse_body,
    require_string,
    require_path_param,
)


def _list_folders(user_id):
    return query_all(
        table(Tables.folders()),
        KeyConditionExpression=Key("userId").eq(user_id),
    )


def _get_folder(user_id, folder_id):
    response = table(Tables.folders()).get_item(
        Key={"userId": user_id, "folderId": folder_id}
    )
    return response.get("Item")


def _songs_in_folder(user_id, folder_id):
    songs = query_all(
        table(Tables.songs()),
        KeyConditionExpression=Key("userId").eq(user_id)
        & Key("SK").begins_with("SONG#"),
    )
    return [
        song
        for song in songs
        if song.get("folderId") == folder_id and not song.get("deletedAt")
    ]


def handler(event, context=None):
    try:
        user_id = get_user_id(event)
        method = event["requestContext"]["http"]["method"]
        folder_id = (event.get("pathParameters") or {}).get("folderId")
        folders = _list_folders(user_id)

        if not folder_id and method == "GET":
            return json_response(200, {"folders": folders})

        if not folder_id and method == "POST":
            body = parse_body(event)
            name = require_string(body.get("name"), "name")
            parent_folder_id = body.get("parentFolderId")
            if parent_folder_id is not None and not isinstance(parent_folder_id, str):
                raise HttpError(400, "parentFolderId must be a string or null.")
            assert_folder_change(folders, parent_folder_id, name)
            timestamp = now_iso()
            item = {
                "userId": user_id,
                "folderId": str(uuid.uuid4()),
                "entityType": "FOLDER",
                "name": name.strip(),
                "nameKey": name_key(name),
                "parentFolderId": parent_folder_id,
                "sortOrder": int(body.get("sortOrder") or time.time() * 1000),
                "createdAt": timestamp,
                "updatedAt": timestamp,
            }
            try:
                table(Tables.folders()).put_item(
                    Item=item,
                    ConditionExpression="attribute_not_exists(userId)",
                )
            except ClientError as error:
                if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                    raise HttpError(409, "The folder already exists.")
                raise
            return json_response(201, {"folder": item})

        if folder_id and method == "PATCH":
            existing = _get_folder(user_id, folder_id)
            if not existing:
                raise HttpError(404, "Folder not found.")
            body = parse_body(event)
            next_name = require_string(body.get("name"), "name") if body.get("name") is not None else existing["name"]
            next_parent = (
                body["parentFolderId"]
                if "parentFolderId" in body
                else existing.get("parentFolderId")
            )
            if next_parent is not None and not isinstance(next_parent, str):
                raise HttpError(400, "parentFolderId must be a string or null.")
            assert_folder_change(folders, next_parent, next_name, folder_id)
            item = {
                **existing,
                "name": next_name.strip(),
                "nameKey": name_key(next_name),
                "parentFolderId": next_parent,
                "sortOrder": int(body.get("sortOrder") or existing.get("sortOrder") or 0),
                "updatedAt": now_iso(),
            }
            table(Tables.folders()).put_item(
                Item=item,
                ConditionExpression="attribute_exists(userId)",
            )
            return json_response(200, {"folder": item})

        if folder_id and method == "DELETE":
            existing = _get_folder(user_id, folder_id)
            if not existing:
                raise HttpError(404, "Folder not found.")
            children = [folder for folder in folders if folder.get("parentFolderId") == folder_id]
            songs = _songs_in_folder(user_id, folder_id)
            if children or songs:
                raise HttpError(
                    409,
                    f"Folder is not empty: {len(children)} child folders and {len(songs)} songs. Move them first.",
                )
            table(Tables.folders()).delete_item(
                Key={"userId": user_id, "folderId": folder_id}
            )
            return no_content()

        if folder_id:
            require_path_param(event, "folderId")
        raise HttpError(405, "Method not allowed.")
    except Exception as error:
        return handle_error(error)
