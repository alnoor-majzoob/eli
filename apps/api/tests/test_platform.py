"""Public platform configuration endpoint (badges, environment banner)."""

from __future__ import annotations

from httpx import AsyncClient


async def test_platform_config(client: AsyncClient) -> None:
    response = await client.get("/api/v1/platform/config")
    assert response.status_code == 200
    body = response.json()
    assert body["app_env"] == "local"
    assert body["auth_mode"] == "dev"
    assert body["database"] == "sqlite"
    assert body["object_store"] == "local"
    assert body["ai_enabled"] is False
    assert body["llm_mode"] == "replay"
    assert set(body["simulated_systems"]) == {"m365", "p6", "eam", "erp", "hr"}


async def test_org_units_lists_caller_visible_units(client: AsyncClient, auth, org_id) -> None:
    headers = await auth("project_manager")
    response = await client.get("/api/v1/org-units", headers=headers)
    assert response.status_code == 200
    body = response.json()
    assert isinstance(body, list)
    projects_id = await org_id("projects")
    assert str(projects_id) in {row["id"] for row in body}
