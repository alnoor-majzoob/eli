import type { TFunction } from "i18next";

import i18n from "@/lib/i18n";

export type EnumGroup =
  | "workType"
  | "workStatus"
  | "linkType"
  | "approvalStatus"
  | "escalationStatus"
  | "auditAction"
  | "entityType"
  | "actorType"
  | "sourceClassification"
  | "connectorMode"
  | "recordType"
  | "health"
  | "writeBackAction"
  | "writeBackStatus"
  | "capacityStatus"
  | "strategy"
  | "rag"
  | "database"
  | "llmMode"
  | "authMode"
  | "objectStore"
  | "scoreCriterion"
  | "origin"
  | "appEnv"
  | "aiSuggestionKind"
  | "aiSuggestionStatus"
  | "system";

function localeTag(): string {
  return i18n.resolvedLanguage?.startsWith("ar") ? "ar" : "en";
}

/** Human-readable fallback for enum values without a translation entry. */
export function humanizeEnum(value: string): string {
  const words = value.replace(/[._-]+/g, " ").trim();
  if (!words) return "";
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Translate a backend enum value, falling back to a humanized form. */
export function enumLabel(
  t: TFunction,
  group: EnumGroup,
  value: string | null | undefined,
): string {
  if (!value) return t("common.notAvailable");
  return t(`enums.${group}.${value}`, { defaultValue: humanizeEnum(value) });
}

/** Translate a role key from the shared `roles` group. */
export function roleLabel(t: TFunction, value: string | null | undefined): string {
  if (!value) return t("common.notAvailable");
  return t(`roles.${value}`, { defaultValue: humanizeEnum(value) });
}

export function formatDate(
  value: string | null | undefined,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
): string {
  if (!value) return "—";
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeTag(), {
    ...options,
    timeZone: dateOnly && options.timeZone === undefined ? "UTC" : options.timeZone,
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(localeTag(), {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(localeTag(), {
    style: "percent",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number | null | undefined, digits?: number): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(localeTag(), {
    maximumFractionDigits: digits ?? 2,
    minimumFractionDigits: digits ?? 0,
  }).format(value);
}

/** Shorten opaque identifiers (UUIDs) for display; readable strings pass through. */
export function shortId(value: string | null | undefined, length = 8): string {
  if (!value) return "—";
  if (value.length > 20 && /^[0-9a-f-]+$/i.test(value)) return value.slice(0, length);
  return value;
}
