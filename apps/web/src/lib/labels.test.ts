import { describe, expect, it } from "vitest";

import i18n from "@/lib/i18n";
import { enumLabel, formatDate, formatDateTime, shortId } from "@/lib/labels";

const t = i18n.getFixedT("en");

describe("labels", () => {
  it("translates known enum values", () => {
    expect(enumLabel(t, "workStatus", "on_hold")).toBe("On hold");
    expect(enumLabel(t, "auditAction", "work_item.created")).toBe("Work item created");
    expect(enumLabel(t, "recordType", "work_order")).toBe("Work order");
  });

  it("falls back to a humanized value for unknown enums", () => {
    expect(enumLabel(t, "workType", "custom_thing")).toBe("Custom thing");
    expect(enumLabel(t, "workType", null)).toBe("—");
  });

  it("formats dates and identifiers for display", () => {
    expect(formatDate("2026-03-05")).toContain("2026");
    expect(formatDateTime("2026-03-05T12:30:00Z")).not.toBe("2026-03-05T12:30:00Z");
    expect(shortId("6f1c2a44-3b2d-4e5f-8a9b-0c1d2e3f4a5b")).toBe("6f1c2a44");
    expect(shortId("demo-portfolio")).toBe("demo-portfolio");
    expect(shortId(null)).toBe("—");
  });
});
