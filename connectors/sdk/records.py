"""Shared helpers for turning raw simulator/system events into ``RawRecord``s."""

from __future__ import annotations

from typing import Any

from connectors.sdk.mapping import _parse_datetime
from connectors.sdk.registry import BaseConnector


def external_id_for_event(
    connector: BaseConnector, event: dict[str, Any], canonical_type: str
) -> str:
    """Stable source-side record id.

    Prefer the mapping's ``id_field`` on the source record; fall back to a
    record-level ``id``/``record_id``; only fall back to the simulator event id
    as a last resort. The event id is tracked separately as ``RawRecord.cursor``.
    """
    record = event.get("record") or {}
    engine = connector.engine
    if engine.has_mapping(canonical_type):
        stable = engine.external_id_for(canonical_type, record)
        if stable is not None:
            return stable
    for key in ("id", "record_id"):
        value = record.get(key) or event.get(key)
        if value is not None and str(value).strip() != "":
            return str(value)
    if event.get("id") is not None:
        return str(event["id"])
    return canonical_type


def received_at_for_event(event: dict[str, Any], record: dict[str, Any]) -> Any:
    for key in ("timestamp", "received_at", "updated_at", "created_at"):
        value = event.get(key) or record.get(key)
        if value:
            parsed = _parse_datetime(value)
            if parsed is not None:
                return parsed
    return None


def cursor_for_event(event: dict[str, Any]) -> str | None:
    value = event.get("id")
    return str(value) if value is not None else None


_PUSH_SKIP = {
    "action",
    "payload",
    "record_type",
    "type",
    "id",
    "external_id",
    "approved_by",
    "reason",
}


def push_record(change: dict[str, Any], default_type: str) -> dict[str, Any]:
    """Build a valid source record from a write-back change.

    ``execute_writeback`` merges payload fields at the top level; a nested
    ``payload`` is also accepted. ``action`` is NOT used as the record type and
    write-back metadata is stripped so the injected event stays sync-safe.
    """
    record: dict[str, Any] = {}
    inner = change.get("payload")
    if isinstance(inner, dict):
        record.update(inner)
    for key, value in change.items():
        if key in _PUSH_SKIP:
            continue
        record[key] = value
    record["type"] = change.get("record_type") or change.get("type") or default_type
    if isinstance(inner, dict) and "type" in inner:
        record["type"] = inner["type"]
    return record
