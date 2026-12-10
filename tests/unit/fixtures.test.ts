import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { FIX, FIXTURE_NAMES, FIXTURES_DIR, MAKE_FIXTURES, fixturePath, makeTmpDir } from "./helpers/fixtures.ts";
import { frameYavg, probeRaw, silenceIntervals, streamMd5 } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-foundation.md
// 素材は globalSetup (helpers/global-setup.ts) が 1 回だけ生成する。
const generate = (dir: string) => execFileSync("bash", [MAKE_FIXTURES, dir], { stdio: "pipe" });

describe("T-101 fixtures", () => {
  // 2 回目の生成先。TC-101-06 と TC-101-09 で共有する (生成に時間がかかるため)
  const second = makeTmpDir("cutaway-fixtures-");
  const before: Record<string, { v: string; a: string }> = {};

  beforeAll(() => {
    generate(second);
    for (const n of FIXTURE_NAMES) {
      before[n] = { v: streamMd5(fixturePath(n, second), "v"), a: streamMd5(fixturePath(n, second), "a") };
    }
  });

  it("TC-101-01 6 ファイルができる", () => {
    const names = readdirSync(FIXTURES_DIR).filter((n) => n.endsWith(".mp4")).sort();
    expect(names).toEqual(FIXTURE_NAMES.map((n) => `${n}.mp4`).sort());
  });

  it("TC-101-02 master の映像が 640x360・30fps・300 フレーム・10.0 秒", () => {
    const v = probeRaw(FIX.master).streams.find((s) => s.codec_type === "video")!;
    expect(v.codec_name).toBe("h264");
    expect([v.width, v.height]).toEqual([640, 360]);
    expect(v.r_frame_rate).toBe("30/1");
    expect(v.nb_frames).toBe("300");
    expect(Math.abs(Number(v.duration) - 10)).toBeLessThanOrEqual(0.01);
  });

  it("TC-101-03 master の音声が AAC・48kHz・ステレオ・10.0 秒", () => {
    const a = probeRaw(FIX.master).streams.find((s) => s.codec_type === "audio")!;
    expect(a.codec_name).toBe("aac");
    expect(a.sample_rate).toBe("48000");
    expect(a.channels).toBe(2);
    expect(Math.abs(Number(a.duration) - 10)).toBeLessThanOrEqual(0.01);
  });

  it("TC-101-04 master の閃光が 1 フレームだけで pts=0.5", () => {
    const frames = frameYavg(FIX.master);
    const flash = frames.filter((f) => f.yavg >= 200);
    expect(flash).toHaveLength(1);
    expect(flash[0]!.t).toBeCloseTo(0.5, 3);
    // 通常フレームは 122.8〜125.5 (実測 E7)
    const normal = frames.filter((f) => f.yavg < 200).map((f) => f.yavg);
    expect(Math.min(...normal)).toBeGreaterThan(120);
    expect(Math.max(...normal)).toBeLessThan(128);
  });

  it("TC-101-05 master の無音が 6.0〜7.0 秒の 1 区間", () => {
    const s = silenceIntervals(FIX.master);
    expect(s).toHaveLength(1);
    expect(Math.abs(s[0]!.start - 6.0)).toBeLessThanOrEqual(0.05);
    expect(Math.abs(s[0]!.end - 7.0)).toBeLessThanOrEqual(0.05);
  });

  it("TC-101-06 2 回生成して映像・音声ストリームの md5 が一致", () => {
    expect(before.master!.v).toBe(streamMd5(FIX.master, "v"));
    expect(before.master!.a).toBe(streamMd5(FIX.master, "a"));
  });

  it.each([
    ["mut_b_gain", FIX.mutB],
    ["mut_c_delay", FIX.mutC],
  ])("TC-101-07 %s の映像が master と同一 (映像はコピー)", (_name, file) => {
    expect(streamMd5(file, "v")).toBe(streamMd5(FIX.master, "v"));
  });

  it("TC-101-08 mut_a の音声が master と同一", () => {
    expect(streamMd5(FIX.mutA, "a")).toBe(streamMd5(FIX.master, "a"));
  });

  it("TC-101-09 既存の fixtures/ があっても再実行でき結果が同じ", () => {
    // beforeAll で 1 回生成済みの second に、もう一度生成する
    expect(existsSync(join(second, "master.mp4"))).toBe(true);
    generate(second);
    for (const n of FIXTURE_NAMES) {
      expect(streamMd5(fixturePath(n, second), "v"), `${n} video`).toBe(before[n]!.v);
      expect(streamMd5(fixturePath(n, second), "a"), `${n} audio`).toBe(before[n]!.a);
    }
  });
});
