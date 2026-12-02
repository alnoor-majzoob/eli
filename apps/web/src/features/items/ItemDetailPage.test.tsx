import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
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
const listAudit = vi.hoisted(() => vi.fn());
const listItemsPage = vi.hoisted(() => vi.fn());

vi.mock("@/lib/api/items", () => ({
  getItem,
  listLinks,
  updateItem,
  deleteItem,
  submitItem,
  deleteLink,
  listItemsPage,
}));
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
