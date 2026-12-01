/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

type AnyData = any;

export async function listApprovals(params?: { status?: string; limit?: number }) {
  return ensureOk(
    await api.GET("/api/v1/approvals" as any, {
      params: { query: (params ?? { limit: 100 }) as any },
    }),
    "Unable to load approvals.",
  );
}

export async function listInbox() {
  return ensureOk(await api.GET("/api/v1/approvals/inbox" as any, {}), "Unable to load inbox.");
}

export async function getApproval(approval_id: string) {
  return ensureOk(
    await api.GET(`/api/v1/approvals/${approval_id}` as any, {}),
    "Unable to load approval.",
  );
}

export async function decideApproval(
  approval_id: string,
  decision: "approved" | "rejected",
  comment?: string,
) {
  await ensureOk(
    await api.POST(`/api/v1/approvals/${approval_id}/decide` as any, {
      body: { decision, comment },
    }),
    "Unable to record decision.",
  );
}

export async function delegateApproval(approval_id: string, delegateTo: string) {
  await ensureOk(
    await api.POST(`/api/v1/approvals/${approval_id}/delegate` as any, {
      body: { delegate_to: delegateTo },
    }),
    "Unable to delegate approval.",
  );
}

export async function escalateOverdueApprovals() {
  return ensureOk(
    await api.POST("/api/v1/approvals/escalate-overdue" as any, {}),
    "Unable to escalate overdue approvals.",
  ) as AnyData;
}
