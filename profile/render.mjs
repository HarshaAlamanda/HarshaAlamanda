import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import subsetFont from 'subset-font'
import * as icons from 'simple-icons'

const path = (name) => new URL(name, import.meta.url)
const json = async (name) => JSON.parse(await readFile(path(name)))
const cfg = await json('config.json')
const portrait = await json('portrait.json')
const data = await json('data/github.json').catch((e) => {
  if (e.code !== 'ENOENT') throw e
  console.log('No snapshot. Retaining previously generated activity cards.')
})
const font = await readFile(
  path('../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2'),
)
const cardDir = 'cards/navy'
await mkdir(path(cardDir), { recursive: true })
const themes = {
  dark: {
    bg: '#091833',
    panel: ['#061022', '#0B2045', '#081832'],
    border: '#1C3B69',
    fg: '#F0F7FF',
    muted: '#A3BDDE',
    tile: '#0B1A34',
    accent: '#69B7FF',
    ink: ['#2563EB', '#3696FF', '#75CCFF'],
    q: ['#122B50', '#12448D', '#185DCB', '#2D88FF', '#80D0FF'],
    face: ['#122B50', '#163E79', '#134EA5', '#175CCD', '#2079ED', '#3199FF', '#69BFFF', '#B2E5FF'],
  },
  light: {
    bg: '#F4F9FF',
    panel: ['#F8FBFF', '#E4EFFF', '#F2F8FF'],
    border: '#BBD3F3',
    fg: '#081D40',
    muted: '#445F82',
    tile: '#F6FAFF',
    accent: '#104FB4',
    ink: ['#071C4D', '#0B409F', '#146CE2'],
    q: ['#D6E5F9', '#94C5FF', '#448EF2', '#134EBA', '#071F56'],
    face: ['#D6E5F9', '#061C4A', '#0B327A', '#104CB2', '#1465D9', '#3D8BEE', '#78B6FF', '#AFD7FF'],
  },
}

// Share one gradient across the entire grid so adjacent pixels continue the same ramp.
function gradient(id, colors, coords) {
  const stops = colors.map((color, i) =>
    `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`
  ).join('')
  return `<linearGradient id="${id}" ${coords}>${stops}</linearGradient>`
}
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
const box = (x, y, w, h, fill, r = 3, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}"/>`
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const anim = (s, d = 0, type = 'rise') =>
  `<g class="${type}" style="animation-delay:${Math.round(d)}ms">${s}</g>`
const css = `
text{font:600 20px JB,monospace;font-variant-ligatures:none}
g.noise{opacity:0}
@media(prefers-reduced-motion:no-preference){
g[class]{transform-box:fill-box;transform-origin:center;animation:rise 12s ease-in-out infinite both}
g.flip{animation-name:flip}g.drop{animation-name:drop}g.pop{animation-name:pop}
g.draw{animation-name:draw;transform-origin:top}g.spark{animation-name:spark}g.noise{animation-name:noise}
}
@keyframes rise{0%,97%,100%{opacity:0;transform:translateY(9px)}4%,94%{opacity:1;transform:none}}
@keyframes flip{0%,97%,100%{opacity:0;transform:perspective(480px) rotateY(90deg)}5%,94%{opacity:1;transform:none}}
@keyframes drop{0%,97%,100%{opacity:0;transform:translateY(-35px)}3%,94%{opacity:1;transform:none}}
@keyframes pop{0%,97%,100%{opacity:0;transform:scale(.35)}3%,94%{opacity:1;transform:none}}
@keyframes draw{0%,97%,100%{transform:scaleY(0)}12%,94%{transform:none}}
@keyframes noise{0%,99%,100%{opacity:.75}12%,94%{opacity:0}}
@keyframes spark{0%,97%,100%{opacity:0}3%,10%,17%,94%{opacity:1;filter:brightness(1)}13%{opacity:1;filter:brightness(1.6)}}`
// GitHub displays SVGs as images. The timed highlights stay hidden with reduced motion.
const motionCss = `
g.glow,g.sheen{opacity:0}
@media(prefers-reduced-motion:no-preference){
  g.lift{animation-name:lift}
  g.floatCard{animation-name:floatCard}
  g.glow{animation-name:glow}
  g.sheen{animation-name:sheen}
  g.nudge{animation-name:nudge}
  g.zoom{animation-name:zoom}
  g.glint{animation-name:glint}
}
@keyframes lift{
  0%,19%,33%,100%{transform:none}
  26%{transform:translateY(-6px) scale(1.038)}
}
@keyframes floatCard{
  0%,19%,35%,100%{transform:none}
  26%,28%{transform:translateY(-4px) scale(1.009)}
}
@keyframes glow{
  0%,19%,35%,100%{opacity:0}
  26%,28%{opacity:1}
}
@keyframes sheen{
  0%,19%{opacity:0;transform:translateX(0)}
  23%,31%{opacity:1}
  35%,100%{opacity:0;transform:translateX(var(--travel))}
}
@keyframes nudge{
  0%,20%,34%,100%{transform:none}
  27%{transform:translate(5px,-5px)}
}
@keyframes zoom{
  0%,20%,34%,100%{transform:none}
  27%{transform:scale(1.12)}
}
@keyframes glint{
  0%,54%,62%,100%{filter:brightness(1)}
  58%{filter:brightness(1.55)}
}`
const fonts = new Map()
const rows = []
for (const [theme, p] of Object.entries(themes)) {
  const { bg, border, fg, muted, tile, q } = p
  const dark = theme === 'dark'
  const { accent, ink, panel } = p
  const label = (x, y, str, size = 20, color = fg, align = 'start') =>
    `<text x="${x}" y="${y}" fill="${color}" text-anchor="${align}" style="font-size:${size}px">${esc(str)}</text>`
  const title = (str, cmd = '', x = 40) =>
    box(x, 30, 12, 12, accent, 2) +
    label(x + 23, 43, str, 21) +
    label(x + 38 + str.length * 13, 43, cmd, 17, muted)
  function highlight(x, y, w, h, radius, delay) {
    const edge = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}"`
    return anim(
      `${edge} fill="${ink[1]}" fill-opacity=".10" stroke="${accent}" stroke-width="2.5"/>` +
      `${edge} fill="none" stroke="${accent}" stroke-width="7" stroke-opacity=".15"/>`,
      delay, 'glow',
    )
  }
  async function card(id, w, h, body, alt, link, delay = 0) {
    const motion = link || id === 'stack' || id.startsWith('github-avatar-')
    if (motion) id += '-motion'
    if (dark) rows.push({ id, w, alt, link })
    if (body === null) return
    const chars = [
      ...new Set([...body.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map((m) => m[1]).join('') + '&<>'),
    ]
      .sort()
      .join('')
    if (!fonts.has(chars))
      fonts.set(chars, (await subsetFont(font, chars, { targetFormat: 'woff2' })).toString('base64'))
    const style = `@font-face{font-family:JB;src:url(data:font/woff2;base64,${fonts.get(chars)}) format("woff2");font-weight:600}${css}${motion ? motionCss : ''}`
    // Move the panel and its contents together while the link target stays fixed.
    let panelMarkup = box(1, 1, w - 2, h - 2, 'url(#panel)', 18, border) + body
    if (link) {
      const band = `<g class="sheen" style="animation-delay:${delay}ms;--travel:${w * 1.68}px">` +
        `<g transform="skewX(-16)">` + box(-w * 0.5, 0, w * 0.46, h, 'url(#shine)', 0) + '</g></g>'
      panelMarkup = anim(
        box(6, 8, w - 12, h - 10, 'url(#panel)', 16, border) +
        highlight(7, 9, w - 14, h - 12, 15, delay) +
        `<g clip-path="url(#inside)">${band}</g>` + body,
        delay, 'floatCard',
      )
    }
    const defs = [
      link ? `<clipPath id="inside">${box(6, 8, w - 12, h - 10, 'white', 16)}</clipPath>
        <linearGradient id="shine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop stop-color="${accent}" stop-opacity="0"/>
          <stop offset=".5" stop-color="${accent}" stop-opacity=".15"/>
          <stop offset="1" stop-color="${accent}" stop-opacity="0"/>
        </linearGradient>` : '',
      gradient('panel', panel, 'x1="0%" y1="0%" x2="100%" y2="75%"'),
      body.includes('url(#name)') ?
        gradient('name', ink, 'gradientUnits="userSpaceOnUse" x1="505" y1="222" x2="1160" y2="56"') : '',
      body.includes('url(#progress)') ?
        gradient('progress', ink, 'gradientUnits="userSpaceOnUse" x1="363" y1="0" x2="948" y2="0"') : '',
    ].join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>${esc(alt)}</title><defs>${defs}</defs><style>${style}</style>${panelMarkup}</svg>\n`
    await writeFile(path(`${cardDir}/${id}-${theme}.svg`), svg)
  }
  const glyphs = {
    H: [17, 17, 17, 31, 17, 17, 17],
    A: [14, 17, 17, 31, 17, 17, 17],
    R: [30, 17, 17, 30, 20, 18, 17],
    S: [15, 16, 16, 14, 1, 1, 30],
  }
  const pixels = portrait
    .map((row, y) =>
      [...row]
        .map((v, x) => box(Math.floor(46 + 9.2 * x), Math.floor(27 + 9.2 * y), 8, 8, p.face[v], 1.6))
        .join(''),
    )
    .join('')
  const letters = [...cfg.shortName].map((l) => glyphs[l])
  const cols = letters.length * 6 + 3,
    step = Math.floor(770 / cols),
    left = Math.round(854 - (cols * step) / 2)
  let grid = '',
    noise = '',
    name = ''
  for (let x = 0; x < cols; x++) {
    let column = ''
    for (let y = 0; y < 11; y++) {
      const square = (c) => box(left + x * step, 41 + y * step, step - 2, step - 2, c, 3)
      grid += square(q[0])
      const seed = (x * 155 + y * 97 + x * y * 53 + 11) % 47
      if (seed < 19) noise += square(q[1 + (seed % 3)])
      const i = x - 2
      if (i >= 0 && i % 6 < 5 && letters[Math.floor(i / 6)]?.[y - 2] & (16 >> i % 6))
        column += square('url(#name)')
    }
    if (column) name += anim(anim(column, x * 40, 'glint'), 300 + x * 32, 'spark')
  }
  await card(
    'github-avatar-' + createHash('sha256').update(JSON.stringify(portrait)).digest('hex').slice(0, 10),
    1280,
    420,
    pixels +
      grid +
      anim(noise, 0, 'noise') +
      name +
      label(left, 310, cfg.role, 27) +
      box(left, 341, 11, 11, accent, 2) +
      label(left + 22, 354, cfg.name, 21, muted),
    cfg.name + ' | ' + cfg.role,
  )
  const log = cfg.about
    .map(([when, message], i) => {
      const y = 100 + 48 * i,
        hash = createHash('sha1').update(message).digest('hex').slice(0, 7)
      return anim(
        box(51, y - 14, 16, 16, accent, 3) +
          (i ? '' : box(54, y - 11, 10, 10, bg, 1)) +
          label(92, y, hash, 18, muted) +
          (i ? '' : label(187, y, '(HEAD -> main)', 18, accent)) +
          label(i ? 187 : 352, y, message, 20) +
          label(1232, y, when, 17, muted, 'end'),
        i * 210,
      )
    })
    .join('')
  await card(
    'about',
    1280,
    145 + (cfg.about.length - 1) * 48,
    title('about', 'git log --graph') +
      anim(box(58, 85, 3, (cfg.about.length - 1) * 48 + 10, accent), 0, 'draw') +
      log,
    cfg.about.map(([date, msg]) => msg + ' (' + date + ')').join('. '),
  )
  function icon(key, x, y, w, color) {
    const brand = icons['si' + key]
    const logo =
      key === 'Linkedin'
        ? '<circle cx="5" cy="5" r="2.3"/><path d="M3 9h4v12H3zM10 9h4v1.6C16 7.3 22 8 22 14v7h-4v-6c0-3.6-4-3.6-4 0v6h-4z"/>'
        : key === 'Email'
          ? '<path d="M2 4h20v16H2zM2 5l10 8L22 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
          : `<path d="${brand.path}"/>`
    const colorMap = dark
      ? {
          Express: fg,
          Pandas: '#b49aff',
          Opencv: '#68bf68',
          Sqlite: '#57b4e6',
          Python: '#519bd5',
          Nodedotjs: '#74bc56',
          Terraform: '#a98bff',
        }
      : { Javascript: fg, React: '#147d9b', Scikitlearn: '#bf6215', Nodedotjs: '#407c2a' }
    const fill = color || colorMap[key] || '#' + brand.hex
    return `<g transform="translate(${x} ${y}) scale(${w / 24})" fill="${fill}" color="${fill}">${logo}</g>`
  }
  await card(
    'stack',
    1280,
    372,
    title('stack', 'ls ~/stack | wc -l   ' + cfg.stack.length) +
      cfg.stack
        .map(([name, key], i) => {
          const x = 58 + (i % 8) * 147,
            y = 74 + Math.floor(i / 8) * 145
          const delay = i * 425
          const content = box(x, y, 135, 133, tile, 14, border) +
            highlight(x, y, 135, 133, 14, delay) +
            icon(key, x + 44, y + 25, 47) +
            label(x + 67, y + 109, name, name.length > 10 ? 16 : 18, fg, 'middle')
          return anim(anim(content, delay, 'lift'), i * 90, 'flip')
        })
        .join(''),
    'Tech stack | ' + cfg.stack.map((t) => t[0]).join(', '),
  )

  function stats() {
    const values = [data.commits, data.prs, data.issues, data.stars, data.repos]
    const names = ['commits', 'PRs', 'issues', 'stars', 'repos']
    const max = Math.log1p(Math.max(1, ...values))
    return (
      title('stats', 'last year + stars & repos today', 30) +
      values
        .map((n, i) => {
          const cx = 81 + i * 117,
            height = n ? Math.max(1, Math.round((10 * Math.log1p(n)) / max)) : 0
          return (
            seq(10, (j) => seq(3, (k) => box(cx - 32 + k * 22, 294 - j * 21, 19, 18, q[0]))) +
            seq(height, (j) =>
              anim(
                seq(3, (k) =>
                  box(cx - 32 + k * 22, 294 - j * 21, 19, 18, q[Math.min(4, 2 + Math.floor(j / 4))]),
                ),
                i * 115 + j * 108,
                'drop',
              ),
            ) +
            label(cx, 301 - height * 21, n, 24, fg, 'middle') +
            label(cx, 356, names[i], 19, muted, 'middle')
          )
        })
        .join('')
    )
  }
  await card(
    'stats',
    630,
    390,
    data ? stats() : null,
    'GitHub activity over the past year, stars and public repositories',
  )
  function languages() {
    const total = data.languages.reduce((s, l) => s + l.size, 0)
    const groups = data.languages.slice(0, 5).map((x) => ({ ...x }))
    const rest = data.languages.slice(5).reduce((s, l) => s + l.size, 0)
    if (rest) groups.push({ name: 'Other', size: rest, color: muted })
    // Largest remainder rounding allocates exactly 100 cells.
    for (const g of groups) {
      const exact = (100 * g.size) / total
      g.percent = Math.floor(exact)
      g.fraction = exact - g.percent
    }
    const extra = 100 - groups.reduce((s, g) => s + g.percent, 0)
    for (const g of groups.toSorted((a, b) => b.fraction - a.fraction).slice(0, extra)) g.percent++
    const colors = groups.flatMap((g) => Array(g.percent).fill(g.color || muted))
    return (
      title('languages', '1 square = 1% of code', 30) +
      seq(100, (i) =>
        anim(
          box(32 + (i % 10) * 28, 82 + Math.floor(i / 10) * 28, 24, 24, colors[i] || q[0], 4),
          i * 14,
          'pop',
        ),
      ) +
      groups
        .filter((g) => g.percent)
        .map((g, i) => {
          const y = 119 + i * 46
          return (
            box(346, y - 15, 17, 17, g.color || muted, 3) +
            label(377, y, g.name, 20) +
            label(592, y, g.percent + '%', 20, muted, 'end')
          )
        })
        .join('')
    )
  }
  await card(
    'languages',
    630,
    390,
    data ? languages() : null,
    'Language distribution by bytes of code in public source repositories',
  )
  function streak() {
    const { days } = data
    let run = 0,
      best = 0,
      end = -1
    for (const [i, d] of days.entries()) {
      run = d.count ? run + 1 : 0
      if (run > best) {
        best = run
        end = i
      }
    }
    const start = end - best + 1
    const date = (d) => new Date(d.date + 'T00:00:00Z')
    const fmt = (d, year = false) =>
      date(d).toLocaleString('en-US', {
        timeZone: 'UTC',
        month: 'short',
        day: 'numeric',
        year: year ? 'numeric' : undefined,
      })
    const span = (a, b) =>
      a === b
        ? fmt(days[a], true)
        : fmt(days[a], days[a].date.slice(0, 4) !== days[b].date.slice(0, 4)) +
          ' - ' +
          fmt(days[b], true)
    const offset = date(days[0]).getUTCDay()
    const nx = Math.ceil((offset + days.length) / 7)
    const step = Math.floor(856 / nx)
    let cells = '',
      sweep = '',
      months = '',
      last = -55
    days.forEach((d, i) => {
      const row = (i + offset) % 7,
        col = Math.floor((i + offset) / 7),
        x = 42 + col * step,
        y = 115 + row * step
      if (d.date.endsWith('-01') && x - last > 50 && col < nx - 2) {
        months += label(
          x,
          95,
          date(d).toLocaleString('en-US', { timeZone: 'UTC', month: 'short' }),
          16,
          muted,
        )
        last = x
      }
      const lit = i >= start && i <= end
      cells += anim(box(x, y, step - 3, step - 3, q[d.level]), col * 20 + row * 24, 'pop')
      if (lit)
        sweep += anim(
          box(x - 1, y - 1, step - 1, step - 1, accent, 3, fg),
          1270 + (440 * (i - start)) / best,
          'spark',
        )
    })
    const duration = (n) => n + (n === 1 ? ' day' : ' days')
    return (
      title('streak', 'git log --since="1 year ago"') +
      months +
      cells +
      sweep +
      label(42, 266, span(0, days.length - 1), 17, muted) +
      label(662, 266, 'less', 16, muted) +
      seq(5, (i) => box(713 + 18 * i, 253, 14, 14, q[i], 3)) +
      label(811, 266, 'more', 16, muted) +
      box(925, 48, 2, 218, border) +
      label(965, 78, data.total + ' contributions', 24) +
      label(965, 106, 'in the last year', 17, muted) +
      label(965, 152, 'Current: ' + duration(run), 23) +
      label(
        965,
        178,
        run ? span(days.length - run, days.length - 1) : 'as of ' + fmt(days.at(-1), true),
        17,
        muted,
      ) +
      label(965, 226, 'Longest: ' + duration(best), 23, accent) +
      label(965, 253, best ? span(start, end) : 'this year', 17, muted)
    )
  }
  await card(
    'streak',
    1280,
    302,
    data ? streak() : null,
    'Year of contributions with current and longest daily streaks',
  )
  await card('projects', 1280, 72, title('projects', 'git remote -v'), 'Featured projects')
  for (const [i, project] of cfg.projects.entries()) {
    const delay = i * 2080
    const { name, repo, description, language, tags } = project
    const lines = ['']
    for (const word of description.split(' ')) {
      const line = (lines.at(-1) + ' ' + word).trim()
      if (line.length > 44) lines.push(word)
      else lines[lines.length - 1] = line
    }
    if (lines.length > 3) throw Error('Description too long for ' + repo)
    const languageColor = { Python: '#418dcc', JavaScript: '#f1e05a', TypeScript: '#3178c6', HCL: '#9664eb' }[language]
    let x = 76 + language.length * 11
    const pills = tags
      .map((tag, k) => {
        const w = tag.length * 10.25 + 23
        x += w + 9
        return anim(
          box(x - w, 183, w, 33, tile, 8, border) + label(x - w / 2, 205, tag, 17, muted, 'middle'),
          400 + 140 * k,
        )
      })
      .join('')
    const arrow = `<path d="M572 56l22-22m-18 0h18v18" stroke="${accent}" stroke-width="3" fill="none"/>`
    await card(
      'project-' + repo,
      630,
      245,
      box(32, 36, 14, 14, accent, 3) +
        label(61, 53, name, 27) +
        anim(arrow, delay, 'nudge') +
        lines.map((s, j) => label(32, 97 + j * 29, s, 21)).join('') +
        dot(40, 199, 8, languageColor) +
        label(58, 206, language, 18) +
        pills,
      name + ' | ' + description + ' ' + [language, ...tags].join(', '),
      'https://github.com/' + cfg.username + '/' + repo,
      delay,
    )
  }
  for (const [i, [name, url]] of cfg.links.entries()) {
    const x = (294 - (name.length * 13.2 + 51)) / 2
    const delay = 1050 + i * 1850
    const logo = icon(['Instagram', 'Github', 'Linkedin', 'Email'][i], x, 29, 35, fg)
    await card(
      'link-' + name.toLowerCase(),
      294,
      94,
      anim(logo, delay, 'zoom') + label(x + 51, 55, name, 22),
      name + ' | ' + url.replace('mailto:', ''),
      url,
      delay,
    )
  }
  await card(
    'footer',
    1280,
    105,
    label(40, 60, '$', 22, accent) +
      label(68, 60, 'git push origin main', 21) +
      seq(
        31,
        (i) =>
          box(363 + i * 19, 44, 15, 17, q[0]) + anim(box(363 + i * 19, 44, 15, 17, 'url(#progress)'), i * 44, 'pop'),
      ) +
      anim(label(1235, 60, 'Everything up-to-date', 20, fg, 'end'), 1460),
    'git push origin main | Everything up-to-date',
  )
}
const blocks = []
for (let i = 0; i < rows.length; ) {
  const { w } = rows[i]
  const count = w === 1280 ? 1 : w === 630 ? 2 : 4
  const cards = rows.slice(i, i + count).map(({ id, alt, link }) => {
    const src = `profile/${cardDir}/${id}`
    const pic = `<picture><source media="(prefers-color-scheme: dark)" srcset="${src}-dark.svg"><img src="${src}-light.svg" width="${count === 1 ? 100 : count === 2 ? 49 : 23}%" alt="${esc(alt)}"></picture>`
    return link ? `<a href="${esc(link)}">${pic}</a>` : pic
  })
  blocks.push('<p align="center">\n  ' + cards.join('\n  ') + '\n</p>')
  i += count
}
// Keep the details readable and links easy to select on narrow screens.
blocks.push(`<details>
<summary>Read the profile as text</summary>

**${cfg.name}** · ${cfg.role}

${cfg.about.at(-1)[1].replace('Sathyabama', cfg.school)}. ${cfg.about[0][1]}.

${cfg.projects.map((project) => '- [' + project.name + '](https://github.com/' + cfg.username + '/' + project.repo + ') ' + project.description).join('\n\n')}

**Tech stack** · ${cfg.stack.map(([name]) => name).join(', ')}

${cfg.links.map(([name, url]) => '[' + (name === 'Email' ? url.slice(7) : name) + '](' + url + ')').join(' · ')}

</details>`)
await writeFile(
  path('../README.md'),
  '<!-- Edit profile/config.json, then regenerate with npm run build. -->\n\n' +
    blocks.join('\n\n') +
    '\n',
)
