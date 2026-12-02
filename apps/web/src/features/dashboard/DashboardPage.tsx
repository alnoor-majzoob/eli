/* eslint-disable @typescript-eslint/no-explicit-any */
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ListSkeleton,
  SkeletonGroup,
  StatsSkeleton,
  TableRowsSkeleton,
} from "@/components/skeletons";
import { getDashboard } from "@/lib/api/dashboard";
import { listInbox } from "@/lib/api/approvals";
import { enumLabel, formatDate, formatDateTime, roleLabel } from "@/lib/labels";
import { useWorkItemLookup } from "@/lib/lookups";
import { cn } from "@/lib/utils";

function StatCard({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <Card className="transition-colors hover:border-primary/40">
      <CardContent className={cn("flex flex-col gap-1 p-5", className)}>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <p className="text-2xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton({ label }: { label: string }) {
  return (
    <SkeletonGroup label={label} className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-5 w-40" />
      </div>
      <StatsSkeleton count={6} />
      <div className="grid gap-6 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-4 w-28" />
            </CardHeader>
            <CardContent>
              <ListSkeleton rows={4} />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader>
          <Skeleton className="h-4 w-32" />
        </CardHeader>
        <CardContent>
          <table className="w-full">
            <tbody>
              <TableRowsSkeleton rows={5} columns={3} />
            </tbody>
          </table>
        </CardContent>
      </Card>
    </SkeletonGroup>
  );
}

const RAG_DOT_CLASS = {
  green: "bg-success",
  amber: "bg-warning",
  red: "bg-destructive",
} as const;

function RagCount({
  tone,
  label,
  count,
}: {
  tone: keyof typeof RAG_DOT_CLASS;
  label: string;
  count: number;
}) {
  return (
    <span className="inline-flex items-center gap-1.5" title={`${label}: ${count}`}>
      <span className={cn("size-2.5 rounded-full", RAG_DOT_CLASS[tone])} aria-hidden="true" />
      <span className="sr-only">{label}</span>
      <span>{count}</span>
    </span>
  );
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const { data, isLoading, error } = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: () => getDashboard(),
  });
  const { data: inbox, isLoading: approvalsLoading } = useQuery({
    queryKey: ["approvals", "inbox"],
    queryFn: () => listInbox(),
  });
  const { titleFor } = useWorkItemLookup();

  const byType: Record<string, number> = data?.by_type ?? {};
  const rag: Record<string, number> = data?.rag ?? {};
  const pendingApprovals = inbox?.items?.length ?? 0;

  if (isLoading) {
    return <DashboardSkeleton label={t("common.loading")} />;
  }
  if (error) {
    return <div className="py-16 text-center text-sm text-destructive">{t("common.error")}</div>;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-2xl font-semibold tracking-tight" data-testid="overview-title">
          {t("home.title")}
        </h2>
        <Badge variant="muted">{t("common.asOf", { time: formatDateTime(data?.as_of) })}</Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t("home.total")} value={data?.total ?? 0} />
        <StatCard label={t("home.overdue")} value={data?.overdue ?? 0} />
        <StatCard label={t("home.pendingApprovals")} value={pendingApprovals} />
        <StatCard
          label={t("home.rag")}
          value={
            <span className="flex flex-wrap items-center gap-3">
              <RagCount tone="green" label={enumLabel(t, "rag", "green")} count={rag.green ?? 0} />
              <RagCount tone="amber" label={enumLabel(t, "rag", "amber")} count={rag.amber ?? 0} />
              <RagCount tone="red" label={enumLabel(t, "rag", "red")} count={rag.red ?? 0} />
            </span>
          }
        />
        <StatCard label={t("nav.objectives")} value={byType.objective ?? 0} />
        <StatCard label={t("nav.demand")} value={byType.demand ?? 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("nav.demands")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.pending_demands?.length ? (
              <ul className="space-y-2">
                {data.pending_demands.slice(0, 10).map((item: any) => (
                  <li key={item.id} className="flex items-center justify-between text-sm">
                    <span>{item.title}</span>
                    <Badge variant="warning">{enumLabel(t, "workStatus", item.status)}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("home.upcoming")}</CardTitle>
          </CardHeader>
          <CardContent>
            {data?.upcoming_milestones?.length ? (
              <ul className="space-y-2">
                {data.upcoming_milestones.slice(0, 10).map((item: any) => (
                  <li key={item.id} className="text-sm">
                    {item.title} · {formatDate(item.planned_end)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("nav.approvals")}</CardTitle>
          </CardHeader>
          <CardContent>
            {approvalsLoading ? (
              <SkeletonGroup label={t("common.loading")}>
                <ListSkeleton rows={3} />
              </SkeletonGroup>
            ) : null}
            {inbox?.items?.length ? (
              <ul className="space-y-2">
                {inbox.items.slice(0, 10).map((approval: any) => (
                  <li key={approval.id} className="text-sm">
                    {titleFor(approval.work_item_id)} · {roleLabel(t, approval.approver_role)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("home.recent")}</CardTitle>
        </CardHeader>
        <CardContent>
          {data?.recent_items?.length ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  <th className="text-left">{t("common.type")}</th>
                  <th className="text-left">{t("common.title")}</th>
                  <th className="text-right">{t("common.status")}</th>
                </tr>
              </thead>
              <tbody>
                {data.recent_items.slice(0, 20).map((item: any) => (
                  <tr key={item.id} className="border-b border-border">
                    <td className="py-2">{enumLabel(t, "workType", item.type)}</td>
                    <td className="py-2">
                      <Link to={`/items/${item.id}`} className="text-primary hover:underline">
                        {item.title}
                      </Link>
                    </td>
                    <td className="py-2 text-right">
                      <Badge variant="muted">{enumLabel(t, "workStatus", item.status)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-sm text-muted-foreground">{t("common.noItems")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
