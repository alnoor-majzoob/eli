"""Declarative YAML field-mapping engine (plan §10, Phase 3, T3.1)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, time
from pathlib import Path
from typing import Any

import yaml


class UnknownRecordTypeError(ValueError):
    """Raised when no mapping exists for a record type."""


@dataclass(frozen=True)
class FieldMap:
    canonical: str
    source: str
    transform: str | None = None


@dataclass(frozen=True)
class RecordMapping:
    record_type: str
    id_field: str
    fields: tuple[FieldMap, ...]


def _to_date(value: Any) -> Any:
    if value is None or isinstance(value, date):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text[:10])
    except ValueError:
        try:
            return datetime.fromisoformat(text).date()
        except ValueError:
            return None


def _to_datetime(value: Any) -> Any:
    if value is None or isinstance(value, datetime):
        return value
    if isinstance(value, date):
        return datetime.combine(value, time.min)
    return _parse_datetime(value)


def _parse_datetime(value: Any) -> datetime | None:
    text = str(value).strip()
    if not text:
        return None
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        return None


def _to_int(value: Any) -> int | None:
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value) if math.isfinite(value) else None
    text = str(value).strip()
    if not text:
        return None
    try:
        return int(text)
    except ValueError:
        try:
            number = float(text)
        except ValueError:
            return None
        return int(number) if math.isfinite(number) else None


def _to_float(value: Any) -> float | None:
    if isinstance(value, bool):
        return float(value)
    if isinstance(value, (int, float)):
        number = float(value)
        return number if math.isfinite(number) else None
    text = str(value).strip()
    if not text:
        return None
    try:
        number = float(text)
    except ValueError:
        return None
    return number if math.isfinite(number) else None


def _set_dotted(target: dict[str, Any], key: str, value: Any) -> None:
    """Set ``key`` on ``target``; dotted keys (``a.b``) become nested dicts."""
    parts = key.split(".")
    node = target
    for part in parts[:-1]:
        child = node.get(part)
        if not isinstance(child, dict):
            child = {}
            node[part] = child
        node = child
    node[parts[-1]] = value


def _apply(value: Any, transform: str | None) -> Any:
    if value is None:
        return None
    if transform == "iso_date":
        return _to_date(value)
    if transform == "iso_datetime":
        return _to_datetime(value)
    if transform in {"lower", "upper"}:
        return str(value).lower() if transform == "lower" else str(value).upper()
    if transform == "strip":
        return str(value).strip()
    if transform == "int":
        return _to_int(value)
    if transform == "float":
        return _to_float(value)
    return value


class MappingEngine:
    """Maps raw system-of-record fields onto canonical fields via YAML."""

    def __init__(self, mappings: dict[str, RecordMapping]):
        self._mappings = mappings

    @classmethod
    def load(cls, path: Path) -> MappingEngine:
        raw = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
        mappings: dict[str, RecordMapping] = {}
        for item in raw.get("mappings", []):
            fields = tuple(
                FieldMap(
                    canonical=field["canonical"],
                    source=field["source"],
                    transform=field.get("transform"),
                )
                for field in item.get("fields", [])
            )
            mappings[item["record_type"]] = RecordMapping(
                record_type=item["record_type"],
                id_field=item["id_field"],
                fields=fields,
            )
        return cls(mappings)

    def mapping_for(self, record_type: str) -> RecordMapping:
        mapping = self._mappings.get(record_type)
        if mapping is None:
            raise UnknownRecordTypeError(f"No mapping for record type: {record_type}")
        return mapping

    def has_mapping(self, record_type: str) -> bool:
        return record_type in self._mappings

    def apply(self, record_type: str, payload: dict[str, Any]) -> dict[str, Any]:
        mapping = self.mapping_for(record_type)
        out: dict[str, Any] = {}
        for field in mapping.fields:
            _set_dotted(out, field.canonical, _apply(payload.get(field.source), field.transform))
        return out

    def external_id_for(self, record_type: str, payload: dict[str, Any]) -> str | None:
        """Stable source-side record id using the mapping's ``id_field`` (if known)."""
        mapping = self._mappings.get(record_type)
        if mapping is None:
            return None
        value = payload.get(mapping.id_field)
        if value is None:
            return None
        text = str(value).strip()
        return text or None
