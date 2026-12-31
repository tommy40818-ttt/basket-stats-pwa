// バスケットボールのアイコンPNGを作る(npm run icons)
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

/** PNGの1区画を作る */
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** 位置(-1〜1)の色を返す。紺の背景にオレンジのボールと縫い目 */
function color(x, y) {
  const r = Math.hypot(x, y), w = 0.022
  if (r > 0.74) return [24, 34, 56]
  const seam = Math.abs(x) < w || Math.abs(y) < w || r > 0.7 ||
    Math.abs(Math.hypot(x - 0.95, y) - 0.62) < w || Math.abs(Math.hypot(x + 0.95, y) - 0.62) < w
  return seam ? [58, 28, 12] : [238, 122, 44]
}

/** 1画素を4×4点の平均でなめらかに描く */
function png(n) {
  const raw = Buffer.alloc(n * (n * 3 + 1))
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const sum = [0, 0, 0]
    for (let a = 0; a < 16; a++) {
      const c = color(((i + (a % 4 + .5) / 4) / n) * 2 - 1, ((j + ((a >> 2) + .5) / 4) / n) * 2 - 1)
      c.forEach((v, k) => { sum[k] += v })
    }
    sum.forEach((v, k) => { raw[j * (n * 3 + 1) + 1 + i * 3 + k] = Math.round(v / 16) })
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
for (const n of [180, 192, 512]) writeFileSync(new URL(`../public/icon-${n}.png`, import.meta.url), png(n))
