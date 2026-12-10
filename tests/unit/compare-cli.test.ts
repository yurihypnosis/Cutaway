import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p1-compare.md
// pnpm を通さず、Node (24 は TypeScript を直接実行する) で CLI のファイルを起動する。

const CLI = resolve(import.meta.dirname, "../../src/cli/compare.ts");

const runCli = (args: string[], env: NodeJS.ProcessEnv = process.env) => {
  const out = makeTmpDir("cutaway-cli-");
  const r = spawnSync(process.execPath, [CLI, ...args, "--out", out], { encoding: "utf8", env });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, out };
};

describe("T-110 compare-cli", () => {
  it("TC-110-26 clean は終了コード 0", () => {
    const r = runCli([FIX.master, FIX.clean]);
    expect(r.status, r.stderr).toBe(0);
    expect(existsSync(join(r.out, "result.json"))).toBe(true);
    expect(existsSync(join(r.out, "metrics.json"))).toBe(true);
  });

  it("TC-110-27 mut_a は終了コード 1", () => {
    const r = runCli([FIX.master, FIX.mutA]);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toContain("video.ssim@3.000");
    // 閾値割れの時刻は、差分画像と両フレームが保存される
    expect(existsSync(join(r.out, "diff", "t-0003.000.png"))).toBe(true);
  });

  it("TC-110-28 存在しないファイルは終了コード 2", () => {
    const r = runCli([FIX.master, join(makeTmpDir(), "nothing.mp4")]);
    expect(r.status).toBe(2);
    expect(r.stderr.trim().length).toBeGreaterThan(0);
    expect(r.stderr).toContain("INPUT");
  });

  it("TC-110-29 ffmpeg が無ければ終了コード 2", () => {
    const r = runCli([FIX.master, FIX.clean], { PATH: "" });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("ENV");
  });

  it("TC-110-30 --json は stdout が JSON だけ", () => {
    const r = runCli([FIX.master, FIX.clean, "--json"]);
    expect(r.status, r.stderr).toBe(0);
    const json = JSON.parse(r.stdout) as { schemaVersion: number; checks: unknown[]; pass: boolean };
    expect(json.schemaVersion).toBe(1);
    expect(Array.isArray(json.checks)).toBe(true);
    expect(json.pass).toBe(true);
    // 人向けの出力は stderr だけ
    expect(r.stderr.trim().length).toBeGreaterThan(0);
  });

  it("TC-110-31 --profile と --timestamps を読む", () => {
    const r = runCli([FIX.master, FIX.clean, "--profile", "master", "--timestamps", "1,3,5", "--json"]);
    expect(r.status, r.stderr).toBe(0);
    const json = JSON.parse(r.stdout) as { profile: string; checks: { id: string }[] };
    expect(json.profile).toBe("master");
    expect(json.checks.filter((c) => c.id.startsWith("video.ssim@")).map((c) => c.id)).toEqual([
      "video.ssim@1.000",
      "video.ssim@3.000",
      "video.ssim@5.000",
    ]);
  });

  it("TC-110-32 未知のオプションは終了コード 2 と usage", () => {
    const r = runCli([FIX.master, FIX.clean, "--no-such-option"]);
    expect(r.status).toBe(2);
    expect(r.stderr.toLowerCase()).toContain("usage");
  });
});
