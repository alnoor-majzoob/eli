import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListSkeleton, SkeletonGroup, TableRowsSkeleton } from "@/components/skeletons";
import {
  acknowledgeEscalation,
  getRiskRadar,
  listEscalations,
  type EscalationRow,
  type RadarRow,
} from "@/lib/api/risk";
import { PERMISSIONS, usePermissions } from "@/lib/permissions";
import { QueryError } from "@/components/query-error";
import { problemMessage } from "@/lib/api";
import { enumLabel, formatNumber, formatPercent, roleLabel } from "@/lib/labels";

function riskClass(riskScore: number): string {
  if (riskScore >= 0.8) return "text-destructive";
  if (riskScore >= 0.5) return "text-warning";
  return "text-success";
}

function daysUntil(dueAt: string): number {
  const ms = new Date(dueAt).getTime() - Date.now();
  return Math.ceil(ms / 86400000);
}

export function RiskPage() {
  const { t } = useTranslation();
  const { can } = usePermissions();
  const canAcknowledge = can(PERMISSIONS.WORK_EDIT);
  const {
    data: radar = [],
    isLoading: radarLoading,
    error: radarError,
    refetch: radarRefetch,
  } = useQuery({
    queryKey: ["risk", "radar"],
    queryFn: getRiskRadar,
  });
  const {
    data: escalations = [],
    isLoading: escalationsLoading,
    refetch,
    error: escalationsError,
  } = useQuery({
    queryKey: ["risk", "escalations"],
    queryFn: listEscalations,
  });
  const [error, setError] = useState<string | null>(null);

  const sortedRadar = useMemo(
    () => [...radar].sort((a, b) => b.risk_score - a.risk_score),
    [radar],
  );

  const acknowledge = async (escalation: EscalationRow) => {
    setError(null);
    try {
      await acknowledgeEscalation(escalation.id);
      await refetch();
    } catch (cause) {
      setError(problemMessage(cause, t("common.error")));
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">{t("risk.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("risk.subtitle")}</p>
      </div>

      <QueryError error={error} />
      <QueryError error={radarError} onRetry={() => void radarRefetch()} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("risk.radar")}</CardTitle>
        </CardHeader>
        <CardContent>
          <table
            className="w-full text-sm"
            data-testid="risk-radar-table"
            aria-label={t("risk.radar")}
            aria-busy={radarLoading}
          >
            <caption className="sr-only">{t("risk.radar")}</caption>
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="py-2.5 pr-4 font-medium" scope="col">
                  {t("risk.item")}
                </th>
                <th className="py-2.5 pr-4 font-medium" scope="col">
                  {t("risk.type")}
                </th>
                <th className="py-2.5 pr-4 font-medium text-right" scope="col">
                  {t("risk.confidence")}
                </th>
                <th className="py-2.5 pr-4 font-medium text-right" scope="col">
                  {t("risk.impact")}
                </th>
                <th className="py-2.5 pr-4 font-medium text-right" scope="col">
                  {t("risk.riskScore")}
                </th>
              </tr>
            </thead>
            <tbody>
              {radarLoading ? <TableRowsSkeleton rows={5} columns={5} /> : null}
              {sortedRadar.map((row: RadarRow) => (
                <tr
                  key={row.item_id}
                  data-testid="risk-radar-row"
                  className="border-b last:border-b-0"
                >
                  <td className="py-3 pr-4 font-medium">{row.title}</td>
                  <td className="py-3 pr-4">
                    <Badge variant="outline">{enumLabel(t, "workType", row.type)}</Badge>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono">
                    {formatPercent(row.confidence)}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono">{formatNumber(row.impact, 2)}</td>
                  <td className="py-3 pr-4 text-right font-semibold">
                    <span className={riskClass(row.risk_score)} data-testid="risk-score">
                      {formatNumber(row.risk_score, 2)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sortedRadar.length === 0 && !radarLoading ? (
            <p
              className="py-6 text-center text-sm text-muted-foreground"
              data-testid="risk-no-rows"
            >
              {t("risk.noRadar")}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("risk.escalations")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <QueryError error={escalationsError} onRetry={() => void refetch()} />
          {escalationsLoading ? (
            <SkeletonGroup label={t("common.loading")}>
              <ListSkeleton rows={3} />
            </SkeletonGroup>
          ) : null}
          {escalations.map((escalation: EscalationRow) => (
            <div
              key={escalation.id}
              className="rounded border p-3 text-sm"
              data-testid="risk-escalation"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{escalation.root_cause}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {roleLabel(t, escalation.target_role)}
                    {" · "}
                    {t("risk.due", { days: daysUntil(escalation.due_at) })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={escalation.status === "acknowledged" ? "outline" : "destructive"}>
                    {enumLabel(t, "escalationStatus", escalation.status)}
                  </Badge>
                  {escalation.status !== "acknowledged" && canAcknowledge ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void acknowledge(escalation)}
                    >
                      {t("risk.acknowledge")}
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
          {escalations.length === 0 && !escalationsLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t("risk.noEscalations")}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
