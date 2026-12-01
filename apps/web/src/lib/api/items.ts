/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

type AnyData = any;
type Body = any;

export async function getDashboard(): Promise<AnyData> {
  return ensureOk(await api.GET("/api/v1/dashboard" as any, {}), "Unable to load dashboard.");
}

export async function listItemsPage(params?: {
  type?: string;
  status?: string;
  parent_id?: string;
  limit?: number;
  offset?: number;
}): Promise<AnyData> {
  return ensureOk(
    await api.GET("/api/v1/items" as any, {
      params: {
        query: {
          type: (params?.type ?? undefined) as any,
          status: (params?.status ?? undefined) as any,
          parent_id: params?.parent_id ?? undefined,
          limit: params?.limit ?? 50,
          offset: params?.offset ?? 0,
        },
      },
    }),
    "Unable to load items.",
  );
}

export async function listWorkflows(): Promise<AnyData[]> {
  return ensureOk(await api.GET("/api/v1/workflows" as any, {}), "Unable to load workflows.");
}

export async function getItem(item_id: string): Promise<AnyData> {
  return ensureOk(await api.GET(`/api/v1/items/${item_id}` as any, {}), "Unable to load item.");
}

export async function createItem(body: Body): Promise<AnyData> {
  return ensureOk(await api.POST("/api/v1/items" as any, { body }), "Unable to create item.");
}

export async function updateItem(item_id: string, body: Body): Promise<AnyData> {
  return ensureOk(
    await api.PATCH(`/api/v1/items/${item_id}` as any, { body }),
    "Unable to update item.",
  );
}

export async function updateItemStatus(
  item_id: string,
  status: string,
  version?: number,
): Promise<AnyData> {
  return updateItem(item_id, { status, version });
}

export async function deleteItem(item_id: string): Promise<void> {
  await ensureOk(await api.DELETE(`/api/v1/items/${item_id}` as any, {}), "Unable to delete item.");
}

export async function submitItem(item_id: string, workflowKey?: string): Promise<AnyData> {
  const params = workflowKey ? { params: { query: { workflow_key: workflowKey } } } : {};
  return ensureOk(
    await api.POST(`/api/v1/items/${item_id}/submit` as any, params as any),
    "Unable to submit item.",
  );
}

export async function listLinks(item_id: string): Promise<AnyData[]> {
  return ensureOk(
    await api.GET(`/api/v1/items/${item_id}/links` as any, {}),
    "Unable to load links.",
  );
}

export async function createLink(item_id: string, body: Body): Promise<AnyData> {
  return ensureOk(
    await api.POST(`/api/v1/items/${item_id}/links` as any, { body }),
    "Unable to create link.",
  );
}

export async function deleteLink(item_id: string, link_id: string): Promise<void> {
  await ensureOk(
    await api.DELETE(`/api/v1/items/${item_id}/links/${link_id}` as any, {}),
    "Unable to delete link.",
  );
}

export async function getBenefitMeasurements(item_id: string): Promise<AnyData[]> {
  return ensureOk(
    await api.GET(`/api/v1/items/${item_id}/benefit-measurements` as any, {}),
    "Unable to load benefit measurements.",
  );
}

export async function getBenefitRealisation(item_id: string): Promise<AnyData> {
  return ensureOk(
    await api.GET(`/api/v1/items/${item_id}/benefit-realisation` as any, {}),
    "Unable to load benefit realisation.",
  );
}
