import { run } from "./ffmpeg.ts";

// 録画 (MediaRecorder の webm) を後処理する ffmpeg 呼び出し。呼び出しは ffmpeg.ts の `run` を通す (CLAUDE.md)。

/** ストリームを再エンコードせずに詰め直す (`-c copy`)。MediaRecorder の webm は duration を持たないので、これで持たせる (E16)。 */
export const remuxCopy = async (input: string, output: string): Promise<void> => {
  await run(["-v", "error", "-y", "-i", input, "-c", "copy", output]);
};

/** 音声だけを 16bit PCM の wav にする。サンプルレート・チャンネルは元のまま。 */
export const extractWav = async (input: string, output: string): Promise<void> => {
  await run(["-v", "error", "-y", "-i", input, "-vn", "-c:a", "pcm_s16le", output]);
};
