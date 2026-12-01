/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

type AnyData = any;

export interface AuditFilters {
  action?: string;
  entity_id?: string;
  entity_type?: string;
  from_ts?: string;
  to_ts?: string;
}

export async function listAudit(filters?: AuditFilters) {
  return ensureOk(
    await api.GET("/api/v1/audit" as any, {
      params: { query: (filters ?? { limit: 100 }) as any },
    }),
    "Unable to load audit.",
  ) as AnyData[];
}

export async function verifyAudit() {
  return ensureOk(
    await api.GET("/api/v1/audit/verify" as any, {}),
    "Unable to verify audit.",
  ) as AnyData;
}

export async function exportAuditCsv(): Promise<string> {
  const { data, error, response } = await api.GET("/api/v1/audit/export.csv" as any, {
    parseAs: "blob",
  });
  if (!response.ok || error || !data) throw new Error("Unable to export audit CSV.");
  const url = URL.createObjectURL(data as Blob);
  return url;
}
