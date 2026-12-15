// One-time sampling of the public Portfolio/1.jpg photo. Only the grid is published.
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
const photo = process.argv[2]
if (!photo) throw Error('Pass the local path of the portfolio portrait')
// Coordinates on a 350px-wide reference, tracing hair, ears, collar and shoulders.
const outline = [
  [140, 224],
  [168, 205],
  [190, 199],
  [195, 186],
  [195, 166],
  [189, 163],
  [186, 136],
  [189, 133],
  [182, 104],
  [178, 85],
  [183, 74],
  [192, 67],
  [192, 62],
  [205, 53],
  [212, 47],
  [230, 42],
  [244, 43],
  [258, 48],
  [271, 55],
  [281, 65],
  [287, 84],
  [283, 103],
  [284, 130],
  [288, 133],
  [284, 153],
  [277, 161],
  [275, 180],
  [283, 200],
  [312, 207],
  [330, 218],
  [330, 230],
  [140, 230],
]
function inside(x, y) {
  let hit = false
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = outline[i],
      [c, d] = outline[(i + 1) % outline.length]
    if (b > y != d > y && x < a + ((c - a) * (y - b)) / (d - b)) hit = !hit
  }
  return hit
}
const side = 180,
  left = 143,
  top = 32
const scale = (await sharp(photo).metadata()).width / 350
const size = Math.round(side * scale)
const gray = await sharp(photo)
  .extract({ left: Math.round(left * scale), top: Math.round(top * scale), width: size, height: size })
  .resize(40, 40)
  .sharpen({ sigma: 1, m1: 1, m2: 1.5 })
  .greyscale()
  .raw()
  .toBuffer()
const pixels = Array.from(gray, (v, i) => {
  const x = left + (((i % 40) + 0.5) * side) / 40,
    y = top + ((Math.floor(i / 40) + 0.5) * side) / 40
  return inside(x, y) ? 1 + [29, 50, 80, 125, 173, 216].filter((t) => v >= t).length : 0
})
const rows = pixels.join('').match(/.{40}/g)
await writeFile(new URL('portrait.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
