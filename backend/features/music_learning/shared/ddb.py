import os
from decimal import Decimal
from typing import Any

import boto3
from boto3.dynamodb.types import TypeDeserializer, TypeSerializer

_resource: Any = boto3.resource("dynamodb")
_client: Any = boto3.client("dynamodb")
_serializer = TypeSerializer()
_deserializer = TypeDeserializer()


def table_name(env_name: str) -> str:
    value = os.environ.get(env_name)
    if not value:
        raise RuntimeError(f"Missing environment variable {env_name}")
    return value


class Tables:
    @staticmethod
    def folders() -> str:
        return table_name("FOLDERS_TABLE")

    @staticmethod
    def songs() -> str:
        return table_name("SONGS_TABLE")

    @staticmethod
    def performances() -> str:
        return table_name("PERFORMANCES_TABLE")

    @staticmethod
    def performance_notes() -> str:
        return table_name("PERFORMANCE_NOTES_TABLE")

    @staticmethod
    def stats() -> str:
        return table_name("STATS_TABLE")


def table(name: str):
    return _resource.Table(name)


def client():
    return _client


def normalize_numbers(value: Any) -> Any:
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, list):
        return [normalize_numbers(item) for item in value]
    if isinstance(value, dict):
        return {key: normalize_numbers(item) for key, item in value.items()}
    return value


def serialize_item(item: dict) -> dict:
    normalized = normalize_numbers(item)
    if not isinstance(normalized, dict):
        raise TypeError("serialize_item expects a dictionary")
    return {key: _serializer.serialize(value) for key, value in normalized.items()}


def serialize_value(value: Any):
    return _serializer.serialize(normalize_numbers(value))


def deserialize_item(item: dict) -> dict:
    return {key: _deserializer.deserialize(value) for key, value in item.items()}


def query_all(target, **kwargs):
    items = []
    start_key = None
    while True:
        if start_key:
            kwargs["ExclusiveStartKey"] = start_key
        response = target.query(**kwargs)
        items.extend(response.get("Items", []))
        start_key = response.get("LastEvaluatedKey")
        if not start_key:
            break
    return items


def batch_put(table_name_value: str, items: list[dict]) -> None:
    target = table(table_name_value)
    with target.batch_writer() as writer:
        for item in items:
            writer.put_item(Item=normalize_numbers(item))


def batch_delete(table_name_value: str, keys: list[dict]) -> None:
    target = table(table_name_value)
    with target.batch_writer() as writer:
        for key in keys:
            writer.delete_item(Key=key)
