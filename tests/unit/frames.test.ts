import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { extractFrame } from "../../src/analyze/video-compare.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { frameYavg, probeRaw, streamMd5 } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-video.md

let dir: string;
beforeAll(() => {
  dir = makeTmpDir("cutaway-frames-");
});

const yavgOf = (png: string) => frameYavg(png)[0]!.yavg;

const catchError = async (p: Promise<unknown>): Promise<AnalysisError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AnalysisError);
    return e as AnalysisError;
  }
  throw new Error("エラーが投げられなかった");
};

describe("T-103 frame-extraction", () => {
  it("TC-103-01 t=0.5 のフレームは閃光", async () => {
    const out = join(dir, "t05.png");
    await extractFrame(FIX.master, 0.5, out);
    expect(yavgOf(out)).toBeGreaterThanOrEqual(200);
  });

  it("TC-103-02 t=0.4667 は閃光でない", async () => {
    const out = join(dir, "t0467.png");
    await extractFrame(FIX.master, 0.4667, out);
    expect(yavgOf(out)).toBeLessThan(200);
  });

  it("TC-103-03 t=0.5333 は閃光でない", async () => {
    const out = join(dir, "t0533.png");
    await extractFrame(FIX.master, 0.5333, out);
    expect(yavgOf(out)).toBeLessThan(200);
  });

  it("TC-103-04 出力 PNG が 640x360", async () => {
    for (const t of [0, 3.0, 7.5]) {
      const out = join(dir, `size-${t}.png`);
      await extractFrame(FIX.master, t, out);
      const v = probeRaw(out).streams.find((s) => s.codec_type === "video")!;
      expect([v.width, v.height]).toEqual([640, 360]);
    }
  });

  it("TC-103-05 末尾を超える t は最後のフレーム", async () => {
    const a = join(dir, "past-end.png");
    const b = join(dir, "last.png");
    await extractFrame(FIX.master, 99, a);
    await extractFrame(FIX.master, 9.9667, b);
    expect(streamMd5(a, "v")).toBe(streamMd5(b, "v"));
  });

  it("TC-103-06 t<0 は INPUT エラー", async () => {
    const e = await catchError(extractFrame(FIX.master, -1, join(dir, "neg.png")));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-103-07 t=0 は最初のフレーム", async () => {
    const out = join(dir, "t0.png");
    await extractFrame(FIX.master, 0, out);
    expect(existsSync(out)).toBe(true);
    expect(yavgOf(out)).toBeLessThan(200);
  });

  it("TC-103-08 存在しないファイルは INPUT エラー", async () => {
    const e = await catchError(extractFrame(join(dir, "nothing.mp4"), 1, join(dir, "x.png")));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-103-09 出力先ディレクトリを作る", async () => {
    const out = join(dir, "no", "such", "dir", "f.png");
    await extractFrame(FIX.master, 1, out);
    expect(existsSync(out)).toBe(true);
  });

  it("TC-103-10 隣り合うフレームは別の画像", async () => {
    const a = join(dir, "t3000.png");
    const b = join(dir, "t3033.png");
    await extractFrame(FIX.master, 3.0, a);
    await extractFrame(FIX.master, 3.0333, b);
    expect(streamMd5(a, "v")).not.toBe(streamMd5(b, "v"));
  });
});
