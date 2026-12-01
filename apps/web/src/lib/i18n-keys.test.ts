import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const KEY_RE = /\bt\(\s*['"`]([^'"`]+)['"`]/g;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|ts)$/.test(entry) && !/\.test\./.test(entry)) out.push(full);
  }
  return out;
}

function usedKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of walk(SRC)) {
    const text = readFileSync(file, "utf8");
    let match: RegExpExecArray | null;
    KEY_RE.lastIndex = 0;
    while ((match = KEY_RE.exec(text)) !== null) {
      const key = match[1];
      if (key === undefined || key.includes("${")) continue; // runtime-built key
      keys.add(key);
    }
  }
  return keys;
}

function has(d: unknown, dotted: string): boolean {
  let cur: unknown = d;
  for (const part of dotted.split(".")) {
    if (cur && typeof cur === "object" && part in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return false;
    }
  }
  return !(cur && typeof cur === "object");
}

function flat(d: Record<string, unknown>, prefix = "", out = new Set<string>()): Set<string> {
  for (const [k, v] of Object.entries(d)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flat(v as Record<string, unknown>, key, out);
    else out.add(key);
  }
  return out;
}

function params(value: string): string[] {
  return [...value.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1] ?? "").sort();
}

function flatStrings(d: Record<string, unknown>, prefix = "", out = new Map<string, string>()) {
  for (const [k, v] of Object.entries(d)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") flatStrings(v as Record<string, unknown>, key, out);
    else if (typeof v === "string") out.set(key, v);
  }
  return out;
}

describe("i18n keys", () => {
  const en = JSON.parse(readFileSync(join(SRC, "locales/en/common.json"), "utf8"));
  const ar = JSON.parse(readFileSync(join(SRC, "locales/ar/common.json"), "utf8"));

  it('every t("key") used in source exists in en and ar', () => {
    const keys = usedKeys();
    const missingEn = [...keys].filter((k) => !has(en, k)).sort();
    const missingAr = [...keys].filter((k) => !has(ar, k)).sort();
    expect(missingEn, `missing in en: ${missingEn.join(", ")}`).toEqual([]);
    expect(missingAr, `missing in ar: ${missingAr.join(", ")}`).toEqual([]);
  });

  it("en and ar have identical key sets", () => {
    const a = [...flat(en)].sort();
    const b = [...flat(ar)].sort();
    expect(a).toEqual(b);
  });

  it("interpolation params match between en and ar", () => {
    const a = flatStrings(en);
    const b = flatStrings(ar);
    const mismatches: string[] = [];
    for (const [key, value] of a) {
      const other = b.get(key);
      if (other !== undefined && JSON.stringify(params(value)) !== JSON.stringify(params(other))) {
        mismatches.push(key);
      }
    }
    expect(mismatches).toEqual([]);
  });
});
