// The Discord profile banner (17:6, drawn at 2x): the forge title on top, the ribbon rack right of the avatar, a
// nameplate below. Ported from the standalone Service Record; the icons are the guild's emoji from Discord's CDN,
// loaded for CORS so the canvas stays exportable. An icon that will not load that way is left off, never the banner.
export const W = 1360
export const H = 480
const BX = 490 // Discord covers the lower left with the avatar and its decoration, to about x=440
const RX = W - 60
const AY = 112
const AVT = H * 0.5
const GAP = 5
const HGAP = 5
// The cloth's tone over a ribbon's stripes, so no pattern changes: multiplied, then screened. Black lifts to a dark brown
// that stands off a dark page, white warms to bone (user, 2026-12-20). DocketRibbon.vue lays the same two over the page's.
export const TONE = ['#efe9dc', '#1e1b16']

/**
 * Where n ribbons go between y=AY and y=bottom: the largest height whose rows hold them all. Rows above the avatar
 * run the full width, rows beside it start at BX; spare places come off the top rows, so the short row is on top and
 * sits centred over the row beneath it. A short rack, every row of it beside the avatar, stands larger, centred over the
 * nameplate and in the middle of the space under the title (user, 2026-12-20: a few ribbons in the corner looked lost).
 * → { h, w, spots: [[x, y]] }
 */
export function layout(n, bottom) {
  const place = (h) => {
    const w = h * 3.6
    const rows = []
    for (let y = AY; y + h <= bottom; y += h + GAP) {
      const x0 = y + h <= AVT ? 70 : BX
      rows.push({ y, cap: Math.floor((RX - x0 + HGAP) / (w + HGAP)) })
    }
    let spare = rows.reduce((t, r) => t + r.cap, 0) - n
    if (spare < 0) return null
    for (const r of rows) {
      const t = Math.min(spare, r.cap)
      r.cnt = r.cap - t
      spare -= t
    }
    return rows.filter((r) => r.cnt > 0)
  }
  let h = 64
  let rows = place(h)
  while (!rows && h > 6) rows = place((h -= 0.5))
  rows = rows || []
  const w = h * 3.6
  const spots = []
  const span = (r) => r.cnt * w + (r.cnt - 1) * HGAP
  if (rows.length && rows.every((r) => r.y + h > AVT)) {
    const dy = (AY + bottom - (rows[0].y + rows.at(-1).y + h)) / 2
    const cx = (BX + RX) / 2 // the nameplate's centre
    for (const r of rows) for (let c = 0; c < r.cnt; c++) spots.push([cx - span(r) / 2 + c * (w + HGAP), r.y + dy])
    return { h, w, spots }
  }
  rows.forEach((r, k) => {
    const span = r.cnt * w + (r.cnt - 1) * HGAP
    const next = rows[k + 1]
    const x0 = r.cnt < r.cap && next ? RX - (next.cnt * w + (next.cnt - 1) * HGAP) / 2 - span / 2 : RX - span
    for (let c = 0; c < r.cnt; c++) spots.push([x0 + c * (w + HGAP), r.y])
  })
  return { h, w, spots }
}

const imgOf = (src) =>
  new Promise((done) => {
    if (!src) return done(null)
    const i = new Image()
    i.crossOrigin = 'anonymous'
    i.onload = () => done(i)
    i.onerror = () => done(null)
    i.src = src
  })

/**
 * Draws the banner. worn: the rack's items, top row first; me: the record's _me with the member's name; ribbon(k): the engine's RIBG stops;
 * held(k): how often an item is held (stars); icon(name): an emoji URL or null; picture(k): a picture kept with the page
 * for an item with no emoji (a rank's icon), or null. → { blob, missing }
 */
export async function drawBanner({ worn, me = {}, ribbon, held, icon, picture = () => null }) {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  const disp = '"Oswald",Bahnschrift,"Arial Narrow",sans-serif'
  try {
    await Promise.all(['700 36px', '600 28px', '500 17px'].map((f) => document.fonts.load(f + ' Oswald')))
  } catch {
    // the fallback fonts draw it too
  }
  // forge at night: obsidian, a green haze and embers rising from below
  let bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0b1712')
  bg.addColorStop(1, '#050a08')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  let r = g.createRadialGradient(W * 0.3, H * 1.15, 10, W * 0.3, H * 1.15, W * 0.55)
  r.addColorStop(0, 'rgba(224,67,29,.55)')
  r.addColorStop(0.45, 'rgba(224,67,29,.12)')
  r.addColorStop(1, 'rgba(224,67,29,0)')
  g.fillStyle = r
  g.fillRect(0, 0, W, H)
  r = g.createRadialGradient(W * 0.75, 0, 10, W * 0.75, 0, W * 0.5)
  r.addColorStop(0, 'rgba(89,214,108,.10)')
  r.addColorStop(1, 'rgba(89,214,108,0)')
  g.fillStyle = r
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 70; i++) {
    const s = 1 + (i % 3)
    g.fillStyle = `rgba(255,${120 + ((i * 37) % 90)},40,${0.15 + (i % 5) * 0.08})`
    g.fillRect((i * 397) % W, H - ((i * 151) % 220) - 10, s, s)
  }
  g.strokeStyle = 'rgba(223,184,91,.45)'
  g.lineWidth = 2
  g.strokeRect(12, 12, W - 24, H - 24)
  g.strokeStyle = 'rgba(223,184,91,.25)'
  g.lineWidth = 1
  g.strokeRect(22, 22, W - 44, H - 44)

  // header in forge colours: ember title flanked by the Salamander flame, the Legion line beneath
  // the plate names the member; their rank shows as its icon (the guild nickname often carries the title already)
  const who = me.name || ''
  const rankIcon = /<a?:(\w+):\d+>/.exec(me.rank || '')?.[1]
  const [fire, ri, ...imgs] = await Promise.all([
    imgOf(icon('zfire')),
    imgOf(rankIcon && icon(rankIcon)),
    ...worn.map((a) => imgOf(icon(a.art || a.e) || picture(a.k))),
  ])
  const missing = worn.filter((a, i) => (icon(a.art || a.e) || picture(a.k)) && !imgs[i]).length

  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.font = `700 36px ${disp}`
  g.letterSpacing = '7px'
  const head = 'THE PROMETHEAN HONOURS'
  const hw = g.measureText(head).width
  const hg = g.createLinearGradient(0, 38, 0, 72)
  hg.addColorStop(0, '#ffd27a')
  hg.addColorStop(0.55, '#ff8a3d')
  hg.addColorStop(1, '#e0431d')
  g.shadowColor = 'rgba(255,106,43,.7)'
  g.shadowBlur = 18
  g.fillStyle = hg
  g.fillText(head, W / 2 + 3, 56)
  g.shadowBlur = 0
  for (const d of [-1, 1]) {
    const x0 = W / 2 + d * (hw / 2 + 18)
    const l0 = x0 + d * (fire ? 42 : 0) // the line starts past the flame, never through it
    const lg = g.createLinearGradient(l0, 0, l0 + d * 150, 0)
    lg.addColorStop(0, 'rgba(255,138,61,.9)')
    lg.addColorStop(1, 'rgba(255,138,61,0)')
    g.fillStyle = lg
    g.fillRect(Math.min(l0, l0 + d * 150), 55, 150, 2)
    if (fire) g.drawImage(fire, x0 + d * 14 - 17, 39, 34, 34)
  }
  g.font = `500 17px ${disp}`
  g.letterSpacing = '9px'
  g.fillStyle = '#9fc7a6'
  g.fillText('XVIIITH LEGION · SALAMANDERS · VULKAN LIVES', W / 2 + 4, 92)

  // forged nameplate: obsidian with a glowing ember edge, bone lettering; the rank line's first emoji leads it
  const BC = BX + (W - BX - 60) / 2
  const plate = who.toUpperCase() || 'XVIIITH LEGION'
  // a long name shrinks until the plate fits right of the avatar (BX to the frame)
  let tw, pw
  for (let size = 28; ; size--) {
    g.font = `600 ${size}px ${disp}`
    g.letterSpacing = `${Math.round(size / 5.6)}px`
    tw = g.measureText(plate).width
    pw = tw + 50 + (ri ? 58 : 0)
    if (pw <= W - BX - 60 || size <= 14) break
  }
  const ph = 52
  const px = BC - pw / 2
  const py = H - 46 - ph
  const tx = BC + 2 + (ri ? 29 : 0)
  const pg = g.createLinearGradient(0, py, 0, py + ph)
  pg.addColorStop(0, '#241811')
  pg.addColorStop(1, '#0b0806')
  g.shadowColor = 'rgba(255,106,43,.55)'
  g.shadowBlur = 16
  g.fillStyle = pg
  g.beginPath()
  g.roundRect(px, py, pw, ph, 3)
  g.fill()
  g.shadowBlur = 0
  const eg = g.createLinearGradient(px, 0, px + pw, 0)
  eg.addColorStop(0, 'rgba(224,67,29,.2)')
  eg.addColorStop(0.5, '#ff8a3d')
  eg.addColorStop(1, 'rgba(224,67,29,.2)')
  g.strokeStyle = eg
  g.lineWidth = 2
  g.beginPath()
  g.roundRect(px + 1, py + 1, pw - 2, ph - 2, 3)
  g.stroke()
  if (ri) g.drawImage(ri, tx - tw / 2 - 54, py + ph / 2 - 19, 38, 38)
  g.fillStyle = '#f1ede2'
  g.fillText(plate, tx, py + ph / 2 + 1)
  g.textAlign = 'start'
  g.textBaseline = 'alphabetic'
  g.letterSpacing = '0px'

  // the rack
  const { h, w, spots } = layout(worn.length, py - 14)
  worn.forEach((a, i) => {
    if (!spots[i]) return
    const [x, y] = spots[i]
    for (const st of (ribbon(a.k) || '').split(',')) {
      const m = st.trim().match(/^(\S+) ([\d.]+)% ([\d.]+)%$/)
      if (!m) continue
      g.fillStyle = m[1]
      g.fillRect(x + (w * m[2]) / 100, y, (w * (m[3] - m[2])) / 100 + 0.5, h)
    }
    g.globalCompositeOperation = 'screen'
    g.fillStyle = TONE[1]
    g.fillRect(x, y, w, h)
    g.globalCompositeOperation = 'multiply'
    g.fillStyle = TONE[0]
    g.fillRect(x, y, w, h)
    g.globalCompositeOperation = 'source-over'
    // woven: warp threads, the ribs across
    g.fillStyle = 'rgba(0,0,0,.1)'
    for (let xx = x; xx < x + w; xx += 3) g.fillRect(xx, y, 1, h)
    g.fillStyle = 'rgba(255,255,255,.06)'
    for (let yy = y; yy < y + h; yy += 2) g.fillRect(x, yy, w, 1)
    const sh = g.createLinearGradient(0, y, 0, y + h)
    sh.addColorStop(0, 'rgba(255,255,255,.2)')
    sh.addColorStop(0.35, 'rgba(255,255,255,.04)')
    sh.addColorStop(0.6, 'rgba(0,0,0,0)')
    sh.addColorStop(1, 'rgba(0,0,0,.3)')
    g.fillStyle = sh
    g.fillRect(x, y, w, h)
    g.strokeStyle = 'rgba(0,0,0,.5)'
    g.lineWidth = 1
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
    g.strokeStyle = 'rgba(223,184,91,.3)' // the gilt edge of a mounted bar
    g.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1)
    const im = imgs[i]
    const ds = h * 0.78 // the device fits inside the ribbon, as on the page
    const stars = Math.min(Math.max(held(a.k) - 1, 0), 4)
    const left = im ? Math.ceil(stars / 2) : stars
    const ss = h * 0.5
    g.shadowColor = 'rgba(0,0,0,.8)'
    g.shadowBlur = 2
    g.shadowOffsetY = 1
    const di = ds * (a.zoom || 1)
    if (im) g.drawImage(im, x + (w - di) / 2, y + (h - di) / 2, di, di)
    const star = (cx, cy) => {
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + (k * Math.PI) / 5
        const rad = k % 2 ? ss * 0.2 : ss * 0.5
        g.lineTo(cx + rad * Math.cos(ang), cy + rad * Math.sin(ang))
      }
      g.closePath()
      const sg = g.createLinearGradient(0, cy - ss / 2, 0, cy + ss / 2)
      sg.addColorStop(0, '#fff1b8')
      sg.addColorStop(0.55, '#e2b445')
      sg.addColorStop(1, '#9c7420')
      g.fillStyle = sg
      g.fill()
    }
    const step = ss + 2
    const cy = y + h / 2
    if (im) {
      for (let k = 0; k < left; k++) star(x + (w - ds) / 2 - 4 - ss / 2 - k * step, cy)
      for (let k = 0; k < stars - left; k++) star(x + (w + ds) / 2 + 4 + ss / 2 + k * step, cy)
    } else for (let k = 0; k < stars; k++) star(x + w / 2 + (k - (stars - 1) / 2) * step, cy)
    g.shadowBlur = 0
    g.shadowOffsetY = 0
  })

  const blob = await new Promise((done, fail) => cv.toBlob((b) => (b ? done(b) : fail(new Error('empty'))), 'image/png'))
  return { blob, missing }
}
