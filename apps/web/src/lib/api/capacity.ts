/* eslint-disable @typescript-eslint/no-explicit-any */
import { api, ensureOk } from "@/lib/api";

export interface HeatmapWeek {
  week_start: string;
  available: number;
  demand: number;
  utilisation: number | null;
  status: string | null;
}

export interface HeatmapResource {
  resource_id: string;
  resource_name: string;
  weeks: HeatmapWeek[];
}

export interface ConflictAffected {
  id: string;
  type: string;
  title: string;
  depth: number;
  criticality: number;
}

export interface CapacityConflict {
  resource_id: string;
  week_start: string;
  utilisation: number;
  status: string;
  affected: ConflictAffected[];
}

export interface OptimiserAllocation {
  task_id: string;
  resource_id: string;
  week_start: string;
  hours: number;
}

export interface OptimiserDeltas {
  unmet_hours: number;
  overload_hours: number;
  reassignment_hours: number;
  skill_gap_hours: number;
  delayed_commitments: number;
}

export interface OptimiserOption {
  strategy: string;
  option_index: number;
  allocations: OptimiserAllocation[];
  deltas: OptimiserDeltas;
}

export interface Scenario {
  id: string;
  name: string;
  description: string | null;
  author_id: string;
  promoted: boolean;
  approved_by_id: string | null;
  promoted_at: string | null;
  expires_at: string | null;
  expired: boolean;
  created_at: string;
}

export interface ScenarioMetrics {
  scenario_id: string;
  overload_hours: number;
  red_weeks: number;
  delayed_commitments: number;
  cost_proxy: number;
}

export interface Allocation {
  id: string;
  resource_id: string;
  work_item_id: string | null;
  kind: string;
  start_date: string;
  end_date: string;
  hours_total: number | null;
  hours_per_week: number | null;
  locked: boolean;
  scenario_id: string | null;
}

export interface AllocationCreate {
  resource_id: string;
  work_item_id?: string | null;
  kind: string;
  start_date: string;
  end_date: string;
  hours_total?: number | null;
  hours_per_week?: number | null;
}

export async function getCapacityHeatmap(): Promise<HeatmapResource[]> {
  const data = await ensureOk(
    await api.GET("/api/v1/capacity/heatmap" as any, {}),
    "Unable to load capacity heatmap.",
  );
  return ((data as any)?.resources ?? []) as HeatmapResource[];
}

export async function getCapacityConflicts(): Promise<CapacityConflict[]> {
  return ensureOk(
    await api.GET("/api/v1/capacity/conflicts" as any, {}),
    "Unable to load capacity conflicts.",
  ) as CapacityConflict[];
}

export async function requestOptimiserOptions(): Promise<OptimiserOption[]> {
  return ensureOk(
    await api.POST("/api/v1/capacity/optimise" as any, {}),
    "Unable to run optimiser.",
  ) as OptimiserOption[];
}

export async function listScenarios(): Promise<Scenario[]> {
  return ensureOk(
    await api.GET("/api/v1/scenarios" as any, {}),
    "Unable to load scenarios.",
  ) as Scenario[];
}

export async function createScenario(name: string): Promise<Scenario> {
  return ensureOk(
    await api.POST("/api/v1/scenarios" as any, { body: { name } }),
    "Unable to create scenario.",
  ) as Scenario;
}

export async function promoteScenario(id: string, approverId: string): Promise<Scenario> {
  return ensureOk(
    await api.POST(`/api/v1/scenarios/${id}/promote` as any, { body: { approver_id: approverId } }),
    "Unable to promote scenario.",
  ) as Scenario;
}

export async function getScenarioMetrics(id: string): Promise<ScenarioMetrics> {
  return ensureOk(
    await api.GET(`/api/v1/scenarios/${id}/metrics` as any, {}),
    "Unable to load scenario metrics.",
  ) as ScenarioMetrics;
}

export async function getAllocations(): Promise<Allocation[]> {
  return ensureOk(
    await api.GET("/api/v1/allocations" as any, {}),
    "Unable to load allocations.",
  ) as Allocation[];
}

export async function createAllocation(payload: AllocationCreate): Promise<Allocation> {
  return ensureOk(
    await api.POST("/api/v1/allocations" as any, { body: payload }),
    "Unable to create allocation.",
  ) as Allocation;
}

export async function updateAllocation(
  id: string,
  payload: Partial<AllocationCreate>,
): Promise<Allocation> {
  return ensureOk(
    await api.PATCH(`/api/v1/allocations/${id}` as any, { body: payload }),
    "Unable to update allocation.",
  ) as Allocation;
}
