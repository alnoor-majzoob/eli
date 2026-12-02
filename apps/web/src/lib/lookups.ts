import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { listItemsPage } from "@/lib/api/items";
import { listUsers, type UserRead } from "@/lib/api/users";
import { shortId } from "@/lib/labels";
import { PERMISSIONS, usePermissions } from "@/lib/permissions";

export interface WorkItemSummary {
  id: string;
  title: string;
  type: string;
  status: string;
}

interface UseLookupOptions {
  enabled?: boolean;
}

/**
 * Bulk work-item lookup for resolving UUIDs displayed in tables.
 * Requires `work.view`; callers fall back to shortened IDs when unavailable.
 */
export function useWorkItemLookup(options?: UseLookupOptions) {
  const { can } = usePermissions();
  const enabled = (options?.enabled ?? true) && can(PERMISSIONS.WORK_VIEW);
  const { data = [], isLoading } = useQuery({
    queryKey: ["items", "lookup"],
    queryFn: async (): Promise<WorkItemSummary[]> => {
      const page = await listItemsPage({ limit: 1000 });
      return (page?.items ?? []) as WorkItemSummary[];
    },
    enabled,
    staleTime: 60_000,
  });
  const byId = useMemo(() => new Map(data.map((item) => [item.id, item])), [data]);
  return {
    items: data,
    byId,
    isLoading,
    titleFor: (id: string | null | undefined): string => {
      if (!id) return "—";
      return byId.get(id)?.title ?? shortId(id);
    },
  };
}

/**
 * Bulk user lookup for resolving actor/resource UUIDs.
 * Uses the existing users query key; requires `work.view`.
 */
export function useUserLookup(options?: UseLookupOptions) {
  const { can } = usePermissions();
  const enabled = (options?.enabled ?? true) && can(PERMISSIONS.WORK_VIEW);
  const { data = [], isLoading } = useQuery({
    queryKey: ["users"],
    queryFn: listUsers,
    enabled,
    staleTime: 60_000,
  });
  const byId = useMemo(() => new Map(data.map((user) => [user.id, user])), [data]);
  const bySubject = useMemo(() => new Map(data.map((user) => [user.subject, user])), [data]);
  const nameFor = (idOrSubject: string | null | undefined): string => {
    if (!idOrSubject) return "—";
    return byId.get(idOrSubject)?.name ?? bySubject.get(idOrSubject)?.name ?? shortId(idOrSubject);
  };
  return { users: data as UserRead[], byId, bySubject, isLoading, nameFor };
}
