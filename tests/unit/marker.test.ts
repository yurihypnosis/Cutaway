import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { findMarker } from "../../src/analyze/align.ts";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-compare.md

const FRAME_SEC = 1 / 30;
const WHITE = (enable: string) => `drawbox=x=0:y=0:w=iw:h=ih:color=white@1:t=fill:enable='${enable}'`;
const SRC = "testsrc2=size=640x360:rate=30:duration=10";
const ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-an"];

let dir: string;
let noFlash: string;
let twoFlashes: string;

beforeAll(() => {
  dir = makeTmpDir("cutaway-marker-");
  noFlash = join(dir, "noflash.mp4");
  ff(["-f", "lavfi", "-i", SRC, ...ENC, noFlash]);
  twoFlashes = join(dir, "twoflashes.mp4");
  ff(["-f", "lavfi", "-i", SRC, "-vf", `${WHITE("between(t,0.5,0.5333)")},${WHITE("between(t,5.0,5.0333)")}`, ...ENC, twoFlashes]);
});

const catchError = async (p: Promise<unknown>): Promise<AnalysisError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AnalysisError);
    return e as AnalysisError;
  }
  throw new Error("エラーが投げられなかった");
};

describe("T-111 flash-marker", () => {
  it("TC-111-01 master のマーカーは 0.5 秒", async () => {
    const t = await findMarker(FIX.master);
    expect(t).not.toBeNull();
    expect(Math.abs(t! - 0.5)).toBeLessThanOrEqual(FRAME_SEC + 1e-6);
  });

  it.each([["mutB"], ["mutC"], ["mutD"]] as const)("TC-111-02 %s でも 0.5 秒", async (name) => {
    const t = await findMarker(FIX[name]);
    expect(t).not.toBeNull();
    expect(Math.abs(t! - 0.5)).toBeLessThanOrEqual(FRAME_SEC + 1e-6);
  });

  it("TC-111-03 閃光がなければ null", async () => {
    expect(await findMarker(noFlash)).toBeNull();
  });

  it("TC-111-04 yavgMin を変えられる", async () => {
    // 通常フレームの YAVG は 122.8〜125.5、閃光は 235
    expect(await findMarker(FIX.master, { yavgMin: 100 })).toBe(0);
    expect(await findMarker(FIX.master, { yavgMin: 250 })).toBeNull();
  });

  it("TC-111-05 閃光が複数あれば最初のもの", async () => {
    const t = await findMarker(twoFlashes);
    expect(t).not.toBeNull();
    expect(Math.abs(t! - 0.5)).toBeLessThanOrEqual(FRAME_SEC + 1e-6);
  });

  it("TC-111-06 映像がなければ INPUT エラー", async () => {
    const audio = join(dir, "audio.m4a");
    ff(["-i", FIX.master, "-vn", "-c:a", "copy", audio]);
    const e = await catchError(findMarker(audio));
    expect(e.kind).toBe("INPUT");
  });
});
