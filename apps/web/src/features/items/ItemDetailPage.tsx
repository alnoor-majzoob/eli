import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2, TriangleAlert, X } from "lucide-react";
import { useState, type FormEvent } from "react";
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
  createLink,
} from "@/lib/api/items";
import { listOrgUnits, listUsers } from "@/lib/api/users";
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

interface TaskEditItem {
  id: string;
  title: string;
  description: string | null;
  parent_id: string | null;
  owner_id: string | null;
  org_unit_id: string | null;
  planned_start: string | null;
  planned_end: string | null;
  baseline_end: string | null;
  forecast_end: string | null;
  priority_score: number | null;
  priority_tier: number | null;
  hse_critical: boolean;
  delivery_confidence: number | null;
  completed_percent: number | null;
  origin: string;
  attributes: Record<string, unknown>;
  version: number;
}

interface TaskEditDraft {
  title: string;
  description: string;
  parent_id: string;
  owner_id: string;
  org_unit_id: string;
  planned_start: string;
  planned_end: string;
  baseline_end: string;
  forecast_end: string;
  priority_score: string;
  priority_tier: string;
  hse_critical: boolean;
  delivery_confidence: string;
  completed_percent: string;
  origin: string;
  attributes: string;
}

function stringValue(value: unknown): string {
  return value == null ? "" : String(value);
}

function initialTaskDraft(item: TaskEditItem): TaskEditDraft {
  return {
    title: item.title ?? "",
    description: item.description ?? "",
    parent_id: item.parent_id ?? "",
    owner_id: item.owner_id ?? "",
    org_unit_id: item.org_unit_id ?? "",
    planned_start: item.planned_start ?? "",
    planned_end: item.planned_end ?? "",
    baseline_end: item.baseline_end ?? "",
    forecast_end: item.forecast_end ?? "",
    priority_score: stringValue(item.priority_score),
    priority_tier: stringValue(item.priority_tier),
    hse_critical: Boolean(item.hse_critical),
    delivery_confidence: stringValue(item.delivery_confidence),
    completed_percent: stringValue(item.completed_percent),
    origin: item.origin || "native",
    attributes: JSON.stringify(item.attributes ?? {}, null, 2),
  };
}

function parseNumberField(value: string, invalidMessage: string, integer = false): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (integer && !Number.isInteger(parsed))) {
    throw new Error(invalidMessage);
  }
  return parsed;
}

function TaskEditForm({
  item,
  busy,
  canEdit,
  onSave,
  parentOptions,
}: {
  item: TaskEditItem;
  busy: boolean;
  canEdit: boolean;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
  parentOptions: { id: string; title: string; type: string }[];
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<TaskEditDraft>(() => initialTaskDraft(item));
  const [formError, setFormError] = useState<string | null>(null);
  const usersQuery = useQuery({ queryKey: ["users"], queryFn: listUsers, staleTime: 60_000 });
  const orgUnitsQuery = useQuery({
    queryKey: ["org-units"],
    queryFn: listOrgUnits,
    staleTime: 60_000,
  });
  const owners = usersQuery.data ?? [];
  const orgUnits = orgUnitsQuery.data ?? [];

  const invalidNumberMessage = t("taskEdit.invalidNumber");
  const invalidRangeMessage = t("taskEdit.invalidRange");
  const invalidAttributesMessage = t("taskEdit.invalidAttributes");

  const reset = () => {
    setDraft(initialTaskDraft(item));
    setFormError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const title = draft.title.trim();
    if (!title) {
      setFormError(t("common.titleRequired"));
      return;
    }
    if (title.length > 500) {
      setFormError(t("taskEdit.titleTooLong"));
      return;
    }

    let attributes: Record<string, unknown> = {};
    try {
      const parsedAttributes: unknown = draft.attributes.trim() ? JSON.parse(draft.attributes) : {};
      if (
        typeof parsedAttributes !== "object" ||
        parsedAttributes === null ||
        Array.isArray(parsedAttributes)
      ) {
        throw new Error(invalidAttributesMessage);
      }
      attributes = parsedAttributes as Record<string, unknown>;
    } catch {
      setFormError(invalidAttributesMessage);
      return;
    }

    if (
      attributes.rag != null &&
      attributes.rag !== "" &&
      !["green", "amber", "red"].includes(String(attributes.rag))
    ) {
      setFormError(t("taskEdit.invalidRag"));
      return;
    }

    if (attributes.effort_hours != null && attributes.effort_hours !== "") {
      const effort = Number(attributes.effort_hours);
      if (!Number.isFinite(effort) || effort < 0) {
        setFormError(t("taskEdit.invalidEffort"));
        return;
      }
    }

    try {
      const priorityScore = parseNumberField(draft.priority_score, invalidNumberMessage);
      const priorityTier = parseNumberField(draft.priority_tier, invalidNumberMessage, true);
      const deliveryConfidence = parseNumberField(draft.delivery_confidence, invalidNumberMessage);
      const completedPercent = parseNumberField(draft.completed_percent, invalidNumberMessage);

      if (deliveryConfidence != null && (deliveryConfidence < 0 || deliveryConfidence > 1)) {
        setFormError(invalidRangeMessage);
        return;
      }
      if (completedPercent != null && (completedPercent < 0 || completedPercent > 100)) {
        setFormError(invalidRangeMessage);
        return;
      }
      if (draft.planned_start && draft.planned_end && draft.planned_start > draft.planned_end) {
        setFormError(t("taskEdit.invalidDateOrder"));
        return;
      }

      await onSave({
        title,
        description: draft.description.trim() || null,
        parent_id: draft.parent_id || null,
        owner_id: draft.owner_id || null,
        org_unit_id: draft.org_unit_id.trim() || null,
        planned_start: draft.planned_start || null,
        planned_end: draft.planned_end || null,
        baseline_end: draft.baseline_end || null,
        forecast_end: draft.forecast_end || null,
        priority_score: priorityScore,
        priority_tier: priorityTier,
        hse_critical: draft.hse_critical,
        delivery_confidence: deliveryConfidence,
        completed_percent: completedPercent,
        origin: draft.origin,
        attributes,
        version: item.version,
      });
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : invalidNumberMessage);
    }
  };

  const inputClass = "h-9 w-full rounded-md border bg-background px-3 text-sm disabled:opacity-60";
  const labelClass = "block space-y-1 text-xs font-medium";

  return (
    <form
      className="space-y-4"
      noValidate
      aria-busy={busy}
      onSubmit={(event) => void submit(event)}
    >
      <fieldset disabled={!canEdit || busy} className="space-y-4">
        <label className={labelClass}>
          <span>{t("common.title")}</span>
          <input
            className={inputClass}
            value={draft.title}
            maxLength={500}
            required
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
          />
        </label>

        <label className={labelClass}>
          <span>{t("taskEdit.description")}</span>
          <textarea
            className="min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm disabled:opacity-60"
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelClass}>
            <span>{t("taskEdit.parent")}</span>
            <select
              className={inputClass}
              value={draft.parent_id}
              onChange={(event) => setDraft({ ...draft, parent_id: event.target.value })}
            >
              <option value="">{t("taskEdit.none")}</option>
              {draft.parent_id && !parentOptions.some((parent) => parent.id === draft.parent_id) ? (
                <option value={draft.parent_id}>{draft.parent_id}</option>
              ) : null}
              {parentOptions.map((parent) => (
                <option key={parent.id} value={parent.id}>
                  {parent.title} ({parent.type})
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            <span>{t("common.owner")}</span>
            <select
              className={inputClass}
              value={draft.owner_id}
              onChange={(event) => setDraft({ ...draft, owner_id: event.target.value })}
            >
              <option value="">{t("taskEdit.none")}</option>
              {draft.owner_id && !owners.some((owner) => owner.id === draft.owner_id) ? (
                <option value={draft.owner_id}>{draft.owner_id}</option>
              ) : null}
              {owners.map((owner) => (
                <option key={owner.id} value={owner.id}>
                  {owner.name}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.orgUnit")}</span>
            <select
              className={inputClass}
              value={draft.org_unit_id}
              onChange={(event) => setDraft({ ...draft, org_unit_id: event.target.value })}
            >
              <option value="">{t("taskEdit.none")}</option>
              {draft.org_unit_id &&
              !orgUnits.some((orgUnit) => orgUnit.id === draft.org_unit_id) ? (
                <option value={draft.org_unit_id}>{draft.org_unit_id}</option>
              ) : null}
              {orgUnits.map((orgUnit) => (
                <option key={orgUnit.id} value={orgUnit.id}>
                  {orgUnit.name} ({orgUnit.code})
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.plannedStart")}</span>
            <input
              type="date"
              className={inputClass}
              value={draft.planned_start}
              onChange={(event) => setDraft({ ...draft, planned_start: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.plannedEnd")}</span>
            <input
              type="date"
              className={inputClass}
              value={draft.planned_end}
              onChange={(event) => setDraft({ ...draft, planned_end: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.baselineEnd")}</span>
            <input
              type="date"
              className={inputClass}
              value={draft.baseline_end}
              onChange={(event) => setDraft({ ...draft, baseline_end: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.forecastEnd")}</span>
            <input
              type="date"
              className={inputClass}
              value={draft.forecast_end}
              onChange={(event) => setDraft({ ...draft, forecast_end: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.priorityScore")}</span>
            <input
              type="number"
              step="0.001"
              className={inputClass}
              value={draft.priority_score}
              onChange={(event) => setDraft({ ...draft, priority_score: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.priorityTier")}</span>
            <input
              type="number"
              step="1"
              className={inputClass}
              value={draft.priority_tier}
              onChange={(event) => setDraft({ ...draft, priority_tier: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.deliveryConfidence")}</span>
            <input
              type="number"
              min={0}
              max={1}
              step="0.001"
              className={inputClass}
              value={draft.delivery_confidence}
              onChange={(event) => setDraft({ ...draft, delivery_confidence: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.completedPercent")}</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              className={inputClass}
              value={draft.completed_percent}
              onChange={(event) => setDraft({ ...draft, completed_percent: event.target.value })}
            />
          </label>

          <label className={labelClass}>
            <span>{t("taskEdit.origin")}</span>
            <select
              className={inputClass}
              value={draft.origin}
              onChange={(event) => setDraft({ ...draft, origin: event.target.value })}
            >
              <option value="native">{t("taskEdit.originNative")}</option>
              <option value="external">{t("taskEdit.originExternal")}</option>
              <option value="ai_extracted">{t("taskEdit.originAi")}</option>
            </select>
          </label>

          <label className="flex items-center gap-2 self-end text-xs font-medium">
            <input
              type="checkbox"
              checked={draft.hse_critical}
              onChange={(event) => setDraft({ ...draft, hse_critical: event.target.checked })}
            />
            <span>{t("taskEdit.hseCritical")}</span>
          </label>
        </div>

        <label className={labelClass}>
          <span>{t("taskEdit.attributes")}</span>
          <textarea
            className="min-h-32 w-full rounded-md border bg-background px-3 py-2 font-mono text-xs disabled:opacity-60"
            value={draft.attributes}
            dir="ltr"
            spellCheck={false}
            onChange={(event) => setDraft({ ...draft, attributes: event.target.value })}
          />
        </label>
      </fieldset>

      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50"
            disabled={busy || !draft.title.trim()}
          >
            <Pencil className="size-3.5" />
            {busy ? t("common.saving") : t("common.edit")}
          </button>
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center rounded-md border px-4 text-sm font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
            onClick={reset}
            disabled={busy}
          >
            {t("common.cancel")}
          </button>
        </div>
      ) : null}

      <p className="text-xs text-muted-foreground">
        {t("taskEdit.version")}: {item.version}
      </p>
    </form>
  );
}

function allowedTaskTransitions(status: string): string[] {
  if (status === "draft") return ["active", "cancelled"];
  if (status === "active") return ["on_hold", "completed", "cancelled"];
  if (status === "on_hold") return ["active", "cancelled"];
  return [];
}

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const { titleFor, items } = useWorkItemLookup();
  const canEdit = can(PERMISSIONS.WORK_EDIT);
  const canViewAudit = can(PERMISSIONS.AUDIT_VIEW);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [linkTarget, setLinkTarget] = useState("");
  const [linkType, setLinkType] = useState("related_to");
  const [linkWeight, setLinkWeight] = useState("1");
  const [linkConfidence, setLinkConfidence] = useState("");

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
      await queryClient.invalidateQueries({ queryKey: ["items"] });
      await queryClient.invalidateQueries({ queryKey: ["graph"] });
      await queryClient.invalidateQueries({ queryKey: ["prioritization"] });
      await queryClient.invalidateQueries({ queryKey: ["capacity"] });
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
              <CardTitle className="text-base">
                {item.type === "task" ? t("taskEdit.details") : t("common.title")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {item.type === "task" ? (
                <TaskEditForm
                  key={`${item.id}-${item.version}`}
                  item={item as TaskEditItem}
                  busy={busy}
                  canEdit={canEdit}
                  parentOptions={items.filter(
                    (candidate) =>
                      candidate.id !== id &&
                      ["milestone", "project", "program", "demand", "initiative"].includes(
                        candidate.type,
                      ),
                  )}
                  onSave={(patch) =>
                    run(async () => {
                      await updateItem(id, patch);
                    })
                  }
                />
              ) : canEdit ? (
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
                        await updateItem(id, { title: next, version: item.version });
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
            <CardContent className="space-y-3">
              {canEdit ? (
                <form
                  className="space-y-2 rounded-md border p-3"
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!linkTarget) return;
                    void run(async () => {
                      const weight = linkWeight.trim() ? Number(linkWeight) : 1;
                      if (!Number.isFinite(weight)) throw new Error(t("taskEdit.invalidNumber"));
                      const confidence = linkConfidence.trim() ? Number(linkConfidence) : undefined;
                      if (
                        confidence != null &&
                        (!Number.isFinite(confidence) || confidence < 0 || confidence > 1)
                      ) {
                        throw new Error(t("taskEdit.invalidRange"));
                      }
                      await createLink(id, {
                        dst_id: linkTarget,
                        link_type: linkType,
                        weight,
                        origin: "human",
                        status: "active",
                        confidence,
                      });
                      setLinkTarget("");
                      setLinkWeight("1");
                      setLinkConfidence("");
                    });
                  }}
                >
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block space-y-1 text-xs font-medium">
                      <span>{t("taskEdit.linkType")}</span>
                      <select
                        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                        value={linkType}
                        onChange={(event) => setLinkType(event.target.value)}
                      >
                        {[
                          "part_of",
                          "aligns_to",
                          "depends_on",
                          "fulfils",
                          "realizes",
                          "threatens",
                          "mitigates",
                          "duplicate_of",
                          "related_to",
                          "derived_from",
                          "assigned_to",
                        ].map((type) => (
                          <option key={type} value={type}>
                            {enumLabel(t, "linkType", type)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      <span>{t("taskEdit.linkTarget")}</span>
                      <select
                        className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                        value={linkTarget}
                        onChange={(event) => setLinkTarget(event.target.value)}
                      >
                        <option value="">{t("taskEdit.choose")}</option>
                        {items
                          .filter((candidate) => candidate.id !== id)
                          .map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.title}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      <span>{t("taskEdit.linkWeight")}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.001"
                        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                        value={linkWeight}
                        onChange={(event) => setLinkWeight(event.target.value)}
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-medium">
                      <span>{t("taskEdit.linkConfidence")}</span>
                      <input
                        type="number"
                        min={0}
                        max={1}
                        step="0.001"
                        className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                        value={linkConfidence}
                        onChange={(event) => setLinkConfidence(event.target.value)}
                      />
                    </label>
                  </div>
                  <Button type="submit" size="sm" disabled={busy || !linkTarget}>
                    {t("taskEdit.addLink")}
                  </Button>
                </form>
              ) : null}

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
                  {links.map((link) => {
                    const outgoing = link.src_id === id;
                    const otherId = outgoing ? link.dst_id : link.src_id;
                    return (
                      <li key={link.id} className="space-y-1 rounded-md border p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs uppercase tracking-wide text-muted-foreground">
                            {enumLabel(t, "linkType", link.link_type)} {outgoing ? "→" : "←"}
                          </span>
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
                        </div>
                        <Link
                          to={`/items/${otherId}`}
                          className="text-sm text-primary hover:underline"
                        >
                          {titleFor(otherId)}
                        </Link>
                        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span>
                            {t("taskEdit.linkWeight")}: {stringValue(link.weight)}
                          </span>
                          <span>
                            {t("taskEdit.linkConfidence")}: {stringValue(link.confidence) || "—"}
                          </span>
                          <span>
                            {t("taskEdit.origin")}: {stringValue(link.origin) || "—"}
                          </span>
                          <span>
                            {t("common.status")}: {stringValue(link.status) || "—"}
                          </span>
                        </div>
                      </li>
                    );
                  })}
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
                    {(item.type === "task"
                      ? allowedTaskTransitions(item.status)
                      : ["active", "on_hold", "completed", "cancelled"]
                    ).map((next) => (
                      <Button
                        key={next}
                        variant="outline"
                        size="sm"
                        disabled={busy || next === item.status}
                        onClick={() =>
                          void run(async () => {
                            await updateItem(id, { status: next, version: item.version });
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
