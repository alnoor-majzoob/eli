/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

type AnyData = any;

export async function getDashboard() {
  return ensureOk(
    await api.GET("/api/v1/dashboard" as any, {}),
    "Unable to load dashboard.",
  ) as AnyData;
}
