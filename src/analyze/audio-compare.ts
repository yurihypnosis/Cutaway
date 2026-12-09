import { AnalysisError, probe, run } from "./ffmpeg.ts";
import type { SilenceInterval } from "./types.ts";

// 無音の true peak (線形 0 = −inf dB) を置き換える有限の下限値。
// −inf のままだと JSON に書けず (null になる)、−inf − (−inf) が NaN になって差を取れない。
export const TRUE_PEAK_FLOOR_DBTP = -150;

const requireAudio = async (file: string) => {
  const info = await probe(file); // ファイルが無ければ INPUT
  if (!info.audio) throw new AnalysisError("INPUT", `音声のストリームがない: ${file}`);
  return info;
};

/**
 * integrated LUFS と true peak (dBTP) を測る (analysis-spec 3.1)。
 *
 * ebur128 の Summary は小数 1 桁なので、差を取ると丸めの誤差が閾値の判定に混ざる
 * (例: 低ビットレート素材の true peak の差は 0.97 だが、Summary どうしだと 1.0 になる)。
 * そのため `metadata=1` で、フレームごとの値 (LUFS は小数 3 桁、true peak は線形で 3 桁) を取り、
 * 最後の値を使う。どちらも入力の先頭からの累積値で、Summary と同じ意味。
 */
export const measureLoudness = async (
  file: string,
): Promise<{ integratedLufs: number; truePeakDbtp: number }> => {
  await requireAudio(file);
  const { stdout } = await run([
    "-hide_banner",
    "-nostats",
    "-i",
    file,
    "-vn",
    "-af",
    "ebur128=peak=true:metadata=1,ametadata=print:file=-",
    "-f",
    "null",
    "-",
  ]);

  let integrated: number | undefined;
  const peaks = new Map<string, number>(); // チャンネルごとの最後の値 (線形)
  for (const line of stdout.split("\n")) {
    const i = line.match(/^lavfi\.r128\.I=(-?[0-9.]+|-?inf)/);
    if (i) integrated = Number(i[1]);
    const p = line.match(/^lavfi\.r128\.true_peaks_(ch\d+)=([0-9.]+)/);
    if (p) peaks.set(p[1]!, Number(p[2]));
  }
  if (integrated === undefined || !Number.isFinite(integrated) || peaks.size === 0) {
    throw new AnalysisError("EXEC", `ebur128 の値を読めない: ${file}`, { stderr: stdout.slice(0, 200) });
  }

  const linearPeak = Math.max(...peaks.values());
  const truePeakDbtp = linearPeak > 0 ? Math.max(20 * Math.log10(linearPeak), TRUE_PEAK_FLOOR_DBTP) : TRUE_PEAK_FLOOR_DBTP;
  return { integratedLufs: integrated, truePeakDbtp };
};

// 無音の定義 (analysis-spec 3.3)。-50dB 未満が 0.3 秒以上続いた区間
export const SILENCE_NOISE_DB = -50;
export const SILENCE_MIN_SEC = 0.3;

/**
 * 無音区間 (秒) を返す (analysis-spec 3.3)。
 * AAC の再エンコードだけで境界が 9〜16 ms ずれる (E2) ので、比べるときは許容幅が要る。
 * 最後まで無音が続くときも `silence_end` は出る (長さの値。実測 E12) が、出なかったときは duration にする。
 */
export const detectSilence = async (file: string): Promise<SilenceInterval[]> => {
  const { durationSec } = await requireAudio(file);
  const { stderr } = await run([
    "-hide_banner",
    "-nostats",
    "-i",
    file,
    "-vn",
    "-af",
    `silencedetect=noise=${SILENCE_NOISE_DB}dB:d=${SILENCE_MIN_SEC}`,
    "-f",
    "null",
    "-",
  ]);

  const intervals: SilenceInterval[] = [];
  let start: number | undefined;
  for (const line of stderr.split("\n")) {
    const s = line.match(/silence_start: (-?[0-9.]+)/);
    if (s) start = Math.max(0, Number(s[1])); // AAC の先頭の遅れで、わずかに負になることがある
    const e = line.match(/silence_end: (-?[0-9.]+)/);
    if (e && start !== undefined) {
      intervals.push({ startSec: start, endSec: Number(e[1]) });
      start = undefined;
    }
  }
  if (start !== undefined) intervals.push({ startSec: start, endSec: durationSec });
  return intervals;
};
