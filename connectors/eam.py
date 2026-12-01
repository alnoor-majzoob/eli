"""Maximo/SAP-PM-shaped connector — simulator (plan §10, Phase 3, T3.3).

Live-mode adapter is a skeleton (plan §10, T3.4): sim mode pulls work orders
from ``eam-sim`` (``GET /events?after=`` cursor).
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Any

from connectors.sdk.protocol import ConnectorCapabilities, RawRecord
from connectors.sdk.records import (
    cursor_for_event,
    external_id_for_event,
    push_record,
    received_at_for_event,
)
from connectors.sdk.registry import BaseConnector, register
from connectors.sdk.sim import fetch_events, post_event, sim_base


@register
class EamConnector(BaseConnector):
    system = "eam"
    mapping_path = Path(__file__).parent / "mappings" / "eam.yaml"
    default_mode = "sim"

    def capabilities(self) -> ConnectorCapabilities:
        return ConnectorCapabilities(
            system="eam",
            record_types=("work_order",),
            modes=("sim",),
            default_mode="sim",
            push_supported=True,
        )

    def authenticate(self) -> None:
        if self._mode == "live":
            raise NotImplementedError("live EAM adapter is a skeleton (plan §10, T3.4)")

    def pull(self, since_cursor: str | None = None) -> Iterator[RawRecord]:
        if self._mode == "live":
            raise NotImplementedError("live EAM adapter is a skeleton (plan §10, T3.4)")
        for event in fetch_events(sim_base("eam"), since_cursor):
            record = event.get("record") or {}
            canonical_type = str(event.get("type") or record.get("type") or "work_order")
            yield RawRecord(
                external_id=external_id_for_event(self, event, canonical_type),
                canonical_type=canonical_type,
                payload=record,
                received_at=received_at_for_event(event, record),
                is_simulated=True,
                cursor=cursor_for_event(event),
            )

    def push(self, change: dict[str, Any]) -> None:
        if self._mode == "live":
            raise NotImplementedError("live EAM adapter is a skeleton (plan §10, T3.4)")
        post_event(sim_base("eam"), push_record(change, "work_order"))
