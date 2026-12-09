import { spawnSync } from "node:child_process";

// テスト用の小さな測定。解析本体 (src/analyze/) には依存しない (本体より先にテストを書くため)。
// ffmpeg は結果を stderr に出すものが多いので、stdout と stderr の両方を返す。
const exec = (cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 28 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} exited ${r.status}\n${r.stderr}`);
  return { stdout: r.stdout, stderr: r.stderr };
};

export type ProbeStream = {
  codec_type: "video" | "audio";
  codec_name: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  nb_frames?: string;
  sample_rate?: string;
  channels?: number;
  duration?: string;
};
export type ProbeResult = { streams: ProbeStream[]; format: { duration: string } };

export const probeRaw = (file: string): ProbeResult =>
  JSON.parse(exec("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file]).stdout) as ProbeResult;

/** 映像 ("v") または音声 ("a") ストリームの md5。同じ素材どうしを比べる決定性のテスト用。 */
export const streamMd5 = (file: string, kind: "v" | "a"): string => {
  const { stdout } = exec("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-map", `0:${kind}`, "-f", "md5", "-"]);
  const m = stdout.match(/MD5=([0-9a-f]+)/);
  if (!m) throw new Error(`no md5 for ${file} (${kind}): ${stdout}`);
  return m[1]!;
};

/** 全フレームの pts_time と輝度平均 (YAVG)。 */
export const frameYavg = (file: string): { t: number; yavg: number }[] => {
  const { stdout } = exec("ffmpeg", [
    "-nostdin", "-v", "error", "-i", file,
    "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
    "-an", "-f", "null", "-",
  ]);
  const frames: { t: number; yavg: number }[] = [];
  let t = Number.NaN;
  for (const line of stdout.split("\n")) {
    const pts = line.match(/pts_time:([0-9.]+)/);
    if (pts) t = Number(pts[1]);
    const y = line.match(/lavfi\.signalstats\.YAVG=([0-9.]+)/);
    if (y) frames.push({ t, yavg: Number(y[1]) });
  }
  return frames;
};

/** silencedetect (noise=-50dB, d=0.3) が検出した無音区間 (秒)。 */
export const silenceIntervals = (file: string): { start: number; end: number }[] => {
  const { stderr } = exec("ffmpeg", [
    "-nostdin", "-nostats", "-i", file, "-vn",
    "-af", "silencedetect=noise=-50dB:d=0.3", "-f", "null", "-",
  ]);
  const intervals: { start: number; end: number }[] = [];
  let start: number | undefined;
  for (const line of stderr.split("\n")) {
    const s = line.match(/silence_start: ([0-9.]+)/);
    if (s) start = Number(s[1]);
    const e = line.match(/silence_end: ([0-9.]+)/);
    if (e && start !== undefined) {
      intervals.push({ start, end: Number(e[1]) });
      start = undefined;
    }
  }
  return intervals;
};

/** テスト素材を作る ffmpeg 呼び出し (-y -nostdin 付き)。解析本体には依存しない。 */
export const ff = (args: string[]): void => {
  exec("ffmpeg", ["-nostdin", "-v", "error", "-y", ...args]);
};

/** 時刻 t のフレームを PNG にする (`-ss t−0.5/fps` の規則)。本体の extractFrame に頼らず、入力を用意するための道具。 */
export const framePng = (file: string, t: number, out: string, fps = 30): void => {
  ff(["-ss", String(Math.max(0, t - 0.5 / fps)), "-i", file, "-frames:v", "1", out]);
};
