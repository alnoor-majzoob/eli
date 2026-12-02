import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuditPage } from "./AuditPage";

const listAudit = vi.hoisted(() => vi.fn());
const verifyAudit = vi.hoisted(() => vi.fn());
const listUsers = vi.hoisted(() => vi.fn());
const listItemsPage = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/audit", () => ({ listAudit, verifyAudit }));
vi.mock("@/lib/api/users", () => ({ listUsers }));
vi.mock("@/lib/api/items", () => ({ listItemsPage }));
vi.mock("@/lib/permissions", () => ({
  PERMISSIONS: { WORK_VIEW: "work.view", AUDIT_VIEW: "audit.view" },
  usePermissions: () => ({
    permissions: { roles: ["admin"], org_unit_id: null, is_admin: true, permissions: {} },
    isLoading: false,
    can: () => true,
    hasRole: () => true,
    isAdmin: true,
    scope: () => "global",
  }),
}));

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <AuditPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("audit page", () => {
  beforeEach(() => {
    listAudit.mockReset().mockResolvedValue([
      {
        seq: 1,
        ts: "2026-03-05T12:30:00Z",
        actor_id: "u1",
        actor_type: "user",
        action: "work_item.created",
        entity_type: "work_item",
        entity_id: "w1",
        hash: "abcdef0123456789abcdef",
      },
    ]);
    verifyAudit.mockReset().mockResolvedValue({ rows: 1, ok: true });
    listUsers.mockReset().mockResolvedValue([
      {
        id: "u1",
        subject: "alice",
        name: "Alice Khan",
        email: "alice@example.com",
        org_unit_id: null,
        roles: ["admin"],
      },
    ]);
    listItemsPage.mockReset().mockResolvedValue({
      items: [{ id: "w1", title: "Bridge inspection", type: "project", status: "active" }],
      total: 1,
    });
  });

  it("renders localized audit values and resolved names", async () => {
    renderPage();

    expect(await screen.findByText("Alice Khan")).toBeInTheDocument();
    expect(await screen.findByText("Work item created")).toBeInTheDocument();
    expect(screen.getByText("Work item")).toBeInTheDocument();
    expect(await screen.findByText("Bridge inspection")).toBeInTheDocument();
    expect(screen.queryByText("work_item.created")).not.toBeInTheDocument();
    expect(screen.queryByText("u1")).not.toBeInTheDocument();
    expect(screen.queryByText("w1")).not.toBeInTheDocument();
    expect(screen.queryByText("2026-03-05T12:30:00Z")).not.toBeInTheDocument();
  });
});
