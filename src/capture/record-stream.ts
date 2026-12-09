import type { Page } from "@playwright/test";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { extractWav, remuxCopy } from "../analyze/remux.ts";

// B 方式 (architecture 3、ADR-0003): captureStream() + MediaRecorder で、映像+音声を実時間で録る。
// ページ内の最初の <video> を対象にする (サイト固有の探し方は targets/ に置く予定)。

// 候補のうち最初に MediaRecorder が対応しているものを使う (tests/web/fixtures/player.html の MIME_CANDIDATES と同じ)。
const MIME_CANDIDATES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
const TIMESLICE_MS = 250;
const FIRST_FRAME_TIMEOUT_MS = 2000;

type Recorded = { base64: string; mimeType: string; tracks: { video: number; audio: number } };

/** page.evaluate の中で動く。sec 秒録って、録画を base64 で返す。 */
const recordInPage = async ([sec, mimes, timesliceMs, firstFrameTimeoutMs]: [number, string[], number, number]): Promise<Recorded> => {
  const v = document.querySelector("video");
  if (!v) throw new Error("video 要素が無い");
  if (v.paused) await v.play(); // 止まっていれば再生する (自動再生が拒否されるとここで落ちる)

  // play() が解決した直後に録画を始めると、映像が音声より約 0.1 秒 (3 フレーム) 遅れて録れる (閃光が 0.5 → 0.6 秒。E18)。
  // 再生で新しいフレームが出てから始めると揃う。止まっている動画で待ち続けないよう、上限を付ける。
  await Promise.race([
    new Promise<void>((resolve) => v.requestVideoFrameCallback(() => resolve())),
    new Promise<void>((resolve) => setTimeout(resolve, firstFrameTimeoutMs)),
  ]);

  const stream = (v as HTMLVideoElement & { captureStream(): MediaStream }).captureStream();
  const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  const tracks = { video: stream.getVideoTracks().length, audio: stream.getAudioTracks().length };

  recorder.start(timesliceMs);
  await new Promise((r) => setTimeout(r, sec * 1000));
  recorder.stop();
  await stopped;

  const blob = new Blob(chunks, { type: recorder.mimeType });
  const base64 = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    // mimeType に "," が入る (codecs=vp9,opus) ので、";base64," の後ろを取る (T-201)
    fr.onload = () => resolve(String(fr.result).split(";base64,")[1] ?? "");
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
  return { base64, mimeType: recorder.mimeType, tracks };
};

/**
 * 最初の <video> を `durationSec` 秒録り、`outDir/recording.webm` (duration 付きに詰め直したもの) と
 * `outDir/audio.wav` (音声だけ) を作る。
 */
export const recordStream = async (
  page: Page,
  durationSec: number,
  outDir: string,
): Promise<{ webm: string; wav: string }> => {
  if (!Number.isFinite(durationSec) || durationSec <= 0) throw new Error(`durationSec は正の有限の秒数にする: ${durationSec}`);
  await mkdir(outDir, { recursive: true });

  const rec = await page.evaluate(recordInPage, [durationSec, MIME_CANDIDATES, TIMESLICE_MS, FIRST_FRAME_TIMEOUT_MS] as [number, string[], number, number]);
  if (!rec.base64) throw new Error("録画が空 (MediaRecorder がデータを返さなかった)");
  if (rec.tracks.video === 0) throw new Error("captureStream に映像トラックが無い");

  const raw = join(outDir, "recording.raw.webm");
  const webm = join(outDir, "recording.webm");
  const wav = join(outDir, "audio.wav");
  await writeFile(raw, Buffer.from(rec.base64, "base64"));
  try {
    await remuxCopy(raw, webm);
    await extractWav(webm, wav);
  } finally {
    await rm(raw, { force: true });
  }
  return { webm, wav };
};
