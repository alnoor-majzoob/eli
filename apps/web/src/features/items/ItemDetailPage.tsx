import { useQuery } from "@tanstack/react-query";
import { Pencil, Trash2, TriangleAlert, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";

import { Can } from "@/components/permission";
import { QueryError } from "@/components/query-error";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CardSkeleton, ListSkeleton, SkeletonGroup } from "@/components/skeletons";
import { problemMessage } from "@/lib/api";
import {
  getItem,
  updateItem,
  deleteItem,
  submitItem,
  listLinks,
  deleteLink,
} from "@/lib/api/items";
import { listAudit } from "@/lib/api/audit";
import { enumLabel, formatDateTime } from "@/lib/labels";
import { useWorkItemLookup } from "@/lib/lookups";
import { PERMISSIONS, usePermissions } from "@/lib/permissions";

function ItemDetailSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-5 w-32" />
        </div>
        <Skeleton className="h-9 w-20" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <CardSkeleton rows={1} />
          <CardSkeleton rows={2} />
          <CardSkeleton rows={1} />
        </div>
        <div className="space-y-6">
          <CardSkeleton rows={1} />
          <CardSkeleton rows={2} />
        </div>
      </div>
    </SkeletonGroup>
  );
}

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = usePermissions();
  const { titleFor } = useWorkItemLookup();
  const canEdit = can(PERMISSIONS.WORK_EDIT);
  const canViewAudit = can(PERMISSIONS.AUDIT_VIEW);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  const itemQuery = useQuery({
    queryKey: ["items", "detail", id],
    queryFn: () => getItem(id!),
    enabled: Boolean(id),
  });
  const linksQuery = useQuery({
    queryKey: ["items", "detail", id, "links"],
    queryFn: () => listLinks(id!),
    enabled: Boolean(id),
  });
  const auditQuery = useQuery({
    queryKey: ["items", "detail", id, "audit"],
    queryFn: () => listAudit({ entity_id: id!, entity_type: "work_item" }),
    enabled: Boolean(id) && canViewAudit,
  });

  const item = itemQuery.data ?? null;
  const links = linksQuery.data ?? [];
  const audit = auditQuery.data ?? [];
  const itemTitle = item?.title;
  const displayTitle = titleDraft ?? itemTitle ?? "";

  const refresh = async () => {
    await Promise.all([
      itemQuery.refetch(),
      linksQuery.refetch(),
      canViewAudit ? auditQuery.refetch() : Promise.resolve(),
    ]);
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
    } catch (cause) {
      setError(problemMessage(cause, t("common.error")));
    } finally {
      setBusy(false);
    }
  };

  if (!id) {
    return (
      <div className="mx-auto max-w-md py-24 text-center">
        <h2 className="text-2xl font-semibold tracking-tight">{t("common.notFoundTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("common.notFoundBody")}</p>
        <Link to="/" className="mt-4 inline-block text-sm font-medium underline">
          {t("common.backHome")}
        </Link>
      </div>
    );
  }

  if (itemQuery.isPending) {
    return <ItemDetailSkeleton label={t("common.loading")} />;
  }

  if (itemQuery.isError) {
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <QueryError
          error={itemQuery.error}
          onRetry={() => void itemQuery.refetch()}
          className="text-sm text-destructive"
        />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="py-16 text-center text-sm text-muted-foreground">{t("common.error")}</div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{displayTitle}</h2>
          <div className="flex items-center gap-2">
            <Badge variant="muted">{enumLabel(t, "workType", item.type)}</Badge>
            <Badge variant={statusVariant(item.status)}>
              {enumLabel(t, "workStatus", item.status)}
            </Badge>
          </div>
        </div>
        <Button variant="outline" onClick={() => void navigate(-1)}>
          {t("common.back")}
        </Button>
      </div>

      {error ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <TriangleAlert className="size-4" />
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("common.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <>
                  <input
                    value={displayTitle}
                    onChange={(event) => setTitleDraft(event.target.value)}
                    className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                  />
                  <Button
                    size="sm"
                    className="mt-3"
                    disabled={busy || !displayTitle.trim()}
                    onClick={() =>
                      void run(async () => {
                        const next = displayTitle.trim();
                        if (!next) {
                          setError(t("common.titleRequired"));
                          return;
                        }
                        await updateItem(id, { title: next });
                        setTitleDraft(null);
                      })
                    }
                  >
                    <Pencil className="size-3.5" />
                    {t("common.edit")}
                  </Button>
                </>
              ) : (
                <p className="text-sm">{displayTitle}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("common.links")}</CardTitle>
            </CardHeader>
            <CardContent>
              {linksQuery.isLoading ? (
                <SkeletonGroup label={t("common.loading")}>
                  <ListSkeleton rows={2} />
                </SkeletonGroup>
              ) : linksQuery.isError ? (
                <QueryError
                  error={linksQuery.error}
                  onRetry={() => void linksQuery.refetch()}
                  className="text-sm text-destructive"
                />
              ) : links.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {links.map((link) => (
                    <li
                      key={link.id}
                      className="flex items-center justify-between rounded-md border p-2"
                    >
                      <span className="text-xs uppercase tracking-wide text-muted-foreground">
                        {enumLabel(t, "linkType", link.link_type)}
                      </span>
                      <Link
                        to={`/items/${link.dst_id}`}
                        className="text-sm text-primary hover:underline"
                      >
                        {titleFor(link.dst_id)}
                      </Link>
                      {canEdit ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("common.delete")}
                          disabled={busy}
                          onClick={() =>
                            void run(async () => {
                              await deleteLink(id, link.id);
                            })
                          }
                        >
                          <X className="size-3.5" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("common.status")}</CardTitle>
            </CardHeader>
            <CardContent>
              {canEdit ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {["active", "on_hold", "completed", "cancelled"].map((next) => (
                      <Button
                        key={next}
                        variant="outline"
                        size="sm"
                        disabled={busy || next === item.status}
                        onClick={() =>
                          void run(async () => {
                            await updateItem(id, { status: next });
                          })
                        }
                      >
                        {enumLabel(t, "workStatus", next)}
                      </Button>
                    ))}
                  </div>
                  <div className="mt-3">
                    <Button
                      size="sm"
                      disabled={busy || item.status !== "draft"}
                      onClick={() => void run(() => submitItem(id))}
                    >
                      {t("common.submit")}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t("forbidden.readOnly")}</p>
              )}
            </CardContent>
          </Card>

          {canViewAudit ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{t("common.recent")}</CardTitle>
              </CardHeader>
              <CardContent>
                {auditQuery.isLoading ? (
                  <SkeletonGroup label={t("common.loading")}>
                    <ListSkeleton rows={2} />
                  </SkeletonGroup>
                ) : auditQuery.isError ? (
                  <QueryError
                    error={auditQuery.error}
                    onRetry={() => void auditQuery.refetch()}
                    className="text-sm text-destructive"
                  />
                ) : (
                  <ul className="space-y-2 text-sm">
                    {audit.map((entry) => (
                      <li key={entry.seq} className="rounded-md border p-2 text-xs">
                        <span className="font-semibold">
                          {enumLabel(t, "auditAction", entry.action)}
                        </span>
                        <span className="ml-2 text-muted-foreground">
                          {formatDateTime(entry.ts)}
                        </span>
                        {entry.reason ? <span className="ml-2">{entry.reason}</span> : null}
                      </li>
                    ))}
                    {audit.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
                    ) : null}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Can permission={PERMISSIONS.WORK_EDIT}>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("common.actions")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Button
                variant="destructive"
                size="sm"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm(t("common.confirmDelete"))) return;
                  void (async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      await deleteItem(id);
                      void navigate("/");
                    } catch (cause) {
                      setError(problemMessage(cause, t("common.error")));
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                <Trash2 className="size-3.5" />
                {t("common.delete")}
              </Button>
            </CardContent>
          </Card>
        </Can>
      </div>
    </div>
  );
}

function statusVariant(status: string): BadgeProps["variant"] {
  if (status === "active" || status === "approved" || status === "completed") return "success";
  if (status === "rejected" || status === "cancelled") return "destructive";
  if (status === "draft") return "muted";
  return "warning";
}
