import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { Thresholds } from "../../src/analyze/types.ts";

// ケース定義: docs/02-architecture/test-cases/p1-compare.md

const ROOT = resolve(import.meta.dirname, "../..");
const SPEC = readFileSync(join(ROOT, "docs/02-architecture/analysis-spec.md"), "utf8");

const KEYS = [
  "ssimMin",
  "lufsDeltaMax",
  "truePeakDeltaMax",
  "durationTolSec",
  "silenceTolMs",
  "offsetMsMax",
  "corrMin",
  "avSkewMsMax",
  "residualDbMax",
] as const;
const LOWER_BOUNDS = ["ssimMin", "corrMin"];

// analysis-spec の 5.2 の表を、`名前` | golden | master | … の行から読む
const specTable = (): Record<"golden" | "master", Record<string, number>> => {
  const start = SPEC.indexOf("### 5.2");
  const end = SPEC.indexOf("### 5.3");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const out = { golden: {}, master: {} } as Record<"golden" | "master", Record<string, number>>;
  for (const line of SPEC.slice(start, end).split("\n")) {
    const cells = line.split("|").map((c) => c.trim());
    const name = cells[1]?.match(/^`(\w+)`/)?.[1];
    if (!name) continue;
    out.golden[name] = Number(cells[2]);
    out.master[name] = Number(cells[3]);
  }
  return out;
};

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

describe("T-112 types-thresholds", () => {
  it("TC-112-01 golden の 9 値が analysis-spec 5.2 の表と一致", () => {
    const table = specTable().golden;
    for (const k of KEYS) {
      expect(table[k], `表に ${k} がある`).toBeTypeOf("number");
      expect(DEFAULT_THRESHOLDS.golden[k], k).toBe(table[k]);
    }
  });

  it("TC-112-02 master の 9 値が analysis-spec 5.2 の表と一致", () => {
    const table = specTable().master;
    for (const k of KEYS) {
      expect(table[k], `表に ${k} がある`).toBeTypeOf("number");
      expect(DEFAULT_THRESHOLDS.master[k], k).toBe(table[k]);
    }
  });

  it("TC-112-03 golden は master と同じか、より厳しい", () => {
    const g: Thresholds = DEFAULT_THRESHOLDS.golden;
    const m: Thresholds = DEFAULT_THRESHOLDS.master;
    for (const k of KEYS) {
      if (LOWER_BOUNDS.includes(k)) expect(g[k], k).toBeGreaterThanOrEqual(m[k]);
      else expect(g[k], k).toBeLessThanOrEqual(m[k]);
    }
  });

  it("TC-112-04 両プロファイルのキーが同じ 9 個", () => {
    expect(Object.keys(DEFAULT_THRESHOLDS).sort()).toEqual(["golden", "master"]);
    expect(Object.keys(DEFAULT_THRESHOLDS.golden).sort()).toEqual([...KEYS].sort());
    expect(Object.keys(DEFAULT_THRESHOLDS.master).sort()).toEqual([...KEYS].sort());
  });

  it("TC-112-05 src/analyze が他の層を import しない", () => {
    const files = walk(join(ROOT, "src/analyze")).filter((p) => p.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(0);
    const forbidden = /\bfrom\s+["'][^"']*\/(config|capture|targets|report|cli)\//;
    const bare = /\bimport\s*\(\s*["'][^"']*\/(config|capture|targets|report|cli)\//;
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(forbidden.test(src), `${f} が他の層を import`).toBe(false);
      expect(bare.test(src), `${f} が他の層を動的 import`).toBe(false);
    }
  });
});
