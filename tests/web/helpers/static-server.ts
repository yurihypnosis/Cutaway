import { createServer, type Server } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

// player.html と合成素材を同一オリジンで配る小さな HTTP サーバ。
// file:// だと canvas が汚染されうるうえ、シーク (currentTime) には Range 応答が要る。
const ROOT = resolve(import.meta.dirname, "../../..");
const PAGES_DIR = join(ROOT, "tests/web/fixtures");
const MEDIA_DIR = join(ROOT, "fixtures");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".mp4": "video/mp4",
};

// URL のパス → ディスク上のファイル。許可リスト方式 (任意のパスは読ませない)。
const resolveFile = (pathname: string): string | undefined => {
  const name = pathname.replace(/^\//, "");
  if (name === "player.html") return join(PAGES_DIR, name);
  if (/^[a-z_]+\.mp4$/.test(name)) return join(MEDIA_DIR, name);
  return undefined;
};

export type StaticServer = { origin: string; close: () => Promise<void> };

export const startStaticServer = async (port = 0): Promise<StaticServer> => {
  if (!existsSync(join(MEDIA_DIR, "master.mp4"))) {
    throw new Error("fixtures/master.mp4 がありません。先に `pnpm fixtures` を実行してください");
  }
  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const file = resolveFile(url.pathname);
    if (!file || !existsSync(file)) {
      res.writeHead(404).end("not found");
      return;
    }
    const size = statSync(file).size;
    const type = MIME[extname(file)] ?? "application/octet-stream";
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, {
        "Content-Type": type,
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": end - start + 1,
      });
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    res.writeHead(200, { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": size });
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  const addr = server.address();
  if (addr === null || typeof addr === "string") throw new Error("サーバのポートを取得できません");
  return {
    origin: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((ok) => server.close(() => ok())),
  };
};
