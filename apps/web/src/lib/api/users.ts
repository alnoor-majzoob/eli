/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

export interface OrgUnitRead {
  id: string;
  code: string;
  name: string;
  parent_id: string | null;
  description: string | null;
}

export interface UserRead {
  id: string;
  subject: string;
  name: string;
  email: string;
  org_unit_id: string | null;
  roles: string[];
}

export async function listOrgUnits(): Promise<OrgUnitRead[]> {
  return ensureOk(
    await api.GET("/api/v1/org-units" as any, {}),
    "Unable to load organization units.",
  ) as OrgUnitRead[];
}

export async function listUsers(): Promise<UserRead[]> {
  return ensureOk(await api.GET("/api/v1/users" as any, {}), "Unable to load users.") as UserRead[];
}
