import { execFile } from "node:child_process";
import { existsSync } from "node:fs";

// ffmpeg / ffprobe の呼び出しはここに集約する。引数は配列で渡し、シェルを通さない (CLAUDE.md)。
// エラーは 3 種類 (analysis-spec 6): ENV (ffmpeg が無い) / INPUT (ファイル・ストリームが無い) / EXEC (非 0 終了)。

export type AnalysisErrorKind = "ENV" | "INPUT" | "EXEC";

export class AnalysisError extends Error {
  kind: AnalysisErrorKind;
  args?: string[];
  exitCode?: number;
  stderr?: string;

  constructor(
    kind: AnalysisErrorKind,
    message: string,
    detail: { args?: string[]; exitCode?: number; stderr?: string; cause?: unknown } = {},
  ) {
    super(message, detail.cause === undefined ? undefined : { cause: detail.cause });
    this.name = "AnalysisError";
    this.kind = kind;
    if (detail.args !== undefined) this.args = detail.args;
    if (detail.exitCode !== undefined) this.exitCode = detail.exitCode;
    if (detail.stderr !== undefined) this.stderr = detail.stderr;
  }
}

export type MediaInfo = {
  durationSec: number;
  video?: { width: number; height: number; fps: number; frames?: number };
  audio?: { sampleRate: number; channels: number };
};

type ExecResult = { stdout: string; stderr: string };
type ExecRawResult = { stdout: Buffer; stderr: string };
type ExecFailure = Error & {
  code?: string | number;
  killed?: boolean;
  signal?: string | null;
  stdout?: string;
  stderr?: string;
};

// ffmpeg の stderr や signalstats の出力は大きくなるので、既定の 1MiB より増やす
const MAX_BUFFER = 1 << 28;

// stdout はバイナリ (PCM など) のことがあるので、Buffer のまま受け取る。stderr は常に文字列にする。
const execRaw = (cmd: string, args: string[], timeoutMs?: number): Promise<ExecRawResult> =>
  new Promise((resolve, reject) => {
    const child = execFile(
      cmd,
      args,
      {
        encoding: "buffer",
        maxBuffer: MAX_BUFFER,
        windowsHide: true,
        ...(timeoutMs === undefined ? {} : { timeout: timeoutMs, killSignal: "SIGKILL" as const }),
      },
      (err, stdoutBuf, stderrBuf) => {
        const stdout = stdoutBuf;
        const stderr = stderrBuf.toString("utf8");
        if (!err) return resolve({ stdout, stderr });
        const e = err as ExecFailure;
        if (e.code === "ENOENT") {
          return reject(
            new AnalysisError("ENV", `${cmd} が見つからない。PATH を確認する`, { args, cause: err }),
          );
        }
        if (e.killed && timeoutMs !== undefined) {
          return reject(
            new AnalysisError("EXEC", `${cmd} が timeout (${timeoutMs}ms) で打ち切られた`, {
              args,
              stderr,
              cause: err,
            }),
          );
        }
        const exitCode = typeof e.code === "number" ? e.code : undefined;
        reject(
          new AnalysisError("EXEC", `${cmd} が失敗した (${e.code ?? e.signal ?? "unknown"})`, {
            args,
            stderr,
            cause: err,
            ...(exitCode === undefined ? {} : { exitCode }),
          }),
        );
      },
    );
    child.stdin?.end();
  });

const exec = async (cmd: string, args: string[], timeoutMs?: number): Promise<ExecResult> => {
  const r = await execRaw(cmd, args, timeoutMs);
  return { stdout: r.stdout.toString("utf8"), stderr: r.stderr };
};

// 呼び出し側が渡した引数だけを記録する (内部で足した -nostdin は含めない)
const withCallerArgs = (e: unknown, args: string[]): never => {
  if (e instanceof AnalysisError && e.args) e.args = args;
  throw e;
};

/**
 * ffmpeg を実行する。終了コードが 0 以外なら AnalysisError (EXEC)。stdin は使わない。
 * `bin` は ffmpeg の実行ファイル (既定は PATH の `ffmpeg`)。libvmaf 対応の ffmpeg-full (keg-only) を呼ぶときだけ指定する (T-304)。
 */
export const run = (args: string[], opts: { timeoutMs?: number; bin?: string } = {}): Promise<ExecResult> =>
  exec(opts.bin ?? "ffmpeg", ["-nostdin", ...args], opts.timeoutMs).catch((e: unknown) => withCallerArgs(e, args));

/** `run` と同じだが、stdout を Buffer のまま返す (`-f f32le -` で PCM を受け取るとき用)。 */
export const runBinary = (args: string[], opts: { timeoutMs?: number } = {}): Promise<ExecRawResult> =>
  execRaw("ffmpeg", ["-nostdin", ...args], opts.timeoutMs).catch((e: unknown) => withCallerArgs(e, args));

type ProbeStream = {
  codec_type?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  nb_frames?: string;
  sample_rate?: string;
  channels?: number;
};

const parseFps = (rate: string | undefined): number => {
  const [n, d] = (rate ?? "").split("/").map(Number);
  return n !== undefined && d !== undefined && d > 0 ? n / d : Number.NaN;
};

/** ファイルの長さ (コンテナの値) と、映像・音声の情報を返す。 */
export const probe = async (file: string): Promise<MediaInfo> => {
  if (!existsSync(file)) throw new AnalysisError("INPUT", `ファイルが無い: ${file}`);
  let out: ExecResult;
  try {
    // `-i` を付け、"-" で始まるファイル名がオプションと解釈されないようにする
    out = await exec("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", "-i", file]);
  } catch (e) {
    if (e instanceof AnalysisError && e.kind === "EXEC") {
      throw new AnalysisError("INPUT", `読めないファイル: ${file}`, {
        ...(e.args ? { args: e.args } : {}),
        ...(e.exitCode === undefined ? {} : { exitCode: e.exitCode }),
        ...(e.stderr === undefined ? {} : { stderr: e.stderr }),
        cause: e,
      });
    }
    throw e;
  }
  const json = JSON.parse(out.stdout) as { streams?: ProbeStream[]; format?: { duration?: string } };
  const streams = json.streams ?? [];
  const v = streams.find((s) => s.codec_type === "video");
  const a = streams.find((s) => s.codec_type === "audio");
  if (!v && !a) throw new AnalysisError("INPUT", `映像も音声もない: ${file}`);

  // webm (VP9) ではストリームの duration と nb_frames が N/A になるので、長さは format の値を使う。
  // 静止画 (PNG) には長さが無いので 0 にする。
  const duration = Number(json.format?.duration);
  const info: MediaInfo = { durationSec: Number.isFinite(duration) ? duration : 0 };
  if (v) {
    const frames = Number(v.nb_frames);
    info.video = {
      width: v.width ?? 0,
      height: v.height ?? 0,
      fps: parseFps(v.r_frame_rate),
      ...(Number.isInteger(frames) && v.nb_frames !== undefined ? { frames } : {}),
    };
  }
  if (a) info.audio = { sampleRate: Number(a.sample_rate), channels: a.channels ?? 0 };
  return info;
};

/** `ffmpeg -version` の 1 行目から、バージョン文字列 (例 "8.0.1") を返す。 */
export const ffmpegVersion = async (): Promise<string> => {
  const { stdout } = await run(["-version"]);
  const m = stdout.match(/^ffmpeg version (\S+)/m);
  if (!m) throw new AnalysisError("EXEC", `ffmpeg のバージョンを読めない: ${stdout.slice(0, 80)}`);
  return m[1]!;
};
