import { startStaticServer } from "../tests/web/helpers/static-server.ts";

// 自前プレーヤー (tests/web/fixtures/player.html) と合成素材 (fixtures/) を、固定ポートで配る。
// scenarios/ の web サンプル (`http://127.0.0.1:8123/player.html?src=master.mp4`) を `pnpm run:scenario` で動かすときに、別の端末で起動しておく。
const port = Number(process.env.PORT ?? 8123);
const server = await startStaticServer(port);
process.stderr.write(`serving ${server.origin}/player.html (Ctrl-C で止める)\n`);
