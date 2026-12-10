// 相互相関のプロトタイプ (実測ログ E9)。T-108 の `estimateOffset` / `decodePcm` の元になった実測用コード。
// 本体の実装 (src/analyze/align.ts) は TypeScript で書き直す。ここは「何を測って E9 の数値が出たか」の記録。
//
// 使い方 (fixtures/ の中で実行する。master.mp4 を基準に、各素材のオフセットと相関を出す):
//   cd fixtures && node ../docs/03-research/prototypes/xcorr-prototype.mjs
// 期待される出力 (2026-12-09、ffmpeg 8.0.1): mut_c_delay が {"offsetMs":80,"corr":0.9993}、mut_d_lowbr が corr 0.9573 (9.1 では 0.9792。E22)。
// 符号: 正のオフセット = 対象が基準より遅れている。
import { spawnSync } from "node:child_process";
const SR = 8000, MAXLAG_MS = 500;
const pcm = (f) => {
  const r = spawnSync("ffmpeg", ["-v","error","-i",f,"-vn","-ac","1","-ar",String(SR),"-f","f32le","-"], { maxBuffer: 1<<28 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const b = r.stdout; return new Float32Array(b.buffer, b.byteOffset, b.byteLength/4);
};
const ref = pcm("master.mp4");
const maxLag = SR*MAXLAG_MS/1000;
function best(tgt){
  let bestLag=0, bestR=-2;
  const N=Math.min(ref.length,tgt.length);
  for(let lag=-maxLag; lag<=maxLag; lag++){
    // tgt[n] ~ ref[n-lag]
    let sxy=0,sxx=0,syy=0;
    const s=Math.max(0,lag), e=Math.min(N, N+lag);
    for(let n=s;n<e;n++){ const x=tgt[n], y=ref[n-lag]; sxy+=x*y; sxx+=x*x; syy+=y*y; }
    const r=sxy/Math.sqrt(sxx*syy+1e-30);
    if(r>bestR){bestR=r;bestLag=lag;}
  }
  return {offsetMs:+(bestLag*1000/SR).toFixed(3), corr:+bestR.toFixed(4)};
}
for (const f of ["master","clean","mut_b_gain","mut_c_delay","mut_d_lowbr"]) {
  const t0=Date.now(); const r=best(pcm(f+".mp4")); console.log(f.padEnd(12), JSON.stringify(r), (Date.now()-t0)+"ms");
}
