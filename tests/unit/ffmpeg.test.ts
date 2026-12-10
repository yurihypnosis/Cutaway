import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { AnalysisError, ffmpegVersion, probe, run } from "../../src/analyze/ffmpeg.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p1-foundation.md

const FFMPEG_TS = resolve(import.meta.dirname, "../../src/analyze/ffmpeg.ts");

// 補助の素材はテスト側の ffmpeg 呼び出しで作る (本体の run には依存させない)
const ff = (args: string[]) => {
  const r = spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-y", ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg ${args.join(" ")}\n${r.stderr}`);
};

const catchError = async (p: Promise<unknown>): Promise<AnalysisError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AnalysisError);
    return e as AnalysisError;
  }
  throw new Error("エラーが投げられなかった");
};

describe("T-102 ffmpeg-wrapper", () => {
  it("TC-102-01 run が -version の stdout を返す", async () => {
    const { stdout } = await run(["-version"]);
    expect(stdout).toContain("ffmpeg version");
  });

  it("TC-102-02 非 0 終了は EXEC エラーで args・exitCode・stderr を持つ", async () => {
    const args = ["-no-such-option"];
    const e = await catchError(run(args));
    expect(e.kind).toBe("EXEC");
    expect(e.args).toEqual(args);
    expect(e.exitCode).toBeTypeOf("number");
    expect(e.exitCode).not.toBe(0);
    expect(e.stderr).toBeTypeOf("string");
    expect(e.stderr!.length).toBeGreaterThan(0);
  });

  it("TC-102-03 ffmpeg が無ければ ENV エラー", () => {
    // PATH を空にした子プロセスで run を呼ぶ (自分の環境は変えない)
    const code = `
      import { run } from ${JSON.stringify(pathToFileURL(FFMPEG_TS).href)};
      try { await run(["-version"]); console.log("no-error"); }
      catch (e) { console.log(JSON.stringify({ kind: e.kind, name: e.name })); }
    `;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      encoding: "utf8",
      env: { PATH: "" },
    });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.stdout.trim().split("\n").at(-1)!)).toEqual({ kind: "ENV", name: "AnalysisError" });
  });

  it("TC-102-04 存在しないファイルの probe は INPUT エラー", async () => {
    const e = await catchError(probe(join(makeTmpDir(), "nothing.mp4")));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-102-05 probe が長さを返す", async () => {
    const info = await probe(FIX.master);
    expect(info.durationSec).toBeCloseTo(10.0, 1);
    expect(Math.abs(info.durationSec - 10.0)).toBeLessThanOrEqual(0.01);
  });

  it("TC-102-06 probe が映像の情報を返す", async () => {
    const { video } = await probe(FIX.master);
    expect(video).toBeDefined();
    expect(video).toMatchObject({ width: 640, height: 360, fps: 30, frames: 300 });
  });

  it("TC-102-07 probe が音声の情報を返す", async () => {
    const { audio } = await probe(FIX.master);
    expect(audio).toEqual({ sampleRate: 48000, channels: 2 });
  });

  it("TC-102-08 音声のない動画は audio が未定義", async () => {
    const out = join(makeTmpDir(), "noaudio.mp4");
    ff(["-i", FIX.master, "-an", "-c:v", "copy", out]);
    const info = await probe(out);
    expect(info.audio).toBeUndefined();
    expect(info.video).toBeDefined();
  });

  it("TC-102-09 映像のない音声は video が未定義", async () => {
    const out = join(makeTmpDir(), "audio.m4a");
    ff(["-i", FIX.master, "-vn", "-c:a", "copy", out]);
    const info = await probe(out);
    expect(info.video).toBeUndefined();
    expect(info.audio).toBeDefined();
  });

  it.each(["a;touch PWNED", "$(touch PWNED)", "`touch PWNED`"])(
    "TC-102-10 ファイル名のシェル特殊文字は解釈されない: %s",
    async (name) => {
      const cwd = makeTmpDir();
      const prev = process.cwd();
      process.chdir(cwd);
      try {
        const e = await catchError(probe(name));
        expect(e.kind).toBe("INPUT");
      } finally {
        process.chdir(prev);
      }
      expect(existsSync(join(cwd, "PWNED"))).toBe(false);
    },
  );

  it("TC-102-11 空白・日本語のファイル名を扱える", async () => {
    const copy = join(makeTmpDir(), "my video 日本語.mp4");
    copyFileSync(FIX.master, copy);
    const info = await probe(copy);
    expect(Math.abs(info.durationSec - 10.0)).toBeLessThanOrEqual(0.01);
  });

  it("TC-102-12 ffmpegVersion がバージョン文字列を返す", async () => {
    const v = await ffmpegVersion();
    expect(v).toMatch(/^\d+\.\d+/);
  });

  it("TC-102-13 timeoutMs を超えたら kill して EXEC エラー", async () => {
    // 他のプロセスと見分けるため、引数に一意の文字列を入れる
    const marker = `cutaway-timeout-${process.pid}-${Date.now()}`;
    const args = [
      "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30",
      "-t", "60", "-metadata", `title=${marker}`, "-f", "null", "-",
    ];
    const t0 = Date.now();
    const e = await catchError(run(args, { timeoutMs: 200 }));
    const elapsed = Date.now() - t0;
    expect(e.kind).toBe("EXEC");
    expect(e.message).toMatch(/timeout/i);
    expect(elapsed).toBeLessThan(3000);
    // プロセスが残っていない (pgrep は該当なしで 1 を返す)
    const pg = spawnSync("pgrep", ["-f", marker]);
    expect(pg.status).toBe(1);
  });
});
