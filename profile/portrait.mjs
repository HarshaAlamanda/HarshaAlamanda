// One-time sampling of the GitHub avatar at https://avatars.githubusercontent.com/u/179370451?v=4. Only the grid is published.
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'
const photo = process.argv[2]
if (!photo) throw Error('Pass the local path of the GitHub avatar')
// Coordinates on a 460px-wide reference, tracing hair, ears, collar and shoulders.
const outline = [
  [195, 340],
  [193, 298],
  [165, 302],
  [125, 300],
  [110, 287],
  [108, 269],
  [115, 248],
  [103, 230],
  [106, 224],
  [93, 220],
  [92, 212],
  [106, 185],
  [100, 161],
  [109, 128],
  [82, 118],
  [71, 104],
  [78, 75],
  [85, 56],
  [110, 46],
  [140, 25],
  [174, 19],
  [190, 12],
  [207, 17],
  [227, 14],
  [253, 34],
  [277, 38],
  [297, 55],
  [312, 91],
  [321, 135],
  [325, 168],
  [321, 190],
  [340, 205],
  [361, 229],
  [379, 237],
  [379, 340],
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
const side = 332,
  left = 40,
  top = 0
const scale = (await sharp(photo).metadata()).width / 460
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
  return inside(x, y) ? 1 + [41, 63, 94, 134, 180, 221].filter((t) => v >= t).length : 0
})
const rows = pixels.join('').match(/.{40}/g)
await writeFile(new URL('portrait.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
