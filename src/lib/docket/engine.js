// The posts the Docket writes (applications, Irae posts, runs tables, the honours list, the Draconis Medal application), what
// proves a row in them and on the card, the Draconis Medal sums, the ribbon colours and the self-check. It began as the
// standalone Service Record's own code. What is earned, met and how far is not worked out here: that is rules.js.
//
// Every Discord id is gone: emoji are named and built from the server's emoji map (em), links come from DOCKET_LINKS
// (lk) and role mentions from DOCKET_ROLES (mentions). `record` is the member's record and IS written to: S(k) makes an
// empty entry, and runsSync, dmSync and DM change it. Give it a copy unless the change is wanted.
/* eslint-disable */
import { CATS, CLASSES as CL, EVERY_CAT, FOE, MISSIONS as MIS, NAVG, RANK_TIER } from './catalogue.js'
import { othersIn } from './team.js'
import { contestOf, contestPost } from './contest.js'
import { SET_OPS, fullSets, isOp } from './minister.js'
import { isLink as https, opsOfRow } from './links.js'
import {
  ALL,
  asReq as R,
  askedOf,
  autoRow,
  BY,
  catOf,
  createRules,
  mapOf,
  MONTHS,
  msOf,
  offRow,
  opTwins,
  postId,
  shownReq,
  siegeRow,
  slotsOf,
  titleOf,
  TOTALUM,
  countedAt,
  typed,
} from './rules.js'
import { FOREIGN, OURS } from './discord.js'

// an emoji left out of a post (em): the mark goes with one space beside it, and a space between two words stays
const GONE = '\u0000'
const fit = (t) => (typeof t === 'string' ? t.replace(/( ?)\u0000( ?)/g, (m, a, b) => (a && b ? ' ' : '')) : Array.isArray(t) ? t.map(fit) : t)
const fitted =
  (f) =>
  (...args) =>
    fit(f(...args))

// an accolade → the Totalum whose one role replaces it
const TOT_OF = Object.fromEntries(Object.entries(TOTALUM).flatMap(([t, parts]) => parts.map((k) => [k, t])))

// the ribbon patterns hang on the catalogue alone, never on a record: worked out once, for every engine after
let RIB_ONCE = null
export function createEngine({ record, emoji = {}, links = {}, roles = {}, disputed = new Set(), find } = {}) {
  const st = record
  const S = (k) => st[k] || (st[k] = {})
  // What is earned, met and how far: the page's own rules, on this very record and worked out at each call, so that what is
  // written here counts at once. They only read: peek is S without making an entry.
  const { S: peek, done, standsFor, heldFor, dmFirst, refOk, autoOn, rOn, topRank, opsCount } = createRules(record, { find })
  // A guild emoji as Discord writes it; one the server does not know stays :name:. One of the other server (FOREIGN): ours in
  // its place (OURS) wherever the server knows it (user, 2026-12-23: our own first), else the other only where the member can
  // send it (Settings), else a mark that fit() takes out with the space beside it.
  const em = (n) => {
    const e = emoji[n]
    if (e && FOREIGN[n]?.id === e.id && emoji[OURS[n]]) return em(OURS[n])
    if (e && FOREIGN[n]?.id === e.id && !peek('_me').otherEmoji) return GONE
    return e ? `<${e.animated ? 'a' : ''}:${n}:${e.id}>` : `:${n}:`
  }
  const lk = (k) => links[k] || ''
  const mentions = (k) => (roles[k] || []).map((id) => `<@&${id}>`).join(', ')
  const tok = (s) => s.replace(/\{(\w+)\}/g, (m, n) => em(n))
  const plain = (s) => s.replace(/\{\w+\}\s?/g, '').replace(/\*\*/g, '') // a row may set a name bold (Final Vault)
  const today = () => {
    const d = new Date()
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
  }
  const plusDays = (iso, n) => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d + n).toLocaleDateString()
  }
  // a row a screenshot proves says so, unless a link pasted earlier proves it
  const shotOf = (x, u) => (x.shot && !https(u) ? ' · ***Screenshot Attached.***' : '')
  // Storm Proven's application reads as members send it: its rows end as sentences, the hint in brackets on how to prove a row
  // (screenshots, reports) stays on the card, and each foe row lists its operations under it. shortcut: one card, until the
  // other cards with such hints, and the Dominus cards with foe rows, are decided on.
  const AS_SENT = new Set(['stormProven'])
  const said = (a, t) => (AS_SENT.has(a.k) ? t.replace(/ \((?:screenshots?|reports?)\b[^)]*\)$/, '') : t)
  const dot = (a, t) => (AS_SENT.has(a.k) && !/[.!?]$/.test(t) ? '.' : '')
  // a held Totalum stands for the accolades it is made of: the posts name it alone
  const totalOf = (a) => (TOT_OF[a.k] && done(BY[TOT_OF[a.k]]) ? BY[TOT_OF[a.k]] : null)
  // the posts name only the higher of two: of an exclusive chain (x: Irae, Numquam, Aeternum), or over (Ultrix, Irae)
  const outranked = (b, list) => list.some((o) => (b.x && o.x === b.x && ALL.indexOf(o) < ALL.indexOf(b)) || (o.over || []).includes(b.k))
  // The Totalum's own application (self) names its parts: that post is their table.
  const byTotalum = (list, self) => {
    const out = [...new Set(list.map((b) => (totalOf(b)?.k !== self?.k && totalOf(b)) || b))]
    return out.filter((b) => !outranked(b, out))
  }
  // the rank line of posts: the highest rank held (ranks come from the Discord roles), linked to its granted post
  const rankLine = () => {
    const a = topRank()
    if (!a) return ''
    const u = S(a.k).post,
      t = `**${a.n}**`
    return (a.e ? em(a.e) + ' ' : '') + (https(u) ? `[${t}](${u.trim()})` : t)
  }
  // granted post of the earned accolade a ref requirement points to: the proof link without pasting it again
  // accolades held for a requirement; a held Totalum (x.all) stands alone, it covers the rest
  const gotOf = (x, self) => {
    if (x.or) {
      const y = x.or.find(refOk)
      return y ? gotOf(y, self) : []
    }
    if (x.cat) return refOk(x) ? catOf(x, peek).filter(done).slice(0, x.n) : [] // as many as it asks for, not every event
    if (x.held || x.min)
      return heldFor(x)
        .sort((p, q) => (RANK_TIER[q.k] || 0) - (RANK_TIER[p.k] || 0))
        .slice(0, 1)
    // the highest qualifying rank is the proof; a required accolade a held higher one replaces is proven by that one. One of
    // the Irae chain, held, gives way to a held Ultrix or Probatus, unless this row or another of the card names such a one.
    const best = (b) => {
      const o = b.x && done(b) && ALL.find((o) => o.over?.includes(b.k) && done(o))
      const asked = [x, ...(self?.req || [])].some((y) => R(y).a?.some((k) => BY[k]?.over?.includes(b.k)))
      return o && !asked ? o : standsFor(b)
    }
    const g = [...new Set([...askedOf(x, peek), ...[].concat(x.all || [])].map((k) => BY[k] && best(BY[k])))].filter(Boolean),
      t = g.filter((b) => [].concat(x.all || []).includes(b.k))
    // a row a Totalum meets too: its granted post, else those of the accolades held, where they meet the row, else its name
    if (t.length) {
      const parts = g.filter((b) => !t.includes(b))
      const posted = (b) => https(S(b.k).post)
      if (!t.some(posted) && parts.length >= (x.n || 1) && parts.some(posted)) return parts
    }
    return byTotalum(t.length ? t : g, self)
  }
  // the accolades that stand for row i's proof, on the card and in the post: none where a report of the member's own does, on a
  // row that takes one (not autoRow)
  const proofOf = (a, i) => {
    const x = R(BY[a.k].req[i])
    return !autoRow(x) && !x.sec && typed(S(a.k).rl?.[i]) ? [] : gotOf(x, a)
  }
  const refPost = (a, i) => {
    const x = a.req && R(a.req[i])
    // the nth time that card was earned, linked there
    if (x?.times) {
      const [k, n] = x.times,
        u = peek(k).cl_n?.[n - 1]
      return refOk(x) && https(u) ? [BY[k].n, u] : null
    }
    // a row its tracker inside the card meets (a Dragonguard team's Siege run): that tracker's report of it
    if (x?.met && BY[x.met].of === a.k) {
      const u = BY[x.met].req.map((_, j) => S(x.met).rl?.[j]).find(https)
      return refOk(x) && u ? [BY[x.met].n, u.trim()] : null
    }
    if (x && x.dm) {
      const f = dmFirst()
      return f && refOk(x) && https(f.u) ? ['Draconis Medals since ' + f.mo + ' ' + f.y, f.u] : null
    }
    const p =
      x &&
      askedOf(x, peek)
        .map((k) => BY[k] && standsFor(BY[k])) // a higher accolade that replaces it proves it too
        .map((b) => b && [b.n, [S(b.k).post, ...Object.values(S(b.k).cl_n || {})].find(https)])
        .find((p) => p && p[1])
    return p || null
  }
  // requirement post link: the one typed on the card wins over the built-in LINK (guild posts move)
  // a counted card's newest proof (Xenosbane Sigil: the Tour of its count, or one typed after it): { i, u }, u its whole link
  // or '' where it is empty or unfinished; null with nothing counted or typed. An older report never stands in for it.
  const newestProof = (a) => {
    const o = S(a.k).cl_n || {}
    const i = Math.max((S(a.k).n || 0) - 1, ...slotsOf(o, a.ctr?.find(([c]) => c === 'n')?.[2]))
    return i < 0 ? null : { i, u: https(o[i]) ? o[i].trim() : '' }
  }
  const reqLink = (k) => {
    const u = S(k).rq
    return https(u) ? u.trim() : lk(k)
  }
  // a row that asks for several reports (links: how many) keeps a list; one link pasted before it did is its first
  const rowLinks = (k, i) => S(k).ll?.[i] || [S(k).rl?.[i]].filter(typed)
  // the reports of such a row for a post, numbered (the list holds only links); a grouped one (per) a line per group, numbered within it
  const reportLines = (x, k, i, find) => {
    const all = rowLinks(k, i)
    const counts = new Set(countedAt(x, all)) // each post once, a group's within its places (Codex 24, 25)
    // squad: each report a line, its enemy and number, then who played it (a different member each time, Mechadendrite Expert)
    if (x.squad && x.per) {
      const n = x.links / x.per.length
      return x.per.flatMap((g, gi) => {
        const [, icon, name] = /^\{(\w+)\} (.*)$/.exec(g) || [0, '', g]
        return all.slice(gi * n, gi * n + n).flatMap((u, j) => {
          if (!counts.has(gi * n + j)) return []
          const who = namesOf(S(k).sq?.[i]?.[gi * n + j] || '', find)
          const m = MIS[S(k).tm?.[i]?.[gi * n + j]] // its mission, where one is picked: its emoji and name
          const head = m ? `${em(m[1])} [${m[0]}](${u.trim()})` : `${icon ? em(icon) + ' ' : ''}[${name} ${j + 1}](${u.trim()})`
          return [`>   - ${head}${who.length ? ' · Squad: ' + who.join(', ') : ''}`]
        })
      })
    }
    // opsWith: each operation once with its kills (Warp Harvester, user 2026-12-22); the brothers, where the same ran them all,
    // stand under Team Members (user, 2026-12-23)
    if (x.opsWith)
      return [
        `>   - ${opsOfRow(all)
          .map(([u, , kills], n) => `[Operation ${n + 1}](${u}) · ${kills} kill${kills > 1 ? 's' : ''}`)
          .join(', ')}`,
      ]
    const line = (label, list) =>
      list.length
        ? [
            '> -# ' +
              (['Reports', 'Builds'].includes(label) && list.length === 1 ? label.slice(0, -1) : label) +
              ': ' +
              list.map((u, j) => `[${j + 1}](${u.trim()})`).join(' · '),
          ]
        : []
    if (!x.per)
      return line(
        x.armoury ? 'Builds' : 'Reports',
        all.filter((u, j) => counts.has(j)),
      )
    const n = x.links / x.per.length
    return x.per.flatMap((g, gi) =>
      line(
        tok(g),
        all.slice(gi * n, gi * n + n).filter((u, j) => counts.has(gi * n + j)),
      ),
    )
  }
  // a Discord count the cards' reports meet (opsBy): as many of them as it asks, the newest first, so command can check them;
  // ten a line, each named by its numbers, so that a long list splits between whole lines (about 1,000 characters each)
  const opsLines = (x) => {
    if (!x.opsBy || !refOk(x)) return []
    const list = opsCount(x).list.slice(0, x.opsBy.n)
    const lines = []
    for (let j = 0; j < list.length; j += 10) {
      const part = list.slice(j, j + 10)
      const label = list.length > 10 ? `Reports ${j + 1}–${j + part.length}` : list.length === 1 ? 'Report' : 'Reports'
      lines.push(`> -# ${label}: ` + part.map((o, n) => `[${j + n + 1}](${o.u})`).join(' · '))
    }
    return lines
  }
  // a rank's row that only an accolade (or rank) meets fills itself in, so it asks for no report; a row that a screenshot
  // or reports meet too does: one about classes (cls) or marked rep. A link pasted earlier stays to be seen.
  const fillsItself = (a, i) => {
    const x = R(a.req[i])
    if (x.mb || x.foe || x.rows || x.crew || (x.met && !x.rep)) return true // from the brothers helped, the ticked operations, the card's or another card's rows, its trackers
    return a.track === 3 && !!x.a && !x.cls && !x.rep && !typed(S(a.k).rl?.[i])
  }
  const ini = (n) =>
    n
      .replace(/[^A-Za-z ]/g, '')
      .split(/\s+/)
      .filter((w) => w && !/^(the|of|in|and)$/i.test(w))
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '·'
  const fmtDate = (iso) => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const CAT_OF = {},
    GRP_OF = {}
  CATS.forEach(([id, , secs]) =>
    secs.forEach((s) =>
      s[2].forEach((a) => {
        CAT_OF[a.k] = id
        GRP_OF[a.k] = NAVG.find(([, ts]) => ts.some(([x]) => x === id))[0]
      }),
    ),
  )
  const RC = {
    g: '#1f7a3a',
    dg: '#0f3d20',
    k: '#16130f',
    go: '#d4a83a',
    em: '#e0531d',
    r: '#9e1b1b',
    bo: '#e6dcc2',
    w: '#f1f1ec',
    bl: '#2a5cb8',
    si: '#a2b3c4',
    pu: '#5b2a86',
    fd: '#c8581f',
    sp: '#6b1d7d',
  } // fd 3rd Co orange, sp 5th Co purple: sampled from the pauldron icons
  const RPAL = {
    survivalist: 'dg go em k',
    promethean: 'g go k bo',
    peritus: 'dg si go k',
    dominus: 'k go r bo',
    crux: 'k w go r',
    legion: 'g bo k em',
    apprentice: 'g w dg',
    draconis: 'em go r',
    apothecarion: 'w r k',
    armoury: 'r k si go',
    librarium: 'bl go k',
    reclusiam: 'k bo r',
    rankfile: 'dg go k',
    co1: 'g k go',
    co2: 'k w g',
    co3: 'k fd g',
    co4: 'k g',
    co5: 'sp w si',
    co6: 'k bo em',
    co7: 'w k g',
    deathwatch: 'k si w',
    events: 'pu go k g',
    ranks: 'go bo k r',
    rkreclusiam: 'go bo k r',
    rkapothecarion: 'go bo k r',
    rkarmoury: 'go bo k r',
    rklibrarium: 'go bo k r',
    rkother: 'go bo k r',
    rklegion: 'go bo k r',
    rkhigh: 'go bo k r',
  }
  // companies: Company Heraldry post, tones as on the pauldron icons (6th: black, bone book, orange flame), primary · decal · tertiary
  // left half, edge to centre, [palette slot, width %]; mirrored for the right half. Laid out as service ribbons are:
  // a field, edge stripes, pinstripes, a centre stripe or band (user, 2026-12-20: the eight before looked alike)
  const RTPL = [
    [
      [1, 5],
      [0, 45],
    ],
    [
      [0, 44],
      [1, 6],
    ],
    [
      [1, 4],
      [0, 40],
      [2, 6],
    ],
    [
      [1, 3],
      [2, 2],
      [1, 3],
      [0, 42],
    ],
    [
      [0, 22],
      [1, 28],
    ],
    [
      [0, 16],
      [1, 18],
      [2, 16],
    ],
    [
      [0, 34],
      [1, 3],
      [0, 4],
      [1, 3],
      [0, 6],
    ],
    [
      [1, 14],
      [2, 2],
      [0, 32],
      [2, 2],
    ],
    [
      [1, 8],
      [2, 2],
      [0, 40],
    ],
    [
      [0, 30],
      [2, 2],
      [1, 18],
    ],
    [
      [0, 8],
      [1, 4],
      [0, 8],
      [1, 4],
      [0, 8],
      [1, 4],
      [0, 8],
      [2, 6],
    ],
    [
      [2, 2],
      [0, 20],
      [1, 6],
      [0, 16],
      [3, 6],
    ],
    [
      [1, 10],
      [0, 30],
      [1, 4],
      [2, 6],
    ],
    [
      [0, 6],
      [2, 2],
      [0, 6],
      [1, 36],
    ],
    [
      [1, 2],
      [0, 46],
      [2, 2],
    ],
    [
      [0, 40],
      [1, 4],
      [2, 4],
      [1, 2],
    ],
  ]
  // how much of a ribbon one colour fills, in %; and whether it keeps dark and light in bounds: black at most 60 %, white
  // and bone at most 35 %, so no ribbon is a dark block or a pale one. Where a palette runs out of those (the ranks share
  // one), the next bounds: 75 % and 50 %, then 90 % and 65 %; past them, anything
  const shareOf = (g, col) =>
    g.split(',').reduce((n, st) => {
      const [c, f, to] = st.trim().split(' ')
      return c === col ? n + parseFloat(to) - parseFloat(f) : n
    }, 0)
  const BOUNDS = [
    [60, 35],
    [75, 50],
    [90, 65],
    [100, 100],
  ]
  // a tab's own colour leads there (Codex review, 2026-12-20): the Reclusiam's black, the Apothecarion's white fill up to
  // 75 %, past the bounds, and within the first bounds at least 40 %
  const THEME = { reclusiam: 'k', apothecarion: 'w' }
  const tempered = (g, [dark, light], own, first) => {
    const lim = (c, n) => (RC[own] === c ? Math.max(n, 75) : n)
    if (own && first && shareOf(g, RC[own]) < 40) return false
    return shareOf(g, RC.k) <= lim(RC.k, dark) && shareOf(g, RC.w) <= lim(RC.w, light) && shareOf(g, RC.bo) <= lim(RC.bo, light)
  }
  const ribStops = (pal, t, rot) => {
    const col = (j) => RC[pal[(j + rot) % pal.length]] || RC.k,
      half = []
    let x = 0
    RTPL[t].forEach(([c, w]) => {
      half.push([col(c), x, x + w])
      x += w
    })
    return [
      ...half,
      ...half
        .slice()
        .reverse()
        .map(([c, f, to]) => [c, 100 - to, 100 - f]),
    ]
      .map(([c, f, to]) => `${c} ${f}% ${to}%`)
      .join(',')
  }
  // The accolades by class and their Totalum, as one family (user, 2026-12-20): the family's band, the class's colour (the
  // same in every family) as a stripe either side of the centre, and on the Totalum all seven between gold edges. The
  // centre stays plain: every one of them wears its device there, which would hide a stripe.
  const CLASS_COL = { Legionarii: 'bl', Oppugnatores: 'em', Speculatores: 'pu', Signifer: 'bo', Sagittarii: 'si', Principii: 'go', Technicus: 'k' }
  // the Totalum's seven: Technicus's black at the centre, under the device; the other six by lightness, the like facing
  // each other (Codex review, 2026-12-20)
  const TOTAL_ORDER = ['Principii', 'Speculatores', 'Sagittarii', 'Technicus', 'Signifer', 'Legionarii', 'Oppugnatores']
  const FAMILY = { pro: ['g', 'go'], per: ['dg', 'si'], dom: ['r', 'go'] } // field, edge
  const stopsOf = (bands) => bands.map(([c, f, to]) => `${RC[c]} ${f}% ${to}%`).join(',')
  function familyRib(k) {
    const m = /^(pro|per|dom)([A-Z]\w+)$/.exec(k)
    const [field, edge] = (m && FAMILY[m[1]]) || []
    if (!field || !(m[2] in CLASS_COL || m[2] === 'Totalum')) return null
    if (m[2] === 'Totalum') {
      const at = [23, 28, 33, 38, 62, 67, 72, 77] // three, the centre, three
      return stopsOf([
        ['go', 0, 7],
        ['k', 7, 8],
        [field, 8, 22],
        ['k', 22, 23],
        ...TOTAL_ORDER.map((l, j) => [CLASS_COL[l], at[j], at[j + 1]]),
        ['k', 77, 78],
        [field, 78, 92],
        ['k', 92, 93],
        ['go', 93, 100],
      ])
    }
    const cls = CLASS_COL[m[2]],
      pin = cls === 'k' ? 'bo' : 'k'
    return stopsOf([
      [edge, 0, 5],
      [field, 5, 27],
      [pin, 27, 28],
      [cls, 28, 36],
      [pin, 36, 37],
      [field, 37, 63],
      [pin, 63, 64],
      [cls, 64, 72],
      [pin, 72, 73],
      [field, 73, 95],
      [edge, 95, 100],
    ])
  }
  // The ranks by their line and step (Codex review, 2026-12-20): the line's colour as the field (Battle Company red, Reclusiam
  // black, Apothecarion white, Armoury silver, Librarium blue; Legion and High Command gold), the step in stripes either side
  // and in gold at the edges. The centre stays plain for the rank's icon. [field, [edge colour, width], ...stripes [colour, width]]
  const RANK_RIB = {
    rkRecruit: ['r', ['bo', 3]],
    rkScout: ['r', ['bo', 3], ['k', 2]],
    rkBattleBrother: ['r', ['bo', 3], ['bo', 4]],
    rkCompanyVeteran: ['r', ['go', 3], ['bo', 4]],
    rkTerminator: ['r', ['bo', 3], ['bo', 4], ['k', 3]],
    rkScoutSergeant: ['r', ['bo', 3], ['k', 3], ['k', 3]],
    rkSergeant: ['r', ['bo', 3], ['bo', 4], ['bo', 4]],
    rkVeteranSergeant: ['r', ['go', 5], ['bo', 4], ['bo', 4]],
    rkVeteranSergeantFiredrakePath: ['r', ['go', 5], ['bo', 4], ['g', 4]],
    rkFiredrakesstCompany: ['g', ['go', 5], ['bo', 4], ['bo', 4]],
    rkCompanyChampion: ['r', ['go', 5], ['go', 4], ['bo', 4]],
    rkCompanyAncient: ['r', ['go', 5], ['go', 4], ['go', 4]],
    rkLieutenant: ['r', ['go', 9], ['bo', 4], ['bo', 4]],
    rkCaptain: ['go', ['r', 4], ['r', 5], ['r', 3]],
    rkJudiciarChaplain: ['k', ['bo', 3], ['r', 4]],
    rkCompanyChaplain: ['k', ['bo', 3], ['r', 4], ['r', 4]],
    rkReclusiarchChaplain: ['k', ['go', 5], ['r', 4], ['r', 4]],
    rkHelixAdept: ['w', ['k', 3], ['r', 4]],
    rkApothecary: ['w', ['k', 3], ['r', 4], ['r', 4]],
    rkApothecaryBiologis: ['w', ['go', 5], ['r', 4], ['r', 4]],
    rkTechAdept: ['si', ['k', 3], ['r', 4]],
    rkTechmarine: ['si', ['k', 3], ['r', 4], ['r', 4]],
    rkLexicanium: ['bl', ['bo', 3], ['bo', 4]],
    rkCodicier: ['bl', ['bo', 3], ['bo', 4], ['bo', 4]],
    rkEpistolary: ['bl', ['go', 5], ['bo', 4], ['bo', 4]],
    rkArchivistLibrarian: ['bl', ['bo', 3], ['k', 2]],
    rkDreadnought: ['k', ['si', 3], ['si', 5]],
    rkOtherClassificationDreadnought: ['k', ['si', 3], ['si', 5], ['bo', 3]],
    rkMasteroftheForge: ['go', ['k', 4], ['si', 5], ['si', 5]],
    rkMasterofSanctity: ['go', ['k', 4], ['k', 5], ['k', 5]],
    rkChiefApothecary: ['go', ['k', 4], ['w', 5], ['w', 5]],
    rkChiefLibrarian: ['go', ['k', 4], ['bl', 5], ['bl', 5]],
    rkVenerableDreadnought: ['go', ['k', 4], ['si', 5], ['k', 5]],
    rkChapterMaster: ['go', ['bo', 10], ['r', 5]],
    rkPyreGuard: ['go', ['bo', 10], ['k', 4], ['k', 4]],
    rkPrimarchtheLordofDrakes: ['go', ['bo', 10], ['em', 4], ['r', 4], ['em', 4]],
  }
  function rankRib(k) {
    const x = RANK_RIB[k]
    if (!x) return null
    const [field, [edge, ew], ...stripes] = x
    const half = [[edge, 0, ew]]
    let at = ew + 3 // a stripe, then a gap of field, inward from the edge; all of it outside 37 %
    for (const [c, w] of stripes) {
      half.push([field, half.at(-1)[2], at], [c, at, at + w])
      at += w + 3
    }
    half.push([field, half.at(-1)[2], 50])
    return stopsOf([
      ...half,
      ...half
        .slice()
        .reverse()
        .map(([c, f, to]) => [c, 100 - to, 100 - f]),
    ])
  }
  // assigned once, in list order: each accolade takes its preferred layout, or the next one no other ribbon wears yet
  const fresh = !RIB_ONCE
  const RIBG = (RIB_ONCE ||= {})
  if (fresh) {
    // with the cards taken off the page for now (SHELVED in catalogue.js): without them every later ribbon would change
    const EVERY = EVERY_CAT.flatMap((c) => c[2].flatMap((s) => s[2]))
    const IN = Object.fromEntries(EVERY_CAT.flatMap(([id, , secs]) => secs.flatMap((s) => s[2].map((a) => [a.k, id]))))
    const ANY = Object.fromEntries(EVERY.map((a) => [a.k, a]))
    // Patterns go out in the catalogue's order as it stood when every rank shared one tab and the company ranks another,
    // so splitting the ranks into tabs changes no member's ribbons: the specialty ranks count after the Battle Company ranks
    // (Lexicanium in the old "Librarian Roles" place, Codicier and Epistolary after every other rank), and Firedrake
    // Veteran counts on its own, not among the 1st Company's accolades.
    const SPECIAL_RANKS = [
      'rkJudiciarChaplain',
      'rkCompanyChaplain',
      'rkReclusiarchChaplain',
      'rkHelixAdept',
      'rkApothecary',
      'rkApothecaryBiologis',
      'rkTechAdept',
      'rkTechmarine',
      'rkLexicanium',
    ]
    const LATER_RANKS = ['rkCodicier', 'rkEpistolary', 'rkFiredrakesstCompany'] // Firedrake Veteran: the old company ranks tab
    // Cards added since then take their pattern after every older card, so a new card changes no one's ribbons.
    // Add each new card's key here, at the end (the ribbon fingerprint test in engine.test.js fails until you do).
    const ADDED = [
      'evHelbrutes',
      'ictus',
      'decretum',
      'venatio',
      'killMarine',
      'soloOps',
      'ewClasses',
      'ewVeterancy',
      ...CL.map(([, l]) => 'reliquii' + l),
      'dgTeam1', // in the place of Dragonguard Teams, which became three
      'dgEternal',
      ...CL.map(([, l]) => 'numquam' + l),
      'libTempestas',
      ...[1, 2, 3].map((n) => 'sgtTeam' + n),
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => 'sgtCo' + n),
      'dgTeam2',
      'dgTeam3',
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => 'vaultCo' + n), // Defender of the Final Vault's companies (2026-12-22)
      'vaultEvents', // and its five events
      'medicaTrials', // Medica Ignis's ten Forging Trials
      'themis', // Warrior of Themis, 2nd Company (2026-12-25)
    ]
    // Cards moved to another tab since: card → [the tab it wore its ribbon in, the card it came after there].
    const MOVED = {
      combatMaster: ['events', 'drakeTempered'],
      rkCompanyChampion: ['rkother', 'rkLexicanium'],
      rkCompanyAncient: ['rkother', 'rkCompanyChampion'],
      libHammer: ['librarium', 'divineWard'], // now under Legacy there
    }
    // Cards that now sit in a ranks tab but keep the ribbon they wore before: card → its old tab.
    const WAS = { rkFiredrakesstCompany: 'co1' }
    const moved = new Set([...SPECIAL_RANKS, ...LATER_RANKS, ...ADDED, ...Object.keys(MOVED)])
    const rest = EVERY.filter((a) => !moved.has(a.k))
    const rankTab = (a) => /^(ranks|rk)/.test(WAS[a.k] || IN[a.k])
    const at = rest.findLastIndex((a) => IN[a.k] === 'ranks') + 1
    const order = [...rest.slice(0, at), ...SPECIAL_RANKS.map((k) => ANY[k]), ...rest.slice(at)]
    order.splice(order.findLastIndex(rankTab) + 1, 0, ...LATER_RANKS.map((k) => ANY[k]))
    for (const [k, [, after]] of Object.entries(MOVED)) order.splice(order.indexOf(ANY[after]) + 1, 0, ANY[k])
    order.push(...ADDED.map((k) => ANY[k]))
    // the personal deeds wore their pattern in the events tab before they got their own
    const ribTab = (a) => MOVED[a.k]?.[0] || (IN[a.k] === 'deeds' ? 'events' : IN[a.k])
    const ribCat = (a) => (a.pal === 'ranks' || rankTab(a) ? 'ranks' : a.track === 3 ? 'company ranks' : ribTab(a))
    const idx = {}
    const seen = {}
    order.forEach((a) => {
      const c = ribCat(a)
      idx[a.k] = seen[c] = (seen[c] ?? -1) + 1
    })
    const used = new Set()
    order.forEach((a) => {
      const fam = familyRib(a.k) || rankRib(a.k)
      if (fam) {
        used.add((RIBG[a.k] = fam))
        return
      }
      const pal = (RPAL[a.pal || (ribCat(a) === 'ranks' ? 'ranks' : ribTab(a))] || 'g go k').split(' '),
        i = idx[a.k],
        T = RTPL.length,
        N = T * pal.length
      // the next layout and colour turn together, so a tab's ribbons differ in both (T + 1 is prime to every palette's length,
      // so each pair comes once); the first free one within the first bounds, else the next bounds
      for (let v = 0; v < BOUNDS.length * N; v++) {
        const c = (i + v) % N,
          t = c % T,
          rot = (t + Math.floor(c / T) * (T + 1)) % pal.length,
          g = ribStops(pal, t, rot)
        if (!tempered(g, BOUNDS[Math.floor(v / N)], THEME[ribTab(a)], v < N)) continue
        if (!used.has(g) || v === BOUNDS.length * N - 1) {
          used.add(g)
          RIBG[a.k] = g
          break
        }
      }
    })
  }
  // the company you set in Settings wears a ribbon too, after your rank; a pattern no accolade wears, in the company's colours
  const COART = {
    co1: 'Co1stFiredrakes',
    co2: 'Co2ndDefendersofNocturne',
    co3: 'Co3rdPyroclasts',
    co4: 'Co4thBranded',
    co5: 'Co5thDarkKrakens',
    co6: 'Co6thCovenantOfFire',
    co7: 'Co7thSonsOfNocturne',
  }
  // laid out like the pauldron: primary field, decal down the centre, tertiary as the rim
  const pauldron = (id) => {
    const [p, d, t = d] = RPAL[id].split(' ').map((c) => RC[c])
    return `${t} 0% 7%,${p} 7% 40%,${d} 40% 60%,${p} 60% 93%,${t} 93% 100%`
  }
  Object.keys(COART).forEach((id) => {
    RIBG['_' + id] = pauldron(id)
    CAT_OF['_' + id] = id
  })
  ALL.forEach((a) => {
    if (/^rkCo[2-7]/.test(a.k)) RIBG[a.k] = pauldron(a.pal)
  }) // the company cards wear the same ribbon
  const coRib = () => {
    const id = S('_me').co,
      c = id && COART[id] && CATS.find((x) => x[0] === id)
    return c ? { k: '_' + id, n: c[1], e: COART[id] } : null
  }
  // read-only count: the rank and company ribbons have no record of their own
  const nHeld = (k) => (st[k] || {}).n || 1
  function refAudit() {
    const out = [],
      ref = (x) => x.a || x.all || x.held || x.min || x.co || x.dm || x.or
    let n = 0
    ALL.forEach((a) =>
      (a.req || []).forEach((r, i) => {
        const x = R(r),
          at = a.n + ' · requirement ' + (i + 1)
        if (!ref(x)) return
        n++
        ;[x, ...(x.or || [])]
          .flatMap((y) => [...(y.a || []), ...[].concat(y.all || []), ...(y.held || []), ...(y.min ? [y.min] : [])])
          .filter((k) => !BY[k])
          .forEach((k) => out.push(at + ': unknown card ' + k))
        if (x.min && !RANK_TIER[x.min]) out.push(at + ': ' + x.min + ' has no rank tier')
        if (x.days !== undefined && !(x.days > 0)) out.push(at + ': no number of days')
        if (x.co !== undefined && !(x.co > 0)) out.push(at + ': no number of days')
        if (x.coId && !/^co[1-7]$/.test(x.coId)) out.push(at + ': unknown company ' + x.coId)
        if (x.a && !x.cls && !x.all && (x.n || 1) > x.a.length) out.push(at + ': needs ' + x.n + ' of only ' + x.a.length)
        const ok = refOk(x),
          got = gotOf(x)
        if (ok && !x.met && (x.a || x.held || x.min || x.or) && !got.length) out.push(at + ': ticked, but no accolade or rank to show')
        if (!ok && got.length && !x.sec) out.push(at + ': shows ' + got.map((b) => b.n).join(', ') + ' as Automatic but is not met')
      }),
    )
    Object.keys(RANK_TIER)
      .filter((k) => !BY[k])
      .forEach((k) => out.push('Rank tier for a missing card: ' + k))
    return { n, out }
  }
  // The rack's order: the guild's Discord roles, top to bottom, as Server Settings lists them (2026-12-16), so that the rack
  // reads as a member's roles do. A card without a role of its own (events, AA:L, Legacy) follows in the order of the tabs.
  const ROLE_ORDER = [
    'seeker',
    'masterArms',
    'armMech',
    'sgtArms',
    'dracoPrimus',
    'stormProven',
    'wiseShield',
    'combatMaster',
    'dragonguard',
    'apoVault',
    'apoMedica',
    'armOmni',
    'apoWarp',
    'apoCustis',
    'apoLitany',
    'libPyriel',
    'libWarp',
    'divineWard',
    'libPericula',
    'libTempestas',
    'blackHelm',
    'recAsh',
    'crux',
    'ultrix', // evHelbrutes, evSlaanesh here: off the page for now
    'armPraeceptor',
    'immortalis',
    'cineres',
    'ardens',
    'domTotalum',
    'immsolo',
    'domLegionarii',
    'domOppugnatores',
    'domSpeculatores',
    'domSignifer',
    'domSagittarii',
    'domPrincipii',
    'domTechnicus',
    'domMinister',
    'perTotalum',
    'perComperio',
    'perTechnicus',
    'perLegionarii',
    'perOppugnatores',
    'perPrincipii',
    'perSagittarii',
    'perSignifer',
    'perSpeculatores',
    'killMarine',
    'vigilia',
    'xenopurge',
    'castellan',
    'tresVictoriae',
    'purgatus',
    'xenosbane',
    'obluctor',
    'probatus',
    'irae',
    'mors',
    'apoSublata',
    'numquam',
    'obsidio',
    'proTotalum',
    'reliquii',
    'aeternum',
    'punctum',
    'dmInfinitus',
    'completur',
    'proTechnicus',
    'proLegionarii',
    'proOppugnatores',
    'proSpeculatores',
    'proPrincipii',
    'proSagittarii',
    'proSignifer',
    'app0',
    'app7',
    'app6',
    'app5',
    'app4',
    'app3',
    'app2',
    'app1',
    'appDisciple',
    'defender',
    'resilient',
    'filius',
    'shieldNocturne',
    'flameborne',
    'myze',
    'zulra',
    'furnace',
    'cicatrix',
    'branded',
    'ashmantle',
    'litany',
    'gloomWalkers',
    'drakeHunter',
    'luceior',
    'pyreSentinel',
    'ashenVanguard',
    'deliverance',
    'flameforged',
    'infernus',
    'finalTempering',
    'shepMastery',
    'incursion',
    'observance',
    'shadowFlame',
    'dmAureum',
    'dmArgentum',
    'dmAes',
    'dmCuprum',
    'recDevourer',
    'recShield',
    'recFlame',
  ]
  const ROLE_AT = Object.fromEntries(ROLE_ORDER.map((k, i) => [k, i]))
  const RORD = (a) => (a.track === 3 ? -2 : (ROLE_AT[a.k] ?? 1e6 + NAVG.findIndex(([g]) => g === GRP_OF[a.k]) * 1000 + ALL.indexOf(BY[a.k])))
  // every accolade except Promethean/Peritus and those held once (once: Crux) can be earned more than once; team ones also keep who was in the team.
  // builds: a Peritus card earned once per build, its runs the builds (Peritus Comperio, which Mechadendrite Praeceptor counts)
  const RUNS = (a) => !a.nocheck && !a.once && !a.track && (!!a.builds || !/^(pro|per)[A-Z]/.test(a.k))
  const runL = (a) => (a.team ? 'Team' : 'Run')
  const runsGet = (a) => {
    const s = S(a.k),
      r = s.runs || [],
      o = s.cl_n || {},
      n = Math.max(r.length, s.n || 0)
    return [...Array(n)].map((_, i) => r[i] || { u: o[i] || '' })
  } // runs only in cl_n (links kept without a run) show up as link-only runs
  function runsSync(a, r) {
    const s = S(a.k)
    // each run its own id: a draft merges two devices' runs run by run only where both still have the same runs (draft.js)
    s.runs = r.map((x) => (x.id ? x : { ...x, id: crypto.randomUUID().slice(0, 8) }))
    // team accolades keep their run count in n too, so removing a run lowers it
    if (RUNS(a) || (a.ctr || []).some((c) => c[0] === 'n')) {
      s.n = r.length
      s.cl_n = Object.fromEntries(r.map((x, i) => [i, (x.u || '').trim()]).filter((x) => x[1]))
    }
    if (r.length && !s.on) {
      s.on = true
      s.date = s.date || r[0].d || today()
    }
  }
  function runsTable(a) {
    const e = a.e ? em(a.e) : '',
      z = em('zfire')
    return [
      `# ${z} ${e} ${a.n} Table ${e} ${z}`,
      `List of every ${e} **${a.n}** that I have completed.`,
      '',
      ...runsGet(a).flatMap((x, i) => [
        `- ${e} **${https(x.u) ? `[__${runL(a)} ${i + 1}__](${x.u.trim()})` : `__${runL(a)} ${i + 1}__`}**`,
        ...(x.t || '')
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean)
          .map((m) => '> ' + m),
        ...(typed(x.note) ? ['> -# ' + x.note.trim()] : []),
      ]),
    ].join('\n')
  }
  const fixedRow = (a, i) => {
    const x = R(a.req[i])
    if (x.sec && x.rank && rankLine()) return [['your rank line (your highest rank)']]
    if (x.sec && x.proof) return [[plain(x.proof).replace(/\*/g, '')]]
    const got = proofOf(a, i)
    return got.length ? got.map((b) => [b.n, S(b.k).post]) : null
  }
  const daysTo = (iso) => {
    const [y, m, d] = iso.split('-').map(Number),
      n = new Date()
    return Math.round((new Date(y, m - 1, d + 60) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5)
  }
  // ranks of a specialty that sit in another tab: its head, and the Librarium Archivist (the Librarium's lowest step)
  const ALSO_IN = {
    apothecarion: ['rkChiefApothecary'],
    armoury: ['rkMasteroftheForge'],
    librarium: ['rkChiefLibrarian', 'rkArchivistLibrarian'],
    reclusiam: ['rkMasterofSanctity'],
  }
  // "My service": your company, the specialties whose rank you hold (from the Discord roles) and the Deathwatch when
  // ticked; marked, never hidden
  const mineTab = (id) => {
    const m = S('_me')
    return id === 'deathwatch'
      ? !!m.dw
      : /^co[1-7]$/.test(id)
        ? id === m.co
        : ROLES.includes(id) && ALL.some((a) => (CAT_OF[a.k] === 'rk' + id || ALSO_IN[id].includes(a.k)) && done(a))
  }
  // Draconis medals carry their emoji in DMEDALS, not in EM
  const dmEm = (a) => {
    const m = /^dm([A-Za-z]+)$/.exec(a.k),
      x = m && DMEDALS.find((d) => d[1] === m[1])
    return x ? x[2] + ' ' : ''
  }
  // every earned accolade as one Discord post, grouped by category
  function honours() {
    const me = S('_me'),
      L = [`# ${em('zfire')} Service Record${me.applicant ? ' — ' + me.applicant : ''}`]
    if (rankLine()) L.push(rankLine())
    const all = ALL.filter((a) => !a.track && done(a))
    L.push(`**${all.length} accolades earned**`, '')
    CATS.forEach(([id, t, secs]) => {
      const it = secs.flatMap((s) => s[2]).filter((a) => !a.track && done(a) && !totalOf(a) && !outranked(a, all))
      if (it.length)
        L.push(`**${t}**`, it.map((a) => `${dmEm(a) || (a.e ? em(a.e) + ' ' : '')}${a.nocheck && S(a.k).n > 1 ? a.n + ' ×' + S(a.k).n : a.n}`).join(' · '), '')
    })
    return L.join('\n').trim()
  }
  const NUMW = [
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'sixth',
    'seventh',
    'eighth',
    'ninth',
    'tenth',
    'eleventh',
    'twelfth',
    'thirteenth',
    'fourteenth',
    'fifteenth',
    'sixteenth',
    'seventeenth',
    'eighteenth',
    'nineteenth',
    'twentieth',
  ]
  // "second (2)", "21st (21)": the word up to twenty, then the number with its own ending
  const nth = (n) => {
    const end = [11, 12, 13].includes(n % 100) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'
    return `**${NUMW[n - 1] || n + end} (${n})**`
  }
  // "Return to" lines for the tables the member linked in Settings to a post: a card's key, or _dm for the Draconis Medal
  const tableName = (t) => (t.n || '').replace(/[[\]]/g, '').trim() // brackets would break the [name](link)
  const backTo = (...keys) =>
    (S('_me').tables || []).filter((t) => keys.includes(t.for) && https(t.u) && tableName(t)).map((t) => `-# - Return to [${tableName(t)}](${t.u.trim()}).`)
  const emOpt = (n) => (emoji[n] ? em(n) + ' ' : '')
  const eo = (n) => (n ? em(n) + ' ' : '') // a card's emoji and a space, nothing for a card without one (Aeternum, Punctum)
  // a team as the posts write it: each member the roster knows as a mention behind their company's emoji, else as typed; never the
  // applicant, each once (Codex, 2026-12-26)
  const namesOf = (field, find) =>
    othersIn(field, peek('_me').applicant, find).map(({ text, company }) => (COART['co' + company] ? em(COART['co' + company]) + ' ' + text : text))
  // the post of a run of a Survivalist accolade held (Irae, Numquam, Aeternum, Punctum), or of an Irae or a Numquam Amicus
  // done with one class
  function iraePost(a, find) {
    const s = S(a.k),
      numq = /^numquam/.test(a.k),
      ir = a.track === 1 ? (numq ? BY.numquam : BY.irae) : a,
      own = numq || a.k === 'punctum', // zero personal incapacitations
      lethal = ir.k === 'aeternum' || ir.k === 'punctum',
      n = Math.max(runsGet(ir).length, S(ir.k).on ? 1 : 0) + 1, // one earned long ago may have no run on file
      cls = a.track === 1 && CL.find(([, l]) => ir.k + l === a.k),
      lk = (t, u) => (u && https(u) ? `[${t}](${u.trim()})` : t),
      tr = S(ir.k).post,
      L = []
    L.push(
      cls ? `# ${em('zfire')} ${em(a.e)} ${a.n} ${em(a.e)} ${em('zfire')}` : `# ${em('zfire')} ${eo(ir.e)}${lk(ir.n, reqLink(ir.k))} ${eo(ir.e)}${em('zfire')}`,
    )
    // the tables linked to it or to this class in Settings, else its granted post as the tracker
    const back = backTo(ir.k, a.k)
    if (back.length) L.push(...back)
    else if (https(tr)) L.push(`-# - Return to [${ir.n} Tracker](${tr.trim()}).`)
    L.push('', `This is my ${nth(n)} ${eo(ir.e)}${ir.n} alongside my brothers.`)
    const team = namesOf(s.team, find)
    L.push(`### ${em('18thLegionSalamanders')} __Team Members__`, ...(team.length ? team.map((x) => '> ' + x) : ['> ']))
    L.push(`## ${em('Requirements')} Gameplay Requirements`)
    if (cls)
      L.push(
        `*Complete all Missions on ${em('AbsoluteDifficulty')} **Absolute** difficulty using the ${emOpt('zclass' + cls[0].toLowerCase())}**${cls[0]}***.`,
        `### ${em('Operations')} Operation Report${msOf(a).filter((i) => s.m && s.m[i]).length === 1 ? '' : 's'}`,
      )
    else L.push(`- *Complete all Missions on ${lethal ? `${em('LethalDifficulty')} **Lethal**` : `${em('AbsoluteDifficulty')} **Absolute**`} difficulty.*`)
    msOf(a)
      .filter((i) => s.m && s.m[i])
      .forEach((i) => L.push(`> ${em(MIS[i][1])} ${sameAs(a, s, i) || lk(MIS[i][0], s.l && s.l[i])}`))
    L.push(
      '',
      `${em('Terminus')} Each mission was completed with **Extermination Rank A** precision.`,
      `${em('Geneseed')} The Chapters **Geneseed** was recovered on each mission.`,
      `${em('ArmouryRelic')} Collected at least one **Armoury Data** on every mission.`,
      `${em('Incapacitations')} Recorded zero **${own ? 'Personal' : 'Team'} Incapacitations** on each mission.`,
    )
    if (typed(s.note)) L.push('', s.note)
    return L.join('\n')
  }
  // an operation a report proves already another of the card holds: named without the link, the one rule for every post (opTwins;
  // Codex 01 and 10, 2026-12-29: the run and team posts linked it twice)
  const sameAs = (a, s, i) => {
    const first = opTwins(a, s).get(i)
    return first == null ? null : `${MIS[i][0]} (same report as ${MIS[first][0]}: replace or remove it on one)`
  }
  // A tracker's report as an application lists it: its emoji, its post (the first message, where Discord split it: the rest
  // stands right under it; user, 2026-12-22), its members. An older record's parts stay stored, unused.
  const crewLine = (b, named) => {
    const t = S(b.k),
      who = named(t.team)
    const name = https(t.post) ? `[${b.t || b.n}](${t.post.trim()})` : b.t || b.n
    return `${em(markOf(b))} ${name}${who.length ? ' — ' + who.join(' & ') : ''}`
  }
  // a tracker's emoji in its posts: company 0 is a team of the member's own company, which wears that company's emoji
  const markOf = (b) => (b.company === 0 && COART[S('_me').co]) || b.e
  // A team's proof post for an accolade that asks for several teams (of: that accolade, as Company Dragonguard's three
  // teams and its Eternal War pair, Sergeant-at-Arms' teams and companies): its members and every operation or report
  function teamPost(a, find) {
    const s = S(a.k),
      P = BY[a.of],
      lk = (t, u) => (u && https(u) ? `[${t}](${u.trim()})` : t),
      team = namesOf(s.team, find)
    const L = [
      `# ${em('zfire')} ${em(P.e)} ${lk(P.n, reqLink(a.of))} — ${titleOf(a, S)} ${em(markOf(a))} ${em('zfire')}`, // a company's tracker wears its emoji
      ...backTo(a.of, a.k),
      '',
      // a tracker without a team (the Final Vault's companies: a different member each run) has no such section
      ...(a.team ? [`### ${em('18thLegionSalamanders')} __Team Members__`, ...(team.length ? team.map((x) => '> ' + x) : ['> '])] : []),
      `## ${em('Requirements')} Gameplay Requirements`,
      ...(a.ms ? [`- *Complete every Operation on ${em('AbsoluteDifficulty')} **Absolute** difficulty with this team of my company.*`] : []),
      ...msOf(a)
        .filter((i) => s.m && s.m[i])
        .map((i) => `> ${em(MIS[i][1])} ${sameAs(a, s, i) || lk(MIS[i][0], s.l && s.l[i])}`),
      // rows that ask for reports (the Eternal War wins): the row, then its reports; a row with its icon (a game type of
      // Sergeant-at-Arms) a line for each match, under its name
      ...(a.req || []).flatMap((r, i) => {
        const x = R(r)
        // a row of its own (a Dragonguard team's Siege run): the row, then its report
        if (!x.links) {
          if (!s.r?.[i] && !https(s.rl?.[i])) return []
          const m = siegeRow(x) && mapOf(s, i) // the map it was run on, beside its report
          const map = m ? ` · ${em(m[1])} Siege ${m[0]}` : ''
          return [`- *${tok(x.t)}.*`, ...(https(s.rl?.[i]) ? [`> ${lk('Siege Report', s.rl[i])}${map}`] : map ? ['>' + map.slice(2)] : [])]
        }
        if (!x.i) return [`- *${tok(x.t)}.*`, ...reportLines(x, a.k, i, find)]
        // a heading each, where a long report splits best (splitMessage)
        return [`### ${em(x.i)} ${x.t}`, ...countedAt(x, rowLinks(a.k, i)).map((j) => `> - [${x.t}](${rowLinks(a.k, i)[j].trim()})`)] // each match once (Codex 25)
      }),
    ]
    if (typed(s.note)) L.push('', s.note)
    return L.join('\n')
  }
  // Discord application in the layout of the guild's current posts; only ticked items are listed
  // the row whose heading (hd) row i stands under: its own, or the one before it that its empty heading joins; -1 for none
  const headOf = (a, i) => {
    while (i > 0 && R(a.req[i]).hd === '') i--
    return R(a.req[i]).hd ? i : -1
  }
  // i → its heading's row at the first row written under it, whichever that is (the group's first may not be ticked); else -1
  const headings = (a) => {
    let last = -1
    return (i) => {
      const h = headOf(a, i)
      const fresh = h !== last
      last = h
      return fresh ? h : -1
    }
  }
  // Who an application goes to: the head of a specialty for its ranks and accolades, else the command of the member's
  // own company. A role the server names (DOCKET_ROLES _cmd<area>, e.g. _cmdapothecarion or _cmdco3) is pinged;
  // without one the post writes the handle as text. A card's own cmd wins; Settings' field is the last resort.
  const HEADS = {
    apothecarion: '@chiefapothecary',
    librarium: '@chieflibrarian',
    armoury: '@masteroftheforge',
    deathwatch: '@deathwatchcommand',
    reclusiam: '@lordchaplain',
  }
  const ORD = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th']
  function commandOf(a) {
    if (a.cmd) return a.cmd
    const area = (CAT_OF[a.k] || '').replace(/^rk/, '')
    const co = S('_me').co || ''
    if (HEADS[area]) return mentions('_cmd' + area) || HEADS[area]
    if (/^co[1-7]$/.test(co)) return mentions('_cmd' + co) || `@${ORD[co[2]]}companycommand`
    return '' // who gets it varies: the member fills it in in the post window (DocketPost)
  }
  // find: the member a team entry means (team.js), for the pauldron of their company before the name
  // Ardens and Cineres Vigili (user, 2026-12-22): held by one at a time and passed on, so no application but the run's report, as
  // the guild posts it; its screenshots go with it in Discord. Members: the applicant, then the team.
  function boardPost(a, find) {
    const s = S(a.k),
      me = S('_me'),
      map = mapOf(s, 'c'),
      co = COART[me.co]
    return [
      `## ${eo(a.e)}${a.n}${a.e ? ' ' + em(a.e) : ''}`,
      `Mission: ${map ? `${em(map[1])} Siege ${map[0]}` : 'Siege'}`,
      `Waves completed: ${s.wave || 0} waves`,
      `Difficulty: ${/Absolute/.test(a.s) ? 'Absolute' : 'Substantial'}`,
      ...(co ? [`Company: ${em(co)}`] : []),
      'Members:',
      // each with the class played (tc), not a company: the company has its line above
      ...[
        ...(typed(me.applicant) ? [{ key: 'me', text: me.applicant.trim() }] : []),
        ...othersIn(s.team, me.applicant, find).map((x) => ({ key: x.text, text: x.text })),
      ].map(({ key, text }) => {
        const c = CL.find(([n]) => n === s.tc?.[key])?.[0]
        return `> ${c ? em('zclass' + c.toLowerCase()) + ' ' : ''}${text}`
      }),
    ].join('\n')
  }
  function app(item, find) {
    const a = BY[item.k] // the catalogue's own card, not a copy of it
    if (a.of) return teamPost(a, find)
    if (a.board) return boardPost(a, find)
    // run: once held, another run is a post, not an application (the Survivalist ones in their own layout)
    const run = a.run && S(a.k).on
    if (a.track === 1 || (run && a.x === 'ops')) return iraePost(a, find)
    const s = S(a.k),
      me = S('_me'),
      L = [],
      lk = (txt, u) => (https(u) ? `[${txt}](${u.trim()})` : txt)
    if (run) {
      const n = Math.max(runsGet(a).length, 1) + 1 // one earned long ago may have no run on file
      const back = backTo(a.k)
      L.push(
        `# ${em('zfire')} ${eo(a.e)}${lk(a.n, reqLink(a.k))} ${eo(a.e)}${em('zfire')}`,
        // the tables linked to it in Settings, else its granted post as the tracker
        ...(back.length ? back : https(s.post) ? [`-# - Return to [${a.n} Tracker](${s.post.trim()}).`] : []),
        '',
        `This is my ${nth(n)} ${eo(a.e)}${a.n} alongside my brothers.`,
        '',
      )
    }
    // class Irae is a proof post for other accolades, not an application: no applicant or command ping
    // an artefact is a proof post for Forgefather's Seeker, same layout
    else if (a.track === 3)
      L.push(
        `# ${em('zfire')} Rank Aspiration — ${lk('*' + a.n + '*', reqLink(a.k))}`,
        `**Applicant** : ${me.applicant || ''}`,
        `**Command Designation** : ${commandOf(a)}`,
        '',
      )
    else if (a.track === 2) L.push(`# ${em(a.e)} **${a.n}** — ${lk(BY.seeker.n, reqLink('seeker'))}`, '')
    else if (a.track === 4) L.push(`# ${em(a.e)} ${lk(a.n, reqLink(a.k))} ${em(a.e)}`, '')
    else if (a.track === 5)
      L.push(
        `# ${em(a.e)} ${a.n} ${em(a.e)}`,
        tok(a.say), // what the ticked lines prove
        ...(a.pickCls && s.cls ? [`All of them with the ${emOpt('zclass' + s.cls.toLowerCase())}**${s.cls}**.`] : []),
        '',
      )
    else if (a.track) L.push(`# ${em(a.e)} ${lk(BY.irae.n, reqLink('irae'))} — ${a.s.replace(' only', '')}`, '')
    else
      L.push(
        `# ${em('zfire')} Accolade Application — ${lk(a.n, reqLink(a.k))}${a.e ? ' ' + em(a.e) : ''}`,
        `**Applicant** : ${me.applicant || ''}`,
        `**Command Designation** : ${commandOf(a)}`,
        '',
      )
    if (!run) L.splice(L.length - 1, 0, ...backTo(a.k)) // under the header, before its blank line
    const named = (field) => namesOf(field, find)
    const team = named(s.team)
    if (team.length) L.push(`__**Team Member${team.length > 1 ? 's' : ''}:**__`, ...team.map((x) => '> ' + x), '')
    // a foe row's reports: its enemy's ticked operations by name, then the whole reports kept from before operations proved it
    // (ll, rl) and not yet given to one, numbered, each once; none the post shows already as a ticked operation's (two devices
    // may give one away at once)
    // one report on two ticked operations (two devices gave it to both) proves the first only: the second is named without it
    // by its message, however the link is written (opTwins, postId; Codex 01, 2026-12-29)
    const twinOf = Object.fromEntries([...opTwins(a, s)].map(([m, first]) => [m, MIS[first][0]]))
    const given = new Set(
      msOf(a)
        .filter((m) => s.m?.[m] && https(s.l?.[m]))
        .map((m) => postId(s.l[m])),
    )
    const foeReports = (x, i) => {
      const seen = new Set(given)
      const old = rowLinks(a.k, i)
        .filter(https)
        .map((u) => u.trim())
        .filter((u) => !seen.has(postId(u)) && seen.add(postId(u)))
      const ops = msOf(a).filter((m) => s.m?.[m] && FOE[MIS[m][0]] === x.foe)
      return [
        ...ops.map(
          (m) => `${em(MIS[m][1])} ${m in twinOf ? `${MIS[m][0]} (same report as ${twinOf[m]}: replace or remove it on one)` : lk(MIS[m][0], s.l?.[m])}`,
        ),
        ...old.map((u, j) => `[${j + 1}](${u})`),
      ]
    }
    const filled = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => typed(v)))
    // the Siege map a row was run on, under it
    const mapLine = (x, i) => {
      const m = siegeRow(x) && mapOf(s, i)
      return m ? [`> -# Map: ${em(m[1])} Siege ${m[0]}`] : []
    }
    // an empty one leaves the row to its granted post; a tick row and one the rules meet take none (an older link stays stored, unused)
    const rl = filled(Object.fromEntries(Object.entries(s.rl || {}).filter(([i]) => !R(a.req?.[i] ?? '').tick && !autoRow(R(a.req?.[i] ?? ''))))),
      rs = filled(s.rs), // a row's time or score (sc)
      // nopost: a row for the card alone (Completur Facta's categories), never in the post
      rq = (a.req || []).map((x, i) => [R(x), i]).filter(([x, i]) => !x.nopost && !offRow(a, i, S) && rOn(a, i))
    const sec = rq.filter(([x]) => x.sec).sort((p, q) => !!q[0].rank - !!p[0].rank), // rank line leads, as in the guild posts
      // foe and proctor rows: proven by the operations listed; on a card AS_SENT a foe row lists them itself, also one not met yet
      gp = AS_SENT.has(a.k)
        ? (a.req || [])
            .map((x, i) => [R(x), i])
            .filter(([x, i]) => !x.sec && !x.proctor && !offRow(a, i, S) && (rOn(a, i) || (x.foe && foeReports(x, i).length)))
        : rq.filter(([x]) => !x.sec && !x.foe && !x.proctor).sort((p, q) => (p[0].o ?? p[1]) - (q[0].o ?? q[1])) // where the card shows it (o)
    if (sec.length) {
      L.push('## Requirements')
      sec.forEach(([x, i]) => {
        const got = proofOf(a, i)
        // a Totalum's row is only the accolade's name, which its linked line says already
        if (!(got.length === 1 && got[0].n === x.t)) L.push('> -# ' + tok(x.t))
        if (x.rank && rankLine()) L.push('> - ' + rankLine())
        else if (x.proof) L.push('> - ' + x.proof)
        // a row of links (Mechadendrite Praeceptor's builds; user, 2026-12-26): its links are the proof, a line under it
        else if (x.links) L.push(...reportLines(x, a.k, i, find).map((l) => l.replace('> -# ', '> - ')))
        else {
          if (!got.length) L.push('> - ✅' + (rl[i] ? ' ' + lk('Report', rl[i]) : ''))
          got.forEach((b) => L.push(`> - ${b.e ? em(b.e) + ' ' : ''}${lk('**' + b.n + '**', S(b.k).post)}`))
        }
      })
      L.push('')
    }
    // a contest's row with its time or score typed is listed though it is not ticked, and says so
    const entered = (a.req || []).map((x, i) => [R(x), i]).filter(([x, i]) => x.sc && rs[i] && !rOn(a, i) && !offRow(a, i, S))
    const rankRows = a.track === 3 ? [...gp, ...entered].sort((p, q) => p[1] - q[1]) : []
    if (rankRows.length) {
      L.push('## Requirements')
      const heading = headings(a)
      const confirmed = (i) => rOn(a, i) && !disputed.has(a.k + ':' + i) // a draft that waits may say otherwise
      const c = contestOf(shownReq(a, S), rs, confirmed)
      rankRows.forEach(([x, i]) => {
        const h = heading(i)
        if (h >= 0) {
          L.push('- ' + tok(R(a.req[h]).hd))
          if (R(a.req[h]).calc) L.push('> -# ' + contestPost(c)[R(a.req[h]).calc])
        }
        if (!confirmed(i)) return L.push('> - Not confirmed yet: ' + tok(x.t), ...(rs[i] ? ['> -# ' + x.sc + ': ' + rs[i]] : []))
        const got = gotOf(x, a)
        if (got.length && !rl[i]) got.forEach((b) => L.push(`> - ${b.e ? em(b.e) + ' ' : ''}${lk('**' + b.n + '**', S(b.k).post)}`))
        else if (x.links) {
          L.push('> - ✅ ' + tok(x.t), ...reportLines(x, a.k, i, find))
        } else {
          const u = rl[i] || (refPost(a, i) || [])[1]
          L.push(x.i ? `> ${em(x.i)} ${lk(x.t, u)}` : `> - ✅ ${https(u) ? lk(plain(x.t), u) : tok(x.t)}${shotOf(x, u)}`, ...opsLines(x))
        }
        if (x.who && s.rn?.[i]) L.push(...named(s.rn[i]).map((m) => '>   - ' + m))
        if (x.sc && rs[i]) L.push('> -# ' + x.sc + ': ' + rs[i])
        if (x.note) L.push('> -# Note: ' + x.note)
        L.push(...mapLine(x, i))
      })
      L.push('')
    }
    // Verification: one quoted block, a heading and its list for each kind of proof
    const V = []
    const titles = []
    const part = (title, lines) => lines.length && (titles.push(title), V.push(...(V.length ? ['> '] : []), '> ' + title, ...lines))
    const reports = (siege, lines) => {
      const pl = lines.filter((l) => l.startsWith('> - ')).length === 1 ? '' : 's' // one report: Report, not Reports
      return siege ? `${em('SiegeMode')} ***Siege Report${pl}:***` : `${em('Operations')} ***Operation Report${pl}:***`
    }
    const isSiege = (t) => /\bSiege\b/.test(t || '')
    // an operation marked With proctor names the proctor of its enemy (the name field on that enemy's proctor row)
    const proctorOf = (i) => {
      if (!s.pr?.[i]) return ''
      const j = (a.req || []).findIndex((x) => R(x).proctor && R(x).proctor === FOE[MIS[i][0]])
      const who = j < 0 ? [] : named(s.rn?.[j])
      return who.length ? ` · Proctor: ${who[0]}` : ' · With proctor' // one proctor per enemy
    }
    const runMap = a.siege && mapOf(s, 'c') // a Siege card's run: on Fortress or Hive
    const own = [...(typed(s.u) ? [`> - ${lk(a.s || a.n, s.u)}`] : []), ...(runMap ? [`> -# Map: ${em(runMap[1])} Siege ${runMap[0]}`] : [])]
    part(reports(isSiege(a.s) && !msOf(a).length, own), own)
    const opLine = (i) => `${em(MIS[i][1])} ${lk(MIS[i][0], s.l && s.l[i])}${proctorOf(i)}`
    const ticked = msOf(a).filter((i) => s.m && s.m[i])
    // a report on two operations goes with the first: the second is named without it (Codex 01, 2026-12-29)
    const opLines = ticked.map((i) => '> - ' + (sameAs(a, s, i) ? `${em(MIS[i][1])} ${sameAs(a, s, i)}` : opLine(i)))
    const heading = headings(a)
    const told = new Set() // this list does not say which row a line is for: a Totalum that meets two of them stands once
    const rowOf = ([x, i]) => {
      const pre = headOf(a, i) >= 0 ? '>   - ' : '> - ' // rows under a heading (hd) are indented below it
      const got = proofOf(a, i)
      // an accolade's Gameplay Requirements list only what is met: no ✅ on them (user, 2026-12-22); a rank's Requirements keep theirs
      const lines = got.filter((b) => b.k !== x.all || (!told.has(b.k) && told.add(b.k)))
      const u = rl[i] || (refPost(a, i) || [])[1]
      const [, icon, full] = x.i ? [0, x.i, x.t] : /^\{(\w+)\} (.*)$/.exec(x.t) || [0, '', x.t]
      const t = said(a, full)
      // rows of one kind that screenshots prove ("Eternal War ordeal: <name>") share a line, written at the first
      const kind = x.shot && /^[^:]+: /.exec(x.t)?.[0]
      if (kind) {
        const same = gp.filter(([y]) => y.shot && y.t.startsWith(kind))
        if (same[0][1] !== i) return []
        const names = same.map(([y, j]) => lk(y.t.slice(kind.length), rl[j]))
        return [`${pre}${kind}${names.join(', ')}${same.map(([y, j]) => shotOf(y, rl[j])).find(Boolean) || ''}`]
      }
      // a foe row: met by its operations alone (foeOk), as the card counts them; an older tick by hand lists it, not met
      if (x.foe) {
        const r = foeReports(x, i)
        const met = autoOn(a, i) && !msOf(a).some((m) => m in twinOf && FOE[MIS[m][0]] === x.foe)
        return [`${pre}${met ? '' : 'Not met yet: '}${tok(t)}${dot(a, t)}`, ...(r.length ? [`> -# Report${r.length === 1 ? '' : 's'}: ` + r.join(' · ')] : [])]
      }
      // a Dominus Minister row names the brothers of its group with a full set
      if (x.mb) {
        const home = x.mb === 'home'
        const bros = fullSets(s.mb, home)
          .filter((b) => b.w)
          .slice(0, x.sets || 1)
        // an operation: the class it was run as, its mission linked to its report, the mission's emoji
        const op = (o) => `${BY['dom' + o.c]?.e ? em(BY['dom' + o.c].e) + ' ' : ''}${lk(MIS[o.m][0], o.u)} ${em(MIS[o.m][1])}`
        return [
          `${pre}${home ? 'Your company' : 'Outside your company'}: ${bros.length} ${bros.length === 1 ? 'brother' : 'brothers'}, 4 Dominus operations each`,
          // each brother (of your company with its emoji), then the four operations, two a line, as members write them
          ...bros.flatMap((b) => {
            const ops = b.ops.filter(isOp).slice(0, SET_OPS)
            const mark = home && COART[S('_me').co] ? ' ' + em(COART[S('_me').co]) : ''
            return [
              `>   - ***${b.w}***${mark}`,
              ...[0, 2].map(
                (j) =>
                  '>     - ' +
                  ops
                    .slice(j, j + 2)
                    .map(op)
                    .join(' '),
              ),
            ]
          }),
        ]
      }
      const h = heading(i)
      const head = h >= 0 ? ['> - ' + tok(R(a.req[h]).hd)] : []
      // a row its trackers meet (Sergeant-at-Arms, Company Dragonguard): each report, with every part of it and its members; a row
      // for one tracker of its name (a Dragonguard team) is that report's line
      if (x.crew) {
        if (lines.length === 1 && lines[0].t === x.t) return [...head, `${pre}${crewLine(lines[0], named)}`]
        return [...head, `${pre}${tok(t)}${dot(a, t)}`, ...lines.map((b) => pre.replace('- ', '  - ') + crewLine(b, named))]
      }
      return [
        ...head,
        ...(got.length
          ? lines.map((b) => `${pre}${b.e ? em(b.e) + ' ' : ''}${lk('**' + b.n + '**', S(b.k).post)}`)
          : x.links
            ? [`${pre}${icon ? em(icon) + ' ' : ''}${tok(t)}${dot(a, t)}`, ...reportLines(x, a.k, i, find)]
            : [`${pre}${icon ? em(icon) + ' ' : ''}${https(u) ? lk(plain(t), u) : tok(t)}${dot(a, t)}${shotOf(x, u)}`, ...opsLines(x)]),
        ...((x.who || x.name) && s.rn?.[i] ? named(s.rn[i]).map((m) => pre.replace('- ', '  - ') + m) : []), // who recommends, or the one it names, as on a rank
        ...(x.note ? ['> -# Note: ' + x.note] : []),
        ...mapLine(x, i),
      ]
    }
    const opsPart = opLines.length && !AS_SENT.has(a.k) ? opLines : []
    part(reports(false, opsPart), opsPart)
    if (a.track !== 3) {
      // an Oath's rows are the operations it asks for
      const siege = gp.every(([x]) => isSiege(x.t))
      const restPart = gp.flatMap(rowOf)
      part(siege || a.track === 4 ? reports(siege, restPart) : '***Requirements:***', restPart)
    }
    ;(a.ctr || []).forEach(([c, l, max]) => {
      const o = s['cl_' + c] || {}
      // nlink: the count's links prove each one (Xenosbane Sigil: a completed Tour); an application names the newest, and
      // while that one is empty or unfinished none (the card says so)
      if (c === 'n' && a.nlink) {
        const last = newestProof(a)?.u
        return part(`***${a.nlink}:***`, [`> - ${last ? lk(a.nlink, last) : a.nlink}`])
      }
      // each link under the number of its own count (run), and only a whole link: unfinished text proves nothing
      // a siege's runs hold their Siege reports (Save current run files the report link with the run)
      const slots = slotsOf(o, c === 'n' && RUNS(a) ? Infinity : max).filter((i) => https(o[i])) // as many as the card shows: its runs have no limit
      // past ten (Master of the Warp: 60), ten a line by their numbers, as the Discord counts: a line each is a long post
      const op = s['op_' + c] || {}
      // a link names its operation where the card asks for one (ctrFoe: Master of the Warp), a line each as members write them
      const got = a.ctrFoe
        ? slots.map((i) => (MIS[op[i]] ? `> ${em(MIS[op[i]][1])} ${lk(`${+i + 1} ${MIS[op[i]][0]}`, o[i])}` : `> - ${lk('Report ' + (+i + 1), o[i])}`))
        : slots.length > 10
          ? [...Array(Math.ceil(slots.length / 10))].map((_, j) => {
              const part = slots.slice(j * 10, j * 10 + 10)
              const no = (i) => +i + 1
              return `> -# Reports ${no(part[0])}–${no(part.at(-1))}: ` + part.map((i) => `[${no(i)}](${o[i].trim()})`).join(' · ')
            })
          : slots.map((i) => `> - ${lk('Report ' + (+i + 1), o[i])}`)
      const one = slots.length === 1
      const title = c !== 'n' ? l : isSiege(a.s) && !msOf(a).length ? `Previous Siege Report${one ? '' : 's'}` : `Granted post${one ? '' : 's'}`
      part(`***${title}:***`, got)
    })
    // no Modifiers part: Command reads them from the guild post or the reported operations
    // an accolade's are its Gameplay Requirements, as in the guild's earlier tracker (user, 2026-12-22); a rank's stay its Verification. Its
    // rows alone need no second heading of their own
    if (a.track !== 3 && titles.length === 1 && titles[0] === '***Requirements:***') V.shift()
    if (V.length) L.push(a.track === 3 ? '## Verification' : '## Gameplay Requirements', ...V, '')
    if (s.note) L.push(s.note)
    return L.join('\n').trim()
  }
  const DGROUPS = [
    [
      'Operations & Eternal War',
      [
        ['ops', 'Operation Victories', 1],
        ['ew', 'Eternal War Victories', 1],
      ],
    ],
    [
      'Stratagems',
      [
        ['dn', 'Daily Substantial Stratagems', 1],
        ['dh', 'Daily Absolute Stratagems', 2],
        ['wn', 'Weekly Substantial Stratagems', 3],
        ['wh', 'Weekly Absolute Stratagems', 5],
        ['cn', 'Custom Substantial Stratagems', 1],
        ['ch', 'Custom Absolute Stratagems', 2],
      ],
    ],
  ]
  const DSTATS = DGROUPS.flatMap((g) => g[1])
  // Siege: each run the wave it reached (`w`, a list), a point for every five waves, past 25 too (user, 2026-12-20)
  const wavePts = (w) => Math.floor(w / 5)
  const OLD_WAVES = [
    ['s25', 25],
    ['s20', 20],
    ['s15', 15],
    ['s10', 10],
    ['s5', 5],
  ] // the counters before: a run each
  const DMEDALS = [
    [100, 'Infinitus', em('MoInfinitusDraconis')],
    [80, 'Aureum', em('MoAuremDraconis')],
    [60, 'Argentum', em('MoArgentumDraconis')],
    [40, 'Aes', em('MoAesDraconis')],
    [20, 'Cuprum', em('MoCuprumDraconis')],
  ]
  const DT = [
    [
      'Brothers, another month of service beneath the banner of Vulkan has come to an end.',
      'Brothers, the forges have cooled and another month of war lies behind us.',
      'Brothers, the ash of another month settles on my armour, and the hammer has not rested.',
      'Brothers, I return from the field with scorched plate and a full tally of deeds.',
      'Brothers, another cycle of battle beneath the gaze of the Primarch draws to a close.',
      'Brothers, the drums of war fall quiet for a moment, and I come before the Chapter once more.',
    ],
    [
      'I hereby request a tally of my recorded victories and deeds throughout 🗓️ **{M}**, so that my monthly Draconis Medal may be determined.',
      'I present my record of battle for 🗓️ **{M}** and ask that it be weighed for the Draconis Medal.',
      'Let the deeds of 🗓️ **{M}** be counted, so that the Chapter may judge whether I am worthy of the Draconis Medal.',
      "I submit my victories of 🗓️ **{M}** to the Chapter's records and request the judgement of the Draconis Medal.",
    ],
    [
      "May the Chapter's records bear witness to my service, and may the sacred Doritos be plentiful.",
      'May my tally be true, my bolter ever loaded, and the sacred Doritos never run dry.',
      'May the Master of the Forge find my record worthy, and may the snack rations hold until next month.',
      'May the flames of Nocturne temper the coming month as they tempered this one.',
      'Let the record stand. The sacred Doritos have been earned.',
      "May the Emperor's light steady the Techmarines' hands as they count.",
    ],
    [
      '**For Vulkan. For Nocturne.**',
      '**Into the fires of battle, unto the anvil of war!**',
      '**Vulkan lives!**',
      '**The anvil endures. For Vulkan.**',
      '**Forged in fire. For Nocturne.**',
    ],
  ]
  const roll = () => DT.map((a) => Math.floor(Math.random() * a.length))
  const NOW = new Date(),
    PERIOD = NOW.getFullYear() + '-' + NOW.getMonth(),
    CUR = MONTHS[NOW.getMonth()]
  const DM = () => {
    const d = S('_dm')
    if (!d.c || typeof d.c !== 'object') d.c = {}
    if (!MONTHS.includes(d.month)) d.month = CUR
    if (!Array.isArray(d.t) || d.t.length !== DT.length) d.t = roll()
    if (!d.period) d.period = PERIOD
    DSTATS.forEach(([k]) => {
      d.c[k] = Math.max(0, +d.c[k] || 0)
    })
    if (!Array.isArray(d.w)) d.w = []
    for (const [k, wave] of OLD_WAVES) {
      if (!(k in d.c)) continue
      for (let n = Math.min(+d.c[k] || 0, 99); n > 0; n--) d.w.push(wave)
      delete d.c[k]
    }
    if (d.w.some((v) => !(Number.isInteger(v) && v > 0))) d.w = d.w.map((v) => parseInt(v, 10)).filter((v) => v > 0)
    if (d.period !== PERIOD && !DSTATS.some(([k]) => d.c[k] > 0) && !d.w.length) d.period = PERIOD
    return d
  }
  function dmCalc(d) {
    let total = 0
    const lines = []
    DSTATS.forEach(([k, n, w]) => {
      const p = d.c[k] * w
      total += p
      if (d.c[k]) lines.push(`> -# ${n}: ${d.c[k]} **(${p} pts)** `)
    })
    ;(d.w || []).forEach((w) => {
      total += wavePts(w)
      lines.push(`> -# Siege Mode Wave ${w}: **(${wavePts(w)} pts)** `)
    })
    const m = DMEDALS.find(([min]) => total >= min),
      up = [...DMEDALS].reverse().find(([min]) => total < min)
    return { total, lines, m, up }
  }
  function dmText(d) {
    const { total, lines, m } = dmCalc(d),
      me = S('_me'),
      // the tables linked to the Draconis Medal in Settings, else the server's table
      back = backTo('_dm'),
      table = !back.length && https(lk('_dmTable')) ? [`-# - Return to [Draconis Medal Table](${lk('_dmTable').trim()}).`] : back
    return `## ${em('zfire')} Accolade Application — [*Draconis Medal*](${lk('_dmApp')}) ${em('DraconisMedals')}
**Applicant** : ${me.applicant || ''}
**Command Designation** : ${mentions('_dmCommand')}
${table.map((l) => l + '\n').join('')}
${DT.map((a, i) => a[d.t[i] % a.length])
  .join('\n\n')
  .replace('{M}', d.month)}

- **Statistic**
${lines.join('\n')}

- **Total Points: ${total}**
> Medal: **${m ? m[1] + ' Draconis' : 'None'}** ${m ? m[2] : ''}`
  }
  // medal history: one row per granted month {y year, mo month, p points as written (may carry a "*"), u link, x note like ⭐}
  const dmMedal = (p) => DMEDALS.find(([min]) => (parseInt(p, 10) || 0) >= min)
  const dmEmoji = (n) => em('Mo' + (n === 'Aureum' ? 'Aurem' : n) + 'Draconis')
  const dmRows = () => (DM().h || []).map((r, i) => ({ ...r, i })).sort((a, b) => (+a.y || 0) - (+b.y || 0) || MONTHS.indexOf(a.mo) - MONTHS.indexOf(b.mo))
  const dmPoints = () => (DM().h || []).reduce((t, r) => t + (parseInt(r.p, 10) || 0), 0)
  // medal cards count from the history, their links are the months' posts
  function dmSync() {
    const rows = dmRows()
    DMEDALS.forEach(([, n]) => {
      const it = rows.filter((r) => {
          const m = dmMedal(r.p)
          return m && m[1] === n
        }),
        s = S('dm' + n)
      s.n = it.length
      s.cl_n = Object.fromEntries(it.map((r, j) => [j, (r.u || '').trim()]).filter((x) => x[1]))
    })
  }
  const dmYears = () => {
    const g = []
    dmRows().forEach((r) => {
      const l = g[g.length - 1]
      if (l && l[0] === r.y) l[1].push(r)
      else g.push([r.y, [r]])
    })
    return g
  }
  // one block per year, split into Discord messages at year boundaries: 4,000 characters with Nitro, else 2,000
  function dmTable() {
    const line = (r) => {
      const m = dmMedal(r.p),
        nm = r.u && https(r.u) ? `[${r.mo}](${r.u.trim()})` : r.mo
      return `> ${m ? dmEmoji(m[1]) + ' ' : ''}${nm} - **${r.p} points**${r.x ? ' ' + r.x : ''}`
    }
    const blocks = dmYears().map(([y, rs]) => ['## ' + y, ...rs.map(line)].join('\n')),
      msgs = [`# ${em('DraconisMedals')} Draconis Medals Table ${em('DraconisMedals')}`]
    blocks.concat(`\n**Total Draconis Points: ${dmPoints()}**`).forEach((b) => {
      const i = msgs.length - 1
      if ((msgs[i] + '\n' + b).length > (S('_me').nitro ? 4000 : 2000)) msgs.push(b.trim())
      else msgs[i] += '\n' + b
    })
    return msgs
  }
  const ROLES = ['apothecarion', 'armoury', 'librarium', 'reclusiam']
  return {
    ALL,
    BY,
    S,
    today,
    plusDays,
    newestProof,
    gotOf: (a, i) => gotOf(R(BY[a.k].req[i]), BY[a.k]), // by card and row, never a row itself: the catalogue's own
    refPost,
    reqLink,
    ini,
    fmtDate,
    CAT_OF,
    GRP_OF,
    RIBG,
    COART,
    em: fitted(em),
    coRib,
    nHeld,
    refAudit,
    RKTIER: RANK_TIER,
    RORD,
    ROLE_ORDER,
    RUNS,
    runL,
    runsGet,
    runsSync,
    runsTable: fitted(runsTable),
    fixedRow,
    rowLinks,
    fillsItself,
    daysTo,
    mineTab,
    rankLine: fitted(rankLine),
    honours: fitted(honours),
    app: fitted(app),
    DGROUPS,
    DSTATS,
    wavePts,
    MONTHS,
    roll,
    DM,
    dmCalc,
    dmText: fitted(dmText),
    dmMedal,
    DMEDALS,
    dmRows,
    dmPoints,
    dmSync,
    dmYears,
    dmTable: fitted(dmTable),
    tok: fitted(tok),
    plain,
    said,
  }
}
