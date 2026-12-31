/**
 * The Personal Docket's rules, the one place that works out progress, for the page and for the posts (engine.js):
 * what is earned, what one accolade supersedes, what a requirement that names other accolades or ranks needs, and how far
 * along an item is. Pure: nothing here writes the record.
 *
 * A record is { [item key]: entry, _me: { co, coSince }, _dm: { h: [{ mo, y, p, u }] } }; an entry holds
 * on (earned), n (times, for a counter), m (ticked operations, index → true), r (ticked requirements), date (held
 * since, a YYYY-MM-DD string) and the member's own notes and links.
 */
import { CATS, CLASSES, FOE, MISSIONS, RANK_TIER } from './catalogue.js'
import { brothersOk } from './minister.js'
import { isNamed, othersIn } from './team.js'
import { isLink, REPORTS } from './links.js'

export const ALL = CATS.flatMap((c) => c[2].flatMap((s) => s[2]))
export const BY = Object.fromEntries(ALL.map((a) => [a.k, a]))
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// The Draconis medals, highest first, by the points a month needs.
export const MEDALS = [
  [100, 'Infinitus'],
  [80, 'Aureum'],
  [60, 'Argentum'],
  [40, 'Aes'],
  [20, 'Cuprum'],
]
/**
 * The months of a medal history as the page keeps them: year and points as text (an import may bring numbers), and each with an id of its
 * own, by which it stays the same entry though its month is corrected or another goes (Codex 21 and 22, 2026-12-31). One without, imported
 * or from before, gets it from its month, year and place, so that every device gives it the same.
 */
export function plainMonths(h) {
  const ids = new Set(h.map((r) => r?.id))
  return h.map((r) => {
    const out = { ...r, y: String(r?.y ?? ''), p: String(r?.p ?? '') }
    for (let j = 0; !out.id; j++) {
      const id = `${out.mo} ${out.y} ${j}`
      if (!ids.has(id)) ids.add((out.id = id))
    }
    return out
  })
}
/** The months of a medal history (_dm.h) in their order. */
export const medalRows = (h) => [...(Array.isArray(h) ? h : [])].sort((a, b) => (+a.y || 0) - (+b.y || 0) || MONTHS.indexOf(a.mo) - MONTHS.indexOf(b.mo))
/** What the medal cards say of a history: { item key: { n, cl_n } }, how often and each month's post. */
export function medalCounts(h) {
  const rows = medalRows(h)
  const medalOf = (p) => MEDALS.find(([min]) => (parseInt(p, 10) || 0) >= min)?.[1]
  return Object.fromEntries(
    MEDALS.map(([, n]) => {
      const own = rows.filter((r) => medalOf(r.p) === n)
      return ['dm' + n, { n: own.length, cl_n: Object.fromEntries(own.map((r, j) => [j, (r.u || '').trim()]).filter((x) => x[1])) }]
    }),
  )
}
/** Whether a history holds a medal: then it alone counts the medal cards, else they may be counted by hand. */
export const hasMedal = (h) => Object.values(medalCounts(h)).some((x) => x.n)
export const MEDAL_CARDS = new Set(MEDALS.map(([, n]) => 'dm' + n))
/** The posts of the months of some histories: any other link on a medal card was entered there by hand. */
export const monthPosts = (...histories) => new Set(histories.flatMap((h) => medalRows(h).map((r) => (r.u || '').trim())))
/**
 * A record with its medal cards as entered by hand: { n, posts: { link: true } } and whatever else a card holds, without what the history
 * (h) counts there, its number and its months' posts. A card with nothing of its own is left out.
 */
export function byHand(record, h = record?._dm?.h) {
  const out = { ...record }
  const [counted, months] = [hasMedal(h), monthPosts(h)]
  for (const k of MEDAL_CARDS) {
    if (!out[k]) continue
    const { n, cl_n, ...rest } = out[k]
    const posts = slotsOf(cl_n)
      .map((i) => cl_n[i].trim())
      .filter((u) => !counted || !months.has(u))
    out[k] = { ...rest, ...(!counted && n !== 0 && { n }), ...(posts.length && { posts: Object.fromEntries(posts.map((u) => [u, true])) }) }
    if (!Object.values(out[k]).some((v) => v !== undefined)) delete out[k]
  }
  return out
}
/**
 * The one rule for the medal cards: once the history holds a medal, or held one before (an earlier history), they say what it counts;
 * else they are counted by hand, and stay. A post entered by hand goes with neither: it keeps a place no month's post takes, until it
 * is entered at its month or taken out (Codex 13 and 14, 2026-12-30).
 */
export function bindMedals(record, before = record._dm?.h) {
  if ([record._dm?.h, before].some(hasMedal)) writeMedals(record, byHand(record, before))
}
/** Writes the medal cards from what was entered by hand (byHand) and what the record's history counts, where they say otherwise. */
export function writeMedals(record, hand) {
  const counted = hasMedal(record._dm?.h)
  const months = monthPosts(record._dm?.h)
  for (const [k, { n, cl_n }] of Object.entries(medalCounts(record._dm?.h))) {
    const { n: own = 0, posts = {}, ...rest } = hand[k] ?? {}
    let i = 0
    for (const u of Object.keys(posts)) {
      if (counted && months.has(u)) continue
      while (cl_n[i]) i++
      cl_n[i] = u
    }
    const to = { ...rest, n: counted ? n : own, cl_n }
    // counted by hand, a post may stand at any place: only what it says matters
    const says = ({ n, cl_n, ...x } = {}) =>
      JSON.stringify([
        n || 0,
        counted
          ? { ...cl_n }
          : slotsOf(cl_n)
              .map((j) => cl_n[j].trim())
              .sort(),
        x,
      ])
    if (says(record[k]) !== says(to)) record[k] = to
  }
}
/** The Siege runs an older report still holds as counters (c), each as the wave it reached. */
export const OLD_WAVES = [
  ['s25', 25],
  ['s20', 20],
  ['s15', 15],
  ['s10', 10],
  ['s5', 5],
]
export const oldWaves = (c) => OLD_WAVES.flatMap(([k, wave]) => Array(Math.min(Math.max(parseInt(c?.[k], 10) || 0, 0), 99)).fill(wave))
const EMPTY = Object.freeze({})

// The way up the ranks: a rank's line "Previous rank: X · …" names the one before it.
const RANKS = ALL.filter((a) => a.track === 3 && RANK_TIER[a.k])
export const PREV = Object.fromEntries(
  RANKS.map((a) => {
    const n = /^Previous rank: ([^·]+?)\s*(?:·|$)/.exec(a.s || '')?.[1]
    return [a.k, n && RANKS.find((b) => b.n === n)?.k]
  }).filter(([, p]) => p),
)
/** A requirement as an object: the catalogue writes one that is only its text as that text. */
export const asReq = (x) => (typeof x === 'string' ? { t: x } : x)
/**
 * The accolades a row asks for, of those it lists (a). build: the card whose Build class (its cls) picks the one of that class;
 * while that names no class the row asks for none of them, and only its Totalum (all) meets it. S(k) → an entry.
 */
export function askedOf(x, S) {
  if (x.crew) return x.a.filter((k) => !ownCompany(BY[k], S)) // your own company has no tracker of its own: it is the one you play with
  // builds: one accolade per build that card filed, by the build's class; two builds of one class ask for it twice
  if (x.builds)
    return buildClasses(S(x.builds)).flatMap((c) => {
      const latin = CLASSES.find(([n]) => n === c)?.[1]
      return x.a.filter((k) => latin && k.endsWith(latin))
    })
  if (!x.build) return x.a || []
  const latin = CLASSES.find(([c]) => c === S(x.build).cls)?.[1]
  return latin ? x.a.filter((k) => k.endsWith(latin)) : []
}
/** The Build classes of a card that keeps its builds as runs (builds: Peritus Comperio): each run's, or the card's own while
 * it is earned with no run on file. A run without a class is no build of a known class. */
export const buildClasses = (s) => (s.runs?.length ? s.runs.map((r) => r.cls) : s.on ? [s.cls] : []).filter(typed)
/** Whether b is the tracker of the member's own company (Sergeant-at-Arms' companies): hidden, counted nowhere, its data kept. */
export const ownCompany = (b, S) => !!b?.company && S('_me').co === 'co' + b.company
/**
 * A company's own requirements replace the Legion's for its members (only: n on a row, Company Champion and Ancient; user,
 * 2026-12-28): whether row i is not the member's, by their company (_me.co). Off, it is not on the card, counted, asked or posted.
 */
// gone: a row no longer asked (user, 2026-12-28), kept in its place as rows are stored by index; it counts for no one
export const offRow = (a, i, S) => {
  if (asReq(a.req[i]).gone) return true
  const mine = +String(S('_me').co || '').replace(/^co/, '') || 0
  const only = asReq(a.req[i]).only
  return only ? only !== mine : !!mine && a.req.some((y) => asReq(y).only === mine)
}
/** The rows as offRow leaves them, in their places (an empty row for one that is off): for what reads them by index (contestOf). */
export const shownReq = (a, S) => (a.req || []).map((x, i) => (offRow(a, i, S) ? {} : x))
/** A tracker's title: one of your own company (company 0) names it, "4th Company · Team 1", from the companies' trackers. */
export const titleOf = (a, S) => [a.company === 0 && ALL.find((b) => b.company && 'co' + b.company === S('_me').co)?.t, a.t || a.n].filter(Boolean).join(' · ')
/** The two Siege maps, [name, emoji]: a row that asks for a Siege (siegeRow) may be run on either (user, 2026-12-22). */
export const SIEGE_MAPS = [
  ['Fortress', 'SiegeFortress'],
  ['Hive', 'SiegeHive'],
]
/** Whether a row asks for a Siege run: its own text names one (not a tick row such as Completur Facta's category). */
export const siegeRow = (x) => !x.tick && /\bSiege\b/.test(x.t || '')
/** The map a row was run on (sm, by row), only one of SIEGE_MAPS. */
export const mapOf = (s, i) => SIEGE_MAPS.find(([n]) => n === s?.sm?.[i])
/** Whether a field says anything: a text of spaces, as an import may bring, is an empty one. */
export const typed = (v) => typeof v === 'string' && v.trim() !== ''
/** A counter's links (cl_n, …) by place: the places 0…max-1 that hold something, in order; max is the counter's own (a run
 * card's cl_n follows its runs and has none). Any other key (an import may bring "note", "02") is no place: no field, no report. */
export const slotsOf = (o, max = Infinity) =>
  Object.keys(o || {})
    .filter((i) => /^(0|[1-9]\d*)$/.test(i) && +i < max && typed(o[i]))
    .map(Number)
    .sort((x, y) => x - y)

/**
 * A row the rules meet by themselves (another card, a rank, a time, the Draconis Medals): it takes no report, what meets it
 * proves it (user, 2026-12-18), and a report stored on it from before is neither shown nor posted. Not a row that reports meet
 * too (cls, rep) or a screenshot (shot: Reliquii without the Totalum), a count Discord checks, or one with several reports.
 */
export const autoRow = (x) =>
  !x.cls && !x.rep && !x.shot && !x.discord && !x.links && !!(x.a || x.all || x.held || x.min || x.co || x.dm || x.met || x.times || x.cat || x.or)
const some = (o, ok = Boolean) => Object.values(o || {}).some(ok)

/** Ranks only a Discord role can grant (Legion Command, High Command): never ticked by hand, only by the role check. */
export const ROLE_ONLY = new Set(CATS.filter((c) => c[0] === 'rklegion' || c[0] === 'rkhigh').flatMap((c) => c[2].flatMap((sec) => sec[2].map((a) => a.k))))

/**
 * On a card whose operations their reports tick (linkTicks), of the entries keys: every whole report ticked, where the quota has room.
 * A draft put back after a 409, or a report finished while the quota was full and room made later, left a report without its tick
 * (Codex, 2026-12-25). More ticks than the card takes (two devices each adding one that fitted alone): the first that fit stay,
 * the others keep their reports, not counted. Else no tick is taken away: an older one by hand stays. Writes the record.
 */
export function bindLinkTicks(record, keys) {
  for (const k of keys) {
    const a = BY[k]
    const s = record[k]
    if (!a || !s || !linkTicks(a)) continue
    const on = msOf(a).filter((i) => s.m?.[i])
    const kept = {}
    for (const i of on) if (!opFull(a, { m: kept }, i)) kept[i] = true
    if (Object.keys(kept).length < on.length) s.m = kept
    for (const i of msOf(a)) if (!s.m?.[i] && isLink(s.l?.[i]) && !opFull(a, s, i)) s.m = { ...s.m, [i]: true }
  }
}

/** The ranks whose held mark follows the Discord roles: the role-only ones, and every rank DOCKET_ROLES gives a role. */
export const roleRanks = (tracked = []) => new Set([...ROLE_ONLY, ...tracked.filter((k) => ALL.some((a) => a.k === k && a.track === 3))])

/** Sets each role-bound rank's held mark to what the Discord roles prove (verified: a Set of keys). Writes the record. */
export function bindRoleRanks(record, verified, ranks = ROLE_ONLY) {
  for (const k of ranks) {
    const on = verified.has(k)
    if (!!record[k]?.on === on) continue
    if (on) record[k] = { ...record[k], on: true }
    else delete record[k].on
  }
}

/** Applications are signed by the signed-in Discord account: a mention pings and shows the current name. */
export function bindApplicant(record, id) {
  if (!/^\d+$/.test(id || '') || record._me?.applicant === `<@${id}>`) return
  record._me = { ...record._me, applicant: `<@${id}>` }
}

/**
 * Nitro (4,000-character messages) follows the Discord account: premium type 2 is Nitro (Basic and none are not).
 * A member who said "I have Nitro" in a post window (nitroSaid) keeps it. Unknown (an older sign-in) keeps the record.
 */
export function bindNitro(record, premiumType) {
  if (!Number.isInteger(premiumType)) return
  const nitro = premiumType === 2 || !!record._me?.nitroSaid
  if (!!record._me?.nitro === nitro) return
  record._me = { ...record._me, nitro }
}

/** "Currently serving in the Deathwatch" follows the Deathwatch roles (true or false); unknown keeps the record. */
export function bindDeathwatch(record, serving) {
  if (typeof serving !== 'boolean' || !!record._me?.dw === serving) return
  record._me = { ...record._me, dw: serving }
}

/**
 * Sets the member's company to the one their Discord role names (a number). The date joined belongs to the old company,
 * so a change drops it: a role does not say since when. Roles read that name none (null) take an imported company away, as
 * it would pick the company's own requirements (Codex 18, 2026-12-28); what is ticked stays. Unknown (undefined) keeps it.
 * Writes the record.
 */
export function bindCompany(record, company) {
  if (company === null) {
    if (!record._me?.co) return
    record._me = { ...record._me }
    delete record._me.co
    delete record._me.coSince
    return
  }
  const co = 'co' + company
  if (!CATS.some(([id]) => id === co) || record._me?.co === co) return
  record._me = { ...record._me, co }
  delete record._me.coSince
}

/** Irae Draconis and Numquam Amicus, each with the same run by class, in the order of CLASSES: one card, each its own record. */
// a card with its seven classes, shown in its place on the page: the Irae and Numquam by class, and the Reliquii by class
export const BY_CLASS = ['irae', 'numquam', 'reliquii'].map((k) => [BY[k], ...CLASSES.map(([, latin]) => BY[k + latin])])
export const familyOf = (k) => BY_CLASS.find((f) => f.some((a) => a.k === k))

/** The game's difficulties, lowest first. */
export const DIFS = ['Minimal', 'Average', 'Substantial', 'Ruthless', 'Lethal', 'Absolute']
/**
 * The lowest difficulty a card's operations may be run on, from the difficulties its own text names, Siege runs left out
 * ("Absolute Siege", "Siege Wave 25 on Substantial": no operations); a class version that names none takes its family's.
 * Unknown (no entry) where neither names one: its reports then count nowhere a difficulty is asked. `dif` on a card says
 * it outright (user, 2026-12-20: Ultrix Probatus, Ultimi Finis Obluctor and the class Peritus, run on Absolute).
 */
export const DIF_OF = (() => {
  const D = 'Minimal|Average|Substantial|Ruthless|Lethal|Absolute'
  const siege = new RegExp(`\\b(?:${D}) Siege\\b|Siege(?: to)? Wave \\d+ on (?:\\{\\w+\\} )?(?:${D})`, 'g')
  const low = (a) =>
    Math.min(
      ...[
        ...JSON.stringify(a)
          .replace(siege, '')
          .matchAll(new RegExp(`\\b(${D})\\b`, 'g')),
      ].map((m) => DIFS.indexOf(m[1])),
    )
  const out = {}
  for (const a of ALL.filter((b) => b.ms)) {
    const d = [DIFS.indexOf(a.dif), low(a), low(familyOf(a.k)?.[0] || {})].find((x) => Number.isFinite(x) && x >= 0)
    if (d !== undefined) out[a.k] = d
  }
  return out
})()
/** The guild's operations-reports channel: a report is a message there. */
export const OPS_REPORTS = REPORTS.ops[1]
/**
 * A message in the operations-reports channel, from its link: its id (one report however its link is written) and when it
 * was posted (a snowflake carries its time). null for any other link: another channel, a picture, a page.
 */
// Discord's own hosts only, and the message's path and nothing after it but a slash, a query or an anchor. Read through URL,
// so case and the default port make no other message (Codex, 2026-12-27: Discord.com, discord.com:443)
const HOST = /^(?:(?:www|ptb|canary)\.)?discord(?:app)?\.com$/
const PATH = /^\/channels\/\d{15,20}\/(\d{15,20})\/(\d{15,20})\/?$/
// [channel, message] of a Discord message link, else null
function messageOf(u) {
  // the one check of a link (isLink): "https:/…" (Codex 13) and "HTTPS://…" (Codex 28) are none on the card, so none here
  if (!isLink(u)) return null
  let url
  try {
    url = new URL(u.trim())
  } catch {
    return null
  }
  const m = url.protocol === 'https:' && !url.port && !url.username && !url.password && HOST.test(url.hostname) && PATH.exec(url.pathname)
  return m ? [m[1], m[2]] : null
}
const pathOf = (u) => {
  try {
    return new URL(u.trim()).pathname
  } catch {
    return ''
  }
}
/**
 * The places of a row of several reports that count as posts, the one answer for card, step and post: a whole link, each message
 * once (Codex 17, 2026-12-28: one report fifty times was fifty), and in a grouped row (per) only within its group's places
 * (Codex 24: a thirteenth report past Master of Arms' twelve filled a group). A row of kills (opsWith) lists one report once per kill.
 */
export function countedAt(x, list) {
  const twins = new Set(x.opsWith ? [] : twinsOf(list))
  // a place below links lies in its own group, so a group never holds more than its share
  return list.flatMap((u, j) => (isLink(u) && !twins.has(j) && (!x.per || j < x.links) ? [j] : []))
}
// a place a row shows a field for: a grouped row's own places (per: below links), any other row's every one; what an import put
// past them stays stored, and is neither asked for nor warned about (Codex 30)
const shownAt = (x, j) => !x.per || j < x.links
/** The places of a row that repeat an earlier post, among those it shows; none on a row of kills (opsWith). */
export const twinsIn = (x, list) => (x.opsWith ? [] : twinsOf(list).filter((j) => shownAt(x, j)))
/** The first place of a row it shows that holds something but no whole link, else -1. */
export const unfinishedIn = (x, list) => list.findIndex((u, j) => shownAt(x, j) && typed(u) && !isLink(u))
/** How many different posts a row of several reports holds (countedAt). */
export const postsIn = (x, list) => countedAt(x, list).length
/** The places of a list of links that repeat an earlier whole link's message, however it is written (Praeceptor's builds, Codex 2026-12-26). */
export function twinsOf(list) {
  const seen = new Set()
  return list.flatMap((u, j) => {
    if (!isLink(u)) return []
    const id = postId(u)
    return seen.has(id) ? [j] : (seen.add(id), [])
  })
}
// a message path is that message whatever stands before it (a port, a user name: Codex 14) or after it (a slash, a query)
export const postId = (u) => messageOf(u)?.[1] ?? PATH.exec(pathOf(u))?.[2] ?? u.trim()
/**
 * The operations of an entry whose report is a message an earlier operation of the card holds already, however its link is
 * written, each to that first one (Map). One report proves one operation (Codex 01, 2026-12-29: one link with a slash added
 * ticked two and made Dominus ready): progress, quotas, step, card and post leave the twin out.
 */
export function opTwins(a, s) {
  const first = new Map()
  const out = new Map()
  for (const i of msOf(a)) {
    if (!isLink(s?.l?.[i])) continue
    const id = postId(s.l[i])
    if (first.has(id)) out.set(i, first.get(id))
    else first.set(id, i)
  }
  return out
}
/** The ticked operations of an entry that count: not one whose report is another's (opTwins). */
export const opsOn = (a, s) => {
  const twins = opTwins(a, s)
  return msOf(a).filter((i) => s?.m?.[i] && !twins.has(i))
}
export function reportOf(u) {
  const m = messageOf(u)
  return m && m[0] === OPS_REPORTS ? { id: m[1], at: Number((BigInt(m[1]) >> 22n) + 1420070400000n) } : null
}

/** Whether an item has a ribbon: not what is only tracked (1 Irae Draconis by class, 2 the Artefacts, 4 the Oaths). */
export const hasRibbon = (a) => !a.track || a.track === 3

/** The operations an item lists, as mission indices. ms: true is every mission of the game. */
export const msOf = (a) => (a.ms === true ? MISSIONS.map((_, i) => i) : a.ms || [])
// The operations of a card in the new design (hero; large rows where its post names the maps, verify.ops, else the small ones; user
// 2026-12-24): each is met by its whole report alone, with no tick by hand. The link ticks m, emptied or unfinished it takes the tick
// back; the next step leads to the report.
// a tracker drawn inside such a card too (the Dragonguard teams; Codex 2026-12-25). Not the personal deeds (Every Operation Solo): old design
export const linkTicks = (a) => !!(a.hero || BY[a.in]?.hero) && msOf(a).length > 0
// an operation's field (data-at): its tick, or its report where that alone ticks it
export const opAt = (a, i) => (linkTicks(a) ? 'l-' : 'm-') + i

/** Whether one more operation is too many on an entry s: it has as many as the card needs, or as many of that enemy as a row asks. */
export function opFull(a, s, i) {
  const all = msOf(a)
  const on = opsOn(a, s)
  const need = a.need || all.length
  if (on.length >= need) return true
  // the enemy rows (foe + n) must still fit into what is left once i is ticked: 2 + 2 of 4 is a quota of each, 4 + 4 of 9
  // leaves one free for either enemy or for an operation of none
  const after = [...on, i]
  const short = (a.req || []).reduce((t, x) => t + (x.foe ? Math.max(0, (x.n || 1) - after.filter((j) => FOE[MISSIONS[j][0]] === x.foe).length) : 0), 0)
  return short > need - after.length
}

/** The accolades a cat row counts: those of a category, or of the member's own company ('mine', from their role). */
export const catOf = (x, S) =>
  (CATS.find(([id]) => id === (x.cat === 'mine' ? S('_me').co : x.cat))?.[2] || []).flatMap((s) => s[2]).filter((a) => !a.track && !a.nocheck)

/**
 * The rules that read other cards' insides. met: that card's rows are met (n of
 * them, default all), held or not; times: [card, earned this
 * often]; cat: accolades of a category held (n of them, default all).
 */
function metBy(x, { S, done, rOn }) {
  if (x.met) {
    const b = BY[x.met]
    return b.req.filter((_, i) => rOn(b, i)).length >= (x.n || b.req.length)
  }
  if (x.times) return (S(x.times[0]).n || 0) >= x.times[1]
  if (x.cat) {
    const list = catOf(x, S)
    return list.length > 0 && list.filter(done).length >= (x.n || list.length)
  }
  return false
}

/**
 * Whether the member did something on card a themselves, by its entry s: an operation or row ticked, a report begun, a name,
 * time, count or run. Not what only says how the card is shown (star, class), what a former grant left (date, post),
 * or a proctor's mark without its operation, which no one sees.
 */
// off: a row that is not the member's (offRow: another company's own) begins nothing (Codex 21)
export function begun(a, s, off = () => false) {
  const run = (x) => !!x && (some(x.m) || some(x.l, typed) || [x.t, x.team].some(isNamed) || [x.d, x.u].some(typed))
  return (
    msOf(a).some((i) => s.m?.[i] || typed(s.l?.[i])) ||
    // a report kept from before on a row that takes none (autoRow, tick) is not shown, and so begins nothing
    (a.req || []).some(
      (x, i) => !off(i) && (s.r?.[i] || [!autoRow(asReq(x)) && !asReq(x).tick && s.rl, s.rs, s.rn, s.sm].some((f) => typed(f?.[i])) || some(s.ll?.[i], typed)),
    ) ||
    isNamed(s.team) ||
    [s.u, s.note].some(typed) ||
    [['n'], ...(a.ctr || [])].some(([c]) => s[c] > 0 || some(s['cl_' + c], typed)) ||
    some(s.runs, run) ||
    some(s.byCls, run) || // the classes or teams not shown now
    some(s.wk, (n) => n > 0) || // and its kills waiting for a report
    some(s.mb, (b) => !!b && (typed(b.w) || some(b.ops, (o) => !!o && (typed(o.u) || !!o.c || o.m != null))))
  )
}

export function createRules(record, { now = Date.now, find } = {}) {
  const S = (k) => (record && record[k]) || EMPTY
  const done = (a) => (a.nocheck ? (S(a.k).n || 0) > 0 : !!S(a.k).on)

  // over = keys this accolade outranks (a partial order, as in Siege). Within an exclusive chain (x), an earned
  // accolade supersedes every one listed after it.
  function supBy(a) {
    const o = ALL.find((b) => b.over && b.over.includes(a.k) && S(b.k).on)
    if (o) return o
    if (!a.x) return null
    const chain = ALL.filter((b) => b.x === a.x)
    const top = chain.find((b) => S(b.k).on)
    return top && chain.indexOf(top) < chain.indexOf(BY[a.k]) ? top : null
  }

  // A rank the member went through on the way to one they hold: that held rank. Certain: the chain of "Previous
  // rank", but not back from Battle Brother to Scout (only the 7th Company's way) nor to Recruit (an interest role); and
  // Battle Brother under any higher rank but the Scout Sergeant's.
  function passedBy(a) {
    if (a.track !== 3 || !RANK_TIER[a.k] || done(a)) return null
    for (const h of RANKS) {
      if (!done(h)) continue
      if (a.k === 'rkBattleBrother' && RANK_TIER[h.k] > RANK_TIER[a.k] && h.k !== 'rkScoutSergeant') return h
      for (let c = h.k; (c = c === 'rkBattleBrother' ? null : PREV[c]) && c !== 'rkRecruit';) if (c === a.k) return h
    }
    return null // the Service Record (_sr) is off the page (user, 2026-12-20): what a record keeps of it counts for nothing
  }

  // Whole days from a YYYY-MM-DD date to today; -1 without a date.
  function ageDays(iso) {
    if (!iso) return -1
    const [y, m, d] = iso.split('-').map(Number)
    const n = new Date(now())
    return Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(y, m - 1, d)) / 864e5)
  }

  // The first month with Draconis Medal points: how long the member has been active on the server.
  function dmFirst() {
    const h = (S('_dm').h || []).filter((e) => parseInt(e.p) > 0 && MONTHS.includes(e.mo))
    return h.map((e) => ({ ...e, t: new Date(+e.y, MONTHS.indexOf(e.mo), 1) })).sort((p, q) => p.t - q.t)[0] || null
  }

  // held (+ days): one of these ranks held for at least N days; min: this rank tier or higher.
  const heldFor = (x) =>
    (x.min ? ALL.filter((b) => RANK_TIER[b.k] >= RANK_TIER[x.min]) : x.held.map((k) => BY[k])).filter(
      (b) => b && done(b) && (!x.days || ageDays(S(b.k).date) >= x.days),
    )

  // co: in the member's company (or coId) for at least N days, from Settings.
  const coOk = (x) => {
    const me = S('_me')
    return !!me.co && (!x.coId || me.co === x.coId) && ageDays(me.coSince) >= x.co
  }

  // The accolade that meets a row naming b: b itself, else a held higher one (Immortalis Vigili for Obsidio Solituus). One of
  // an exclusive chain (x: Irae, Numquam …) counts only itself: such a row means the accolades it names.
  const standsFor = (b) => (done(b) ? b : b.x ? null : supBy(b))

  // A requirement that ticks itself. a: accolades that meet it (n of them, default 1); all: one accolade that meets
  // it alone (a Totalum covers its class accolades); cls: count classes, not accolades; or: any of several.
  function refOk(x) {
    if (metBy(x, { S, done, rOn })) return true
    if (x.opsBy) {
      // else the member's tick, once Discord shows the count; without the rank's date nothing tells which reports came after it
      const c = opsCount(x)
      return !c.undated && c.n >= c.need
    }
    if (x.or) return x.or.some(refOk)
    if (x.held || x.min) return heldFor(x).length > 0
    if (x.co) return coOk(x)
    if (x.dm) {
      const f = dmFirst()
      return !!(f && (now() - f.t) / 864e5 >= x.dm)
    }
    if (!x.a) return false
    if ([].concat(x.all || []).some((k) => BY[k] && done(BY[k]))) return true
    const held = askedOf(x, S)
      .filter((k) => BY[k] && standsFor(BY[k]))
      .map((k) => (x.cls ? k.replace(/^p(er|ro)/, '') : k))
    return (x.builds ? held.length : new Set(held).size) >= (x.n || 1) // builds: each build counts, of one class or not
  }

  // Whether the rules alone meet a row, whatever is ticked by hand: from the card's own brothers and operations, or refOk.
  const autoOn = (a, i) => {
    const x = asReq(a.req[i])
    // rows: the card's own rows it sums up, all ticked (Completur Facta's categories)
    if (x.rows) return x.rows.every((j) => !!S(a.k).r?.[j])
    // duo: the rank may be the partner's (Black Helm, user 2026-12-26): a partner named on the card meets it, as no brother's rank is checked
    if (x.duo && othersIn(S(a.k).team, S('_me').applicant, find).length) return true
    return x.mb ? brothersOk(S(a.k).mb, x) : x.foe ? foeOk(a, x) : x.proctor ? proctorOk(a, x) : refOk(x)
  }
  // a row of kills (opsWith: Warp Harvester's maps) is met by its reports alone, one per kill (user, 2026-12-23): a tick stored
  // there, once the last kill came in, never outlasts the reports taken out again
  const rOn = (a, i) => {
    const x = asReq(a.req[i])
    if (x.opsWith) return (S(a.k).ll?.[i] || []).filter(isLink).length >= x.links
    if (x.armoury && x.links) {
      // the build links alone, each post once (Codex, 2026-12-26: three posts, until command allows one for several builds)
      return postsIn(x, S(a.k).ll?.[i] || []) >= x.links
    }
    return !!S(a.k).r?.[i] || autoOn(a, i)
  }
  // foe + n: at least n ticked operations of the card fought against that enemy
  const foeOk = (a, x) => opsOn(a, S(a.k)).filter((m) => FOE[MISSIONS[m][0]] === x.foe).length >= (x.n || 1)
  // proctor: a ticked operation of that enemy, marked as witnessed by a proctor (pr)
  const proctorOk = (a, x) => opsOn(a, S(a.k)).some((m) => S(a.k).pr?.[m] && FOE[MISSIONS[m][0]] === x.proctor)
  // the rows that count as requirements: not one that only sums up others (rows), which would count them twice, nor one its tracker
  // holds (inTracker: a Dragonguard team's Siege run, which its crew row already waits for; user, 2026-12-22)
  // lines of a row above them (sub: Final Vault's events) count once, as that row (user, 2026-12-25)
  const counted = (a) =>
    (a.req || []).flatMap((x, i) =>
      asReq(x).sub || asReq(x).inTracker || offRow(a, i, S) || (asReq(x).rows && !asReq(x).rows.every((j) => asReq(a.req[j]).sub)) ? [] : [i],
    )
  const rCnt = (a) => counted(a).filter((i) => rOn(a, i)).length
  const rAll = (a) => counted(a).length

  // 0..1 from ticked operations, requirements and counted steps.
  function prog(a) {
    if (done(a)) return 1
    const s = S(a.k)
    const ms = msOf(a)
    const need = a.need || ms.length
    let n = 0
    let d = 0
    if (ms.length) {
      n += Math.min(opsOn(a, s).length, need)
      d += need
    }
    if (a.req) {
      n += rCnt(a)
      d += rAll(a)
    }
    for (const [c, , max, counted] of a.ctr || []) {
      if (!counted) continue
      n += Math.min(s[c] || 0, max)
      d += max
    }
    return d ? n / d : 0
  }

  /**
   * 'earned' | 'sup' (outranked by an earned one) | 'passed' (a rank on the way to a held one) | 'legacy' (no longer awarded,
   * and not earned: nothing to go for, whatever was begun) | 'prog' (begun by the member) | 'open', which may be met in part by ranks and other accolades: how far it is says prog().
   */
  function status(a) {
    if (done(a)) return 'earned'
    if (supBy(a)) return 'sup'
    if (passedBy(a)) return 'passed'
    if (a.legacy) return 'legacy'
    return begun(a, S(a.k), (i) => offRow(a, i, S)) ? 'prog' : 'open'
  }

  /** The highest earned rank with a tier, or null. */
  const topRank = () => ALL.filter((a) => RANK_TIER[a.k] && done(a)).reduce((b, a) => (!b || RANK_TIER[a.k] >= RANK_TIER[b.k] ? a : b), null)

  /**
   * What a "Completed N … operations recorded in Operations Reports" row (`opsBy`) finds on the cards: every link to a
   * message in the operations-reports channel on an operation, each message once (one run on three cards is one operation), of the enemy the row asks (a mixed operation,
   * with no entry in FOE, only where it asks none), on a card whose lowest difficulty is at least the row's, posted since
   * the date it names (a rank's held-since date, or a day). Enough of them meet the row (user, 2026-12-20); fewer leave it to
   * the member's tick, as Discord holds more.
   */
  function opsCount(x) {
    const want = x.opsBy
    const since = want.since && (/^\d{4}-/.test(want.since) ? want.since : S(want.since).date)
    const from = since ? new Date(since + 'T00:00').getTime() : null
    // every list of operation links on the cards: the run being made, and the runs saved
    const lists = []
    for (const a of ALL) {
      if (!a.ms) continue
      const s = S(a.k)
      lists.push([a, s.l, {}])
      // the classes filed away on the card (byCls, '' for Mixed classes) count too: the class shown is only the one being run (Codex 18)
      for (const [cls, b] of Object.entries(s.byCls || {})) lists.push([a, b?.l, { cls }])
      ;(s.runs || []).forEach((r, j) => lists.push([a, r.l, { run: j + 1 }]))
    }
    // A message's operation, whatever order the lists are read in (Codex 09, 12-14, 2026-12-29): within one list the first in the
    // card's order, as the card and the post take it (opTwins: any whole link, whatever its channel, Codex 16); linked to different
    // operations in different lists (a run, a class, another card) it is in doubt and counts nowhere until settled, so saving a run
    // or picking a class changes nothing. An operation the card does not list is not on it (l[m] reads "1", not "01": Codex 16).
    const opOf = new Map()
    const placed = lists.flatMap(([a, l, where]) => {
      const seen = new Set()
      return msOf(a).flatMap((m) => {
        if (!isLink(l?.[m])) return []
        const id = postId(l[m])
        if (seen.has(id)) return []
        seen.add(id)
        opOf.set(id, opOf.has(id) && opOf.get(id) !== m ? null : m)
        return [{ a, m, id, where, u: l[m].trim(), rep: reportOf(l[m]) }]
      })
    })
    const found = new Map()
    const doubt = new Set()
    let unknown = 0
    for (const { a, m, id, u, rep } of placed) {
      if (!rep) continue // only a message in the operations-reports channel counts
      if (want.foe && FOE[MISSIONS[m][0]] !== want.foe) continue
      if (want.dif && !(a.k in DIF_OF)) {
        if (opOf.get(id) !== null) unknown++ // the row asks a difficulty the card does not name
        continue
      }
      if (want.dif && DIF_OF[a.k] < DIFS.indexOf(want.dif)) continue
      if (from !== null && rep.at < from) continue
      if (opOf.get(id) === null) doubt.add(id)
      else if (!found.has(id)) found.set(id, { u, op: MISSIONS[m][0], k: a.k, at: rep.at })
    }
    const list = [...found.values()].sort((p, q) => q.at - p.at)
    // a report in doubt that this row would count: every place it stands, to settle it there (Codex 15); the field where it is the
    // card's own list (l-m), else the card (a saved run, a class filed away, Mixed classes too: Codex 17)
    const inDoubt = [...doubt].map((id) =>
      placed.filter((p) => p.id === id).map(({ a, m, where }) => ({ k: a.k, op: MISSIONS[m][0], ...where, at: where.run || 'cls' in where ? '' : 'l-' + m })),
    )
    return { n: list.length, need: want.n, list, unknown, undated: !!want.since && !since, doubt: inDoubt }
  }

  return { S, done, supBy, passedBy, standsFor, heldFor, dmFirst, refOk, autoOn, rOn, rCnt, rAll, prog, status, topRank, ageDays, opsCount }
}

/**
 * Each Totalum → the accolades it is made of, as its requirements name them: its one role replaces theirs. Vigilia
 * Mortis is the Deathwatch's.
 */
export const TOTALUM = Object.fromEntries(['proTotalum', 'perTotalum', 'domTotalum', 'vigilia'].map((k) => [k, BY[k].req.flatMap((x) => x.a || [])]))

/**
 * The honours a member's Discord roles prove (Ready to submit, the banner, Earned by). The guild keeps only the highest role of a ladder,
 * so a held role also proves what it covers: what an accolade outranks (over), the lower rungs of its exclusive chain
 * (x), and, for a Totalum, the accolades it is made of. A rank proves only itself. → a Set of item keys.
 * ladders: false leaves out what a higher rung covers (the card's Verified mark: the role itself, or its Totalum's parts).
 */
export function provenBy(heldKeys, { ladders = true } = {}) {
  const proven = new Set()
  const add = (k) => {
    if (proven.has(k) || !BY[k]) return
    proven.add(k)
    const a = BY[k]
    if (ladders) for (const o of a.over || []) add(o)
    if (ladders && a.x) {
      const chain = ALL.filter((b) => b.x === a.x)
      chain.slice(chain.indexOf(a) + 1).forEach((b) => add(b.k))
    }
    for (const o of TOTALUM[k] || []) add(o)
  }
  heldKeys.forEach(add)
  return proven
}
