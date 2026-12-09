import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// ドキュメント間の整合性を機械的に確かめる。
// 対象: リンク切れ / チケット・ADR・要件の参照先 / チケット一覧と各チケットの一致 /
//       要件 ↔ チケットの双方向対応 / ロードマップの状態。
const ROOT = resolve(import.meta.dirname, "../..");
const DOCS = join(ROOT, "docs");
const TICKETS = join(DOCS, "04-roadmap/tickets");
const ADRS = join(DOCS, "02-architecture/decisions");

const read = (p: string) => readFileSync(p, "utf8");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const mdFiles = [...walk(DOCS), join(ROOT, "README.md"), join(ROOT, "CLAUDE.md")].filter((p) =>
  p.endsWith(".md"),
);
const rel = (p: string) => p.replace(`${ROOT}/`, "");
const list = (v: string | undefined) =>
  !v || v.trim() === "-" ? [] : v.split(",").map((s) => s.trim()).filter(Boolean);

type Ticket = {
  id: string;
  file: string;
  title: string;
  phase: string;
  status: string;
  deps: string[];
  reqs: string[];
  adrs: string[];
};

const field = (text: string, name: string) =>
  text.match(new RegExp(`^- ${name}: (.*)$`, "m"))?.[1];

const tickets: Ticket[] = readdirSync(TICKETS)
  .filter((n) => /^T-\d{3}-.+\.md$/.test(n))
  .sort()
  .map((n) => {
    const text = read(join(TICKETS, n));
    const head = text.match(/^# (T-\d{3}) (.+)$/m);
    return {
      id: head?.[1] ?? "",
      file: n,
      title: head?.[2] ?? "",
      phase: field(text, "フェーズ") ?? "",
      status: field(text, "状態") ?? "",
      deps: list(field(text, "依存")),
      reqs: list(field(text, "要件")),
      adrs: list(field(text, "ADR")),
    };
  });
const ticketIds = new Set(tickets.map((t) => t.id));

const tableRows = (text: string): string[][] =>
  text
    .split("\n")
    .filter((l) => l.startsWith("|") && !/^\|[-| ]+\|$/.test(l))
    .map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));

// ---- テストケース (TC) ----
// カタログ: docs/02-architecture/test-cases/*.md の表の先頭列 (TC-104-03)。
// テスト側: tests/ 配下の *.test.ts / *.spec.ts で、文字列リテラルの先頭にある TC-…。
// `it.todo("TC-…")` と `test.fixme("TC-…")` は「定義済みだが未実装」として数える。
const CASES_DIR = join(DOCS, "02-architecture/test-cases");
const TC_RE = /^TC-\d{3}-\d{2}$/;
const catalogFiles = existsSync(CASES_DIR)
  ? readdirSync(CASES_DIR).filter((n) => n.endsWith(".md")).sort().map((n) => join(CASES_DIR, n))
  : [];
const catalogIds: string[] = catalogFiles.flatMap((p) =>
  tableRows(read(p)).map((r) => r[0]!).filter((c) => TC_RE.test(c)),
);
const catalogSet = new Set(catalogIds);
const testFiles = walk(join(ROOT, "tests")).filter(
  (p) => /\.(test|spec)\.ts$/.test(p) && !p.endsWith("docs.test.ts"),
);
type Hit = { id: string; file: string; pending: boolean };
const hits: Hit[] = testFiles.flatMap((p) =>
  [...read(p).matchAll(/(?:\b(?:it|test)\.(todo|fixme)\(\s*)?["'`](TC-\d{3}-\d{2})\b/g)].map((m) => ({
    id: m[2]!,
    file: rel(p),
    pending: m[1] !== undefined,
  })),
);
const ticketOfCase = (id: string) => `T-${id.slice(3, 6)}`;
const bullets = (t: Ticket) =>
  [...read(join(TICKETS, t.file)).matchAll(/^- \[([ x])\] (.*)$/gm)].map((m) => ({
    checked: m[1] === "x",
    text: m[2]!,
  }));

describe("links", () => {
  it.each(mdFiles.map((p) => [rel(p), p]))("%s has no broken relative links", (_n, p) => {
    const broken: string[] = [];
    for (const m of read(p).matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      const target = m[1]!;
      if (/^[a-z]+:/i.test(target)) continue;
      if (!existsSync(resolve(dirname(p), target))) broken.push(target);
    }
    expect(broken).toEqual([]);
  });
});

describe("tickets", () => {
  it("each file has a matching heading, a valid status and a phase matching its number", () => {
    for (const t of tickets) {
      expect(t.file.startsWith(`${t.id}-`), t.file).toBe(true);
      expect(["todo", "doing", "done"], `${t.id} status`).toContain(t.status);
      expect(t.phase, `${t.id} phase`).toBe(`P${t.id[2]}`);
    }
  });

  it("depend only on existing tickets, never on themselves", () => {
    for (const t of tickets) {
      for (const d of t.deps) {
        expect(ticketIds.has(d), `${t.id} -> ${d}`).toBe(true);
        expect(d).not.toBe(t.id);
      }
    }
  });

  it("have no dependency cycles", () => {
    const deps = new Map(tickets.map((t) => [t.id, t.deps]));
    const visiting = new Set<string>();
    const done = new Set<string>();
    const visit = (id: string) => {
      expect(visiting.has(id), `cycle at ${id}`).toBe(false);
      if (done.has(id)) return;
      visiting.add(id);
      for (const d of deps.get(id) ?? []) visit(d);
      visiting.delete(id);
      done.add(id);
    };
    for (const id of ticketIds) visit(id);
  });

  it("are done only when every dependency is done", () => {
    const status = new Map(tickets.map((t) => [t.id, t.status]));
    for (const t of tickets.filter((x) => x.status === "done")) {
      for (const d of t.deps) expect(status.get(d), `${t.id} depends on ${d}`).toBe("done");
    }
  });

  it("match the index in tickets/README.md (title, phase, status, dependencies)", () => {
    const rows = tableRows(read(join(TICKETS, "README.md"))).filter((r) => /^\[T-\d{3}\]/.test(r[0]!));
    expect(rows.map((r) => r[0]!.match(/\[(T-\d{3})\]/)![1])).toEqual(tickets.map((t) => t.id));
    for (const r of rows) {
      const t = tickets.find((x) => x.id === r[0]!.match(/\[(T-\d{3})\]/)![1])!;
      expect(r[0], t.id).toContain(`(${t.file})`);
      expect(r[1], `${t.id} title`).toBe(t.title);
      expect(r[2], `${t.id} phase`).toBe(t.phase);
      expect(r[3], `${t.id} status`).toBe(t.status);
      expect(list(r[4]), `${t.id} deps`).toEqual(t.deps);
    }
  });
});

describe("references", () => {
  const adrIds = new Set(
    readdirSync(ADRS)
      .map((n) => n.match(/^(\d{4})-/)?.[1])
      .filter((x): x is string => !!x)
      .map((n) => `ADR-${n}`),
  );
  const reqText = read(join(DOCS, "01-overview/requirements.md"));
  const reqRows = tableRows(reqText).filter((r) => /^N?FR-\d+$/.test(r[0]!));
  const reqIds = new Set(reqRows.map((r) => r[0]!));

  it.each(mdFiles.map((p) => [rel(p), p]))("%s refers only to existing T-/ADR-/FR-/TC- ids", (_n, p) => {
    const text = read(p);
    const missing: string[] = [];
    for (const m of text.matchAll(/\bTC-\d{3}-\d{2}\b/g)) if (!catalogSet.has(m[0])) missing.push(m[0]);
    for (const m of text.matchAll(/\bT-\d{3}\b/g)) if (!ticketIds.has(m[0])) missing.push(m[0]);
    for (const m of text.matchAll(/\bADR-\d{4}\b/g)) if (!adrIds.has(m[0])) missing.push(m[0]);
    for (const m of text.matchAll(/\bN?FR-\d+\b/g)) if (!reqIds.has(m[0])) missing.push(m[0]);
    expect([...new Set(missing)]).toEqual([]);
  });

  it("ticket 'ADR' and '要件' fields refer to existing ids", () => {
    for (const t of tickets) {
      for (const a of t.adrs) expect(adrIds.has(a), `${t.id} -> ${a}`).toBe(true);
      for (const r of t.reqs) expect(reqIds.has(r), `${t.id} -> ${r}`).toBe(true);
    }
  });

  it("requirements and tickets point at each other (both directions)", () => {
    for (const r of reqRows) {
      const listed = list(r[3]?.replaceAll(/\s+/g, "").split(",").join(",")).sort();
      const fromTickets = tickets.filter((t) => t.reqs.includes(r[0]!)).map((t) => t.id).sort();
      expect(listed.length, `${r[0]} has no ticket`).toBeGreaterThan(0);
      expect(fromTickets, `${r[0]} tickets column vs ticket 要件 fields`).toEqual(listed);
    }
  });

  it("every ADR is listed in the ADR index", () => {
    const index = read(join(ADRS, "README.md"));
    for (const id of adrIds) expect(index, id).toContain(`| [${id.slice(4)}]`);
  });
});

describe("roadmap", () => {
  it("phase status agrees with the status of its tickets", () => {
    const rows = tableRows(read(join(DOCS, "04-roadmap/roadmap.md"))).filter((r) => /^P\d$/.test(r[0]!));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const range = r[3]!.match(/(T-\d{3})〜(T-\d{3})/);
      expect(range, `${r[0]} ticket range`).not.toBeNull();
      const [lo, hi] = [range![1]!, range![2]!];
      const inPhase = tickets.filter((t) => t.id >= lo && t.id <= hi);
      expect(inPhase.length, `${r[0]} has tickets`).toBeGreaterThan(0);
      expect(
        inPhase.every((t) => t.phase === r[0]),
        `${r[0]} range matches ticket phases`,
      ).toBe(true);
      const all = (s: string) => inPhase.every((t) => t.status === s);
      const expected = all("done") ? "完了" : all("todo") ? "未着手" : "進行中";
      expect(r[4], `${r[0]} status`).toBe(expected);
    }
  });

  it("covers every ticket in exactly one phase range", () => {
    const rows = tableRows(read(join(DOCS, "04-roadmap/roadmap.md"))).filter((r) => /^P\d$/.test(r[0]!));
    for (const t of tickets) {
      const hits = rows.filter((r) => {
        const m = r[3]!.match(/(T-\d{3})〜(T-\d{3})/)!;
        return t.id >= m[1]! && t.id <= m[2]!;
      });
      expect(hits.length, t.id).toBe(1);
    }
  });
});

describe("test cases (TC)", () => {
  it("the catalog exists and defines cases", () => {
    expect(catalogIds.length).toBeGreaterThan(0);
  });

  it("catalog ids are unique", () => {
    const dup = catalogIds.filter((id, i) => catalogIds.indexOf(id) !== i);
    expect([...new Set(dup)]).toEqual([]);
  });

  it("every catalog case appears exactly once in tests/ (as a test title)", () => {
    const bad = catalogIds.filter((id) => hits.filter((h) => h.id === id).length !== 1);
    expect(bad).toEqual([]);
  });

  it("every case id used in tests/ is defined in the catalog", () => {
    expect([...new Set(hits.filter((h) => !catalogSet.has(h.id)).map((h) => `${h.id} (${h.file})`))]).toEqual([]);
  });

  it("every case belongs to an existing ticket", () => {
    const bad = catalogIds.filter((id) => !ticketIds.has(ticketOfCase(id)));
    expect(bad).toEqual([]);
  });

  it("every acceptance criterion of a P1+ ticket cites cases of its own ticket, or is marked [非テスト]", () => {
    const problems: string[] = [];
    for (const t of tickets.filter((x) => x.phase !== "P0")) {
      for (const b of bullets(t)) {
        const ids = [...b.text.matchAll(/\bTC-\d{3}-\d{2}\b/g)].map((m) => m[0]);
        if (ids.length === 0 && !b.text.includes("[非テスト]")) problems.push(`${t.id}: no TC -> ${b.text.slice(0, 40)}`);
        for (const id of ids) {
          if (!catalogSet.has(id)) problems.push(`${t.id}: unknown ${id}`);
          if (ticketOfCase(id) !== t.id) problems.push(`${t.id}: cites another ticket's ${id}`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("every case marked as an acceptance criterion in the catalog is cited by a ticket criterion", () => {
    const acIds = catalogFiles.flatMap((p) =>
      tableRows(read(p)).filter((r) => TC_RE.test(r[0]!) && r[r.length - 1] === "AC").map((r) => r[0]!),
    );
    const cited = new Set(
      tickets.flatMap((t) => bullets(t).flatMap((b) => [...b.text.matchAll(/\bTC-\d{3}-\d{2}\b/g)].map((m) => m[0]))),
    );
    expect(acIds.filter((id) => !cited.has(id))).toEqual([]);
  });

  it("done tickets have every criterion checked and no pending (todo / fixme) case", () => {
    const problems: string[] = [];
    for (const t of tickets.filter((x) => x.status === "done")) {
      if (bullets(t).some((b) => !b.checked)) problems.push(`${t.id}: unchecked criterion`);
      for (const h of hits.filter((x) => x.pending && ticketOfCase(x.id) === t.id)) problems.push(`${t.id}: pending ${h.id}`);
    }
    expect(problems).toEqual([]);
  });

  it("the count table in test-cases/README.md matches the catalog", () => {
    const readme = join(CASES_DIR, "README.md");
    expect(existsSync(readme), "test-cases/README.md").toBe(true);
    const rows = tableRows(read(readme)).filter((r) => /^T-\d{3}$/.test(r[0]!) && /^\d+$/.test(r[1]!));
    const stated = new Map(rows.map((r) => [r[0]!, Number(r[1])]));
    const actual = new Map<string, number>();
    for (const id of catalogIds) actual.set(ticketOfCase(id), (actual.get(ticketOfCase(id)) ?? 0) + 1);
    expect(Object.fromEntries(stated)).toEqual(Object.fromEntries(actual));
  });
});
