import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton, SkeletonGroup, TableRowsSkeleton } from "@/components/skeletons";
import { problemMessage } from "@/lib/api";
import { QueryError } from "@/components/query-error";
import { enumLabel, formatDateTime, formatNumber } from "@/lib/labels";
import {
  approveWriteback,
  createSource,
  deleteSource,
  executeWriteback,
  getSourceStatus,
  listConnectors,
  listSourceConflicts,
  listSourceWritebacks,
  listSources,
  resolveSourceConflict,
  syncSource,
  updateSource,
  type ApprovedSource,
} from "@/lib/api/integration";

const BADGE: Record<string, "success" | "warning" | "destructive" | "muted"> = {
  ok: "success",
  succeeded: "success",
  running: "muted",
  failed: "destructive",
  degraded: "warning",
  unavailable: "destructive",
};

export default function IntegrationPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ type: "p6", name: "", owner: "" });
  const [approvedBy, setApprovedBy] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const {
    data: connectors = [],
    isLoading: connectorsLoading,
    error: connectorsError,
    refetch: connectorsRefetch,
  } = useQuery({
    queryKey: ["integrations", "connectors"],
    queryFn: listConnectors,
  });
  const {
    data: sources = [],
    isLoading: sourcesLoading,
    refetch: refetchSources,
    error: sourcesError,
  } = useQuery({
    queryKey: ["integrations", "sources"],
    queryFn: listSources,
  });
  const connectorTypes = connectors.map((connector) => connector.system);

  const handle = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await refetchSources();
    } catch (cause) {
      setError(problemMessage(cause, t("common.error")));
    }
  };

  const create = () =>
    handle(async () => {
      const name = form.name.trim();
      const owner = form.owner.trim();
      if (!name || !owner) {
        setError(t("integration.nameOwnerRequired"));
        return;
      }
      await createSource({ type: form.type, name, owner });
      setForm({ type: form.type, name: "", owner: "" });
      await queryClient.invalidateQueries({ queryKey: ["integrations", "sources"] });
    });

  const createDisabled = !form.name.trim() || !form.owner.trim();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{t("integration.title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("integration.subtitle")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetchSources()}>
          <RefreshCw className="size-3.5" />
          {t("common.refresh")}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("integration.connectors")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-busy={connectorsLoading}>
              <thead>
                <tr className="border-b text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-4">{t("integration.type")}</th>
                  <th className="py-2 pr-4">{t("integration.recordTypes")}</th>
                  <th className="py-2 pr-4">{t("integration.modes")}</th>
                  <th className="py-2">{t("integration.push")}</th>
                </tr>
              </thead>
              <tbody>
                {connectorsLoading ? <TableRowsSkeleton rows={3} columns={4} /> : null}
                {connectors.map((connector) => (
                  <tr key={connector.system} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-medium">
                      {enumLabel(t, "system", connector.system)}
                    </td>
                    <td className="py-2 pr-4">
                      <span className="text-muted-foreground">
                        {connector.capabilities.record_types
                          .map((type) => enumLabel(t, "recordType", type))
                          .join(", ")}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <span className="text-muted-foreground">
                        {connector.capabilities.modes
                          .map((mode) => enumLabel(t, "connectorMode", mode))
                          .join(" / ")}{" "}
                        · {enumLabel(t, "connectorMode", connector.mode)}
                      </span>
                    </td>
                    <td className="py-2">
                      <Badge variant={connector.push_supported ? "success" : "muted"}>
                        {connector.push_supported ? t("integration.push") : t("integration.noPush")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("integration.sources")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {sourcesLoading ? (
            <SkeletonGroup label={t("common.loading")}>
              <ListSkeleton rows={2} />
            </SkeletonGroup>
          ) : sources.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("integration.noSources")}</p>
          ) : (
            sources.map((source) => (
              <SourceRow
                key={source.id}
                source={source}
                onUpdate={() => void refetchSources()}
                approvedBy={approvedBy[source.id] ?? ""}
                setApprovedBy={(v) => setApprovedBy({ ...approvedBy, [source.id]: v })}
              />
            ))
          )}
          <form
            className="flex items-center gap-2"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void create();
            }}
          >
            <select
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value })}
              className="h-8 rounded-md border bg-background px-2 text-xs"
              aria-label={t("integration.type")}
            >
              {connectorTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={t("integration.name")}
              className="h-8 flex-1 rounded-md border bg-background px-2 text-xs"
              aria-label={t("integration.name")}
            />
            <input
              value={form.owner}
              onChange={(event) => setForm({ ...form, owner: event.target.value })}
              placeholder={t("integration.owner")}
              className="h-8 w-36 rounded-md border bg-background px-2 text-xs"
              aria-label={t("integration.owner")}
            />
            <Button type="submit" size="sm" disabled={createDisabled}>
              {t("common.create")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <QueryError error={sourcesError} onRetry={() => void refetchSources()} />
      <QueryError error={connectorsError} onRetry={() => void connectorsRefetch()} />
    </div>
  );
}

function SourceRow({
  source,
  onUpdate,
  approvedBy,
  setApprovedBy,
}: {
  source: ApprovedSource;
  onUpdate: () => void;
  approvedBy: string;
  setApprovedBy: (value: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);
  const status = useQuery({
    queryKey: ["integrations", "source-status", source.id],
    queryFn: () => getSourceStatus(source.id),
  });
  const conflicts = useQuery({
    queryKey: ["integrations", "source-conflicts", source.id],
    queryFn: () => listSourceConflicts(source.id),
  });
  const writebacks = useQuery({
    queryKey: ["integrations", "source-writebacks", source.id],
    queryFn: () => listSourceWritebacks(source.id),
  });

  const doUpdate = async (body: Record<string, unknown>): Promise<void> => {
    setBusy(true);
    setRowError(null);
    try {
      await updateSource(source.id, body);
      onUpdate();
      void queryClient.invalidateQueries({
        queryKey: ["integrations", "source-status", source.id],
      });
    } catch (cause) {
      setRowError(problemMessage(cause, t("common.error")));
      throw cause;
    } finally {
      setBusy(false);
    }
  };

  const toggleEnabled = async () => {
    try {
      await doUpdate({ enabled: !source.enabled });
    } catch {
      /* error surfaced in rowError */
    }
  };

  const toggleAiProcessing = async () => {
    const next = !source.ai_processing_allowed;
    setRowError(null);
    if (next && !approvedBy.trim()) {
      setRowError(t("integration.secondApproverRequired"));
      return; // SOD-4: needs a second approver (plan §13.2)
    }
    try {
      await doUpdate(
        next
          ? {
              ai_processing_allowed: true,
              approved_by: approvedBy.trim(),
              reason: t("integration.secondApprover"),
            }
          : { ai_processing_allowed: false },
      );
      if (next) setApprovedBy("");
    } catch {
      /* error surfaced in rowError; keep approver input filled */
    }
  };

  const sync = async () => {
    setBusy(true);
    setRowError(null);
    try {
      const run = await syncSource(source.id);
      if (run.errors?.length) {
        setRowError(run.errors.join("; "));
      } else if (run.last_error) {
        setRowError(run.last_error);
      }
      void queryClient.invalidateQueries({
        queryKey: ["integrations", "source-status", source.id],
      });
      onUpdate();
    } catch (cause) {
      setRowError(problemMessage(cause, t("common.error")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{source.name}</p>
          <p className="text-[10px] text-muted-foreground">
            {enumLabel(t, "system", source.type)} · {source.owner} ·{" "}
            {enumLabel(t, "sourceClassification", source.classification)}
            {source.last_sync_at
              ? ` · ${t("integration.lastSync")}: ${formatDateTime(source.last_sync_at)}`
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {status.isLoading ? (
            <Skeleton className="h-5 w-28 rounded-full" />
          ) : (
            <Badge variant={BADGE[status.data?.health ?? "ok"] ?? "muted"}>
              {t("integration.health")}:{" "}
              {status.data?.health ? enumLabel(t, "health", status.data.health) : "—"}
            </Badge>
          )}
          {status.data?.lag_seconds != null ? (
            <Badge variant="muted">
              {t("integration.lag")}:{" "}
              {t("integration.lagValue", { value: formatNumber(status.data.lag_seconds) })}
            </Badge>
          ) : null}
          {status.data?.error_count ? (
            <Badge variant="destructive">
              {t("common.error")}×{status.data.error_count}
            </Badge>
          ) : null}
          <Button variant="outline" size="sm" onClick={() => void sync()} disabled={busy}>
            {t("integration.syncNow")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void toggleEnabled()} disabled={busy}>
            {source.enabled ? t("integration.disable") : t("integration.enable")}
          </Button>
          {source.enabled ? null : (
            <Button
              variant="destructive"
              size="sm"
              onClick={() =>
                void deleteSource(source.id)
                  .then(onUpdate)
                  .catch((cause) => setRowError(problemMessage(cause, t("common.error"))))
              }
            >
              <Trash2 className="size-3.5" />
              {t("common.delete")}
            </Button>
          )}
          {source.ai_processing_allowed ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void toggleAiProcessing()}
              disabled={busy}
            >
              {t("integration.disableAiProcessing")}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void toggleAiProcessing()}
              disabled={busy}
            >
              {t("integration.enableAiProcessing")}
            </Button>
          )}
          {!source.ai_processing_allowed ? (
            <input
              value={approvedBy}
              placeholder={t("integration.secondApproverPlaceholder")}
              onChange={(event) => setApprovedBy(event.target.value)}
              className="h-7 w-40 rounded-md border bg-background px-2 text-[10px]"
              aria-label={t("integration.secondApprover")}
            />
          ) : null}
          {source.ai_processing_allowed ? (
            <Badge variant="success">{t("integration.aiProcessing")}</Badge>
          ) : null}
        </div>
      </div>

      {conflicts.isLoading ? (
        <SkeletonGroup label={t("common.loading")}>
          <ListSkeleton rows={1} />
        </SkeletonGroup>
      ) : null}
      {conflicts.data?.length ? (
        <div className="space-y-1 rounded-md bg-muted/30 p-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
            {t("integration.conflicts")} ({conflicts.data.length})
          </p>
          {conflicts.data.map((conflict) => (
            <div key={conflict.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                {conflict.field}:{JSON.stringify(conflict.external_value)} vs{" "}
                {JSON.stringify(conflict.local_value)}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  void resolveSourceConflict(source.id, conflict.id)
                    .then(onUpdate)
                    .catch((cause) => setRowError(problemMessage(cause, t("common.error"))))
                }
              >
                {t("integration.resolve")}
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      {writebacks.isLoading ? (
        <SkeletonGroup label={t("common.loading")}>
          <ListSkeleton rows={1} />
        </SkeletonGroup>
      ) : null}
      {writebacks.data?.length ? (
        <div className="space-y-1 rounded-md bg-muted/30 p-2">
          <p className="text-[10px] font-semibold uppercase text-muted-foreground">
            {t("integration.writebacks")}
          </p>
          {writebacks.data.map((change) => (
            <div key={change.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                {enumLabel(t, "writeBackAction", change.action)} —{" "}
                {enumLabel(t, "writeBackStatus", change.status)}
              </span>
              <div className="flex gap-1">
                {change.status === "pending" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void approveWriteback(source.id, change.id)
                        .then(onUpdate)
                        .catch((cause) => setRowError(problemMessage(cause, t("common.error"))))
                    }
                  >
                    {t("integration.approve")}
                  </Button>
                ) : null}
                {change.status === "approved" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void executeWriteback(source.id, change.id)
                        .then(onUpdate)
                        .catch((cause) => setRowError(problemMessage(cause, t("common.error"))))
                    }
                  >
                    {t("integration.execute")}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {rowError ? (
        <p role="alert" className="text-xs text-destructive">
          {rowError}
        </p>
      ) : null}
    </div>
  );
}
