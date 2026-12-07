import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as permissions from "@/lib/permissions";

import { ItemDetailPage } from "./ItemDetailPage";

const getItem = vi.hoisted(() => vi.fn());
const listLinks = vi.hoisted(() => vi.fn());
const updateItem = vi.hoisted(() => vi.fn());
const deleteItem = vi.hoisted(() => vi.fn());
const submitItem = vi.hoisted(() => vi.fn());
const deleteLink = vi.hoisted(() => vi.fn());
const createLink = vi.hoisted(() => vi.fn());
const listAudit = vi.hoisted(() => vi.fn());
const listItemsPage = vi.hoisted(() => vi.fn());
const listUsers = vi.hoisted(() => vi.fn());
const listOrgUnits = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/items", () => ({
  getItem,
  listLinks,
  updateItem,
  deleteItem,
  submitItem,
  deleteLink,
  createLink,
  listItemsPage,
}));
vi.mock("@/lib/api/users", () => ({ listUsers, listOrgUnits }));
vi.mock("@/lib/api/audit", () => ({
  listAudit,
}));
vi.mock("@/lib/permissions", async (importOriginal) => {
  const actual = await importOriginal<typeof permissions>();
  return {
    ...actual,
    usePermissions: () => ({
      permissions: { roles: ["admin"], org_unit_id: null, is_admin: true, permissions: {} },
      isLoading: false,
      can: () => true,
      hasRole: () => true,
      isAdmin: true,
      scope: () => "global",
    }),
  };
});

const item = {
  id: "item-1",
  type: "project",
  status: "active",
  title: "Bridge inspection",
};

function renderPage(initialEntries = ["/items/item-1"]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <QueryClientProvider client={queryClient}>
        <Routes>
          <Route path="/items/:id" element={<ItemDetailPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("item detail page", () => {
  beforeEach(() => {
    getItem.mockReset().mockResolvedValue(item);
    listLinks.mockReset().mockResolvedValue([]);
    listAudit.mockReset().mockResolvedValue([]);
    listItemsPage.mockReset().mockResolvedValue({ items: [], total: 0 });
    updateItem.mockReset().mockResolvedValue(item);
    deleteItem.mockReset().mockResolvedValue(undefined);
    submitItem.mockReset().mockResolvedValue(item);
    deleteLink.mockReset().mockResolvedValue(undefined);
    createLink.mockReset().mockResolvedValue({ id: "link-1" });
    listUsers.mockReset().mockResolvedValue([]);
    listOrgUnits.mockReset().mockResolvedValue([]);
  });

  it("shows a skeleton while the item is loading", () => {
    getItem.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Bridge inspection" })).not.toBeInTheDocument();
  });

  it("renders the item once loaded", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Bridge inspection" })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(getItem).toHaveBeenCalledWith("item-1");
  });

  it("shows the error instead of loading when the item request fails", async () => {
    getItem.mockRejectedValueOnce(new Error("Unable to load item."));
    renderPage();

    expect(await screen.findByText("Unable to load item.")).toBeInTheDocument();
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("renders the item even when links and audit requests never settle", async () => {
    listLinks.mockReturnValue(new Promise(() => {}));
    listAudit.mockReturnValue(new Promise(() => {}));
    renderPage();

    expect(await screen.findByRole("heading", { name: "Bridge inspection" })).toBeInTheDocument();
  });

  it("edits all task fields with concurrency version and explicit clearing", async () => {
    const user = userEvent.setup();
    getItem.mockResolvedValue({
      ...item,
      type: "task",
      title: "Original task",
      description: "Original description",
      parent_id: null,
      owner_id: null,
      org_unit_id: null,
      planned_start: null,
      planned_end: null,
      baseline_end: null,
      forecast_end: null,
      priority_score: 1,
      priority_tier: 2,
      hse_critical: false,
      delivery_confidence: 0.5,
      completed_percent: 25,
      origin: "native",
      attributes: { effort_hours: 4, keep: "preserved" },
      version: 7,
    });
    listItemsPage.mockResolvedValue({
      items: [
        { id: "item-1", title: "Original task", type: "task", status: "draft" },
        { id: "project-1", title: "Project", type: "project", status: "active" },
      ],
      total: 2,
    });
    listUsers.mockResolvedValue([
      { id: "user-1", name: "Aisha", email: "", subject: "aisha", roles: [] },
    ]);
    listOrgUnits.mockResolvedValue([
      { id: "org-1", code: "ORG", name: "Organization", parent_id: null, description: null },
    ]);
    renderPage();

    const title = await screen.findByLabelText("Title");
    await user.clear(title);
    await user.type(title, "Full task");
    await user.clear(screen.getByLabelText("Description"));
    await user.type(screen.getByLabelText("Description"), "New description");
    await user.selectOptions(screen.getByLabelText("Parent item"), "project-1");
    await user.selectOptions(screen.getByLabelText("Owner"), "user-1");
    await user.selectOptions(screen.getByLabelText("Organization unit ID"), "org-1");
    await user.type(screen.getByLabelText("Planned start"), "2026-01-01");
    await user.type(screen.getByLabelText("Planned end"), "2026-01-10");
    await user.type(screen.getByLabelText("Baseline end"), "2026-01-11");
    await user.type(screen.getByLabelText("Forecast end"), "2026-01-12");
    await user.clear(screen.getByLabelText("Priority score"));
    await user.type(screen.getByLabelText("Priority score"), "12.5");
    await user.clear(screen.getByLabelText("Priority tier"));
    await user.type(screen.getByLabelText("Priority tier"), "1");
    await user.clear(screen.getByLabelText("Delivery confidence (0–1)"));
    await user.type(screen.getByLabelText("Delivery confidence (0–1)"), "0.9");
    await user.clear(screen.getByLabelText("Completed percent"));
    await user.type(screen.getByLabelText("Completed percent"), "50");
    await user.selectOptions(screen.getByLabelText("Origin"), "external");
    await user.click(screen.getByLabelText("HSE critical"));

    const attributes = screen.getByLabelText("Attributes (JSON)");
    await user.clear(attributes);
    await user.paste('{"effort_hours":8,"rag":"green","extra":"x"}');
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(updateItem).toHaveBeenCalledWith(
      "item-1",
      expect.objectContaining({
        title: "Full task",
        description: "New description",
        parent_id: "project-1",
        owner_id: "user-1",
        org_unit_id: "org-1",
        planned_start: "2026-01-01",
        planned_end: "2026-01-10",
        baseline_end: "2026-01-11",
        forecast_end: "2026-01-12",
        priority_score: 12.5,
        priority_tier: 1,
        hse_critical: true,
        delivery_confidence: 0.9,
        completed_percent: 50,
        origin: "external",
        attributes: { effort_hours: 8, rag: "green", extra: "x" },
        version: 7,
      }),
    );
  });

  it("sends explicit nulls for cleared task fields", async () => {
    const user = userEvent.setup();
    getItem.mockResolvedValue({
      ...item,
      type: "task",
      description: "x",
      parent_id: "project-1",
      owner_id: "user-1",
      org_unit_id: "org-1",
      planned_start: "2026-01-01",
      planned_end: "2026-01-02",
      baseline_end: "2026-01-03",
      forecast_end: "2026-01-04",
      priority_score: 1,
      priority_tier: 1,
      delivery_confidence: 1,
      completed_percent: 1,
      attributes: {},
      version: 3,
    });
    renderPage();

    const title = await screen.findByLabelText("Title");
    expect(title).toBeInTheDocument();
    for (const label of [
      "Description",
      "Planned start",
      "Planned end",
      "Baseline end",
      "Forecast end",
      "Priority score",
      "Priority tier",
      "Delivery confidence (0–1)",
      "Completed percent",
    ]) {
      await user.clear(screen.getByLabelText(label));
    }
    await user.selectOptions(screen.getByLabelText("Organization unit ID"), "");
    await user.selectOptions(screen.getByLabelText("Parent item"), "");
    await user.selectOptions(screen.getByLabelText("Owner"), "");
    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(updateItem).toHaveBeenCalledWith(
      "item-1",
      expect.objectContaining({
        description: null,
        parent_id: null,
        owner_id: null,
        org_unit_id: null,
        planned_start: null,
        planned_end: null,
        baseline_end: null,
        forecast_end: null,
        priority_score: null,
        priority_tier: null,
        delivery_confidence: null,
        completed_percent: null,
        version: 3,
      }),
    );
  });

  it("renders incoming/outgoing links correctly and creates a link", async () => {
    const user = userEvent.setup();
    getItem.mockResolvedValue({ ...item, type: "task", version: 1 });
    listItemsPage.mockResolvedValue({
      items: [
        { id: "item-1", title: "Original task", type: "task", status: "active" },
        { id: "other-1", title: "Other item", type: "project", status: "active" },
      ],
      total: 2,
    });
    listLinks.mockResolvedValue([
      {
        id: "link-out",
        src_id: "item-1",
        dst_id: "other-1",
        link_type: "related_to",
        weight: 1,
        origin: "human",
        status: "active",
        confidence: 0.5,
        evidence: null,
      },
      {
        id: "link-in",
        src_id: "other-1",
        dst_id: "item-1",
        link_type: "related_to",
        weight: 1,
        origin: "human",
        status: "active",
        confidence: 0.5,
        evidence: null,
      },
    ]);
    renderPage();

    expect(await screen.findByRole("heading", { name: "Bridge inspection" })).toBeInTheDocument();
    expect((await screen.findAllByRole("link", { name: "Other item" })).length).toBeGreaterThan(1);
    expect(screen.getByText(/→/)).toBeInTheDocument();
    expect(screen.getByText(/←/)).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Link type"), "related_to");
    await user.selectOptions(screen.getByLabelText("Linked item"), "other-1");
    await user.clear(screen.getByLabelText("Weight"));
    await user.type(screen.getByLabelText("Weight"), "2");
    await user.clear(screen.getByLabelText("Confidence (0–1)"));
    await user.type(screen.getByLabelText("Confidence (0–1)"), "0.75");
    await user.click(screen.getByRole("button", { name: "Add link" }));

    expect(createLink).toHaveBeenCalledWith(
      "item-1",
      expect.objectContaining({
        dst_id: "other-1",
        link_type: "related_to",
        weight: 2,
        confidence: 0.75,
        origin: "human",
        status: "active",
      }),
    );
  });

  it("shows a not found state when the route has no item id", () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <MemoryRouter>
        <QueryClientProvider client={queryClient}>
          <ItemDetailPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText("Page not found")).toBeInTheDocument();
  });
});
