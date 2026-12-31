// What a member changed and the server does not have yet, as { item key: { was, mine } }: the entry they started from and
// the entry they made of it, either missing if there was none. With both, a change can be put into a record that another
// device changed meanwhile: only the fields changed here go in. Pure.
// The medal cards stand there as entered by hand alone (byHand in rules.js): what the medal history counts on them is no change of its
// own, and is counted anew from the history as merged (putChanges). So a count by hand is never taken for a counted one, and a post is
// known by itself, not by its place, which another device's month moves (Codex 8, 11, 16 and 17, 2026-12-30).
import { BY, byHand, hasMedal, linkTicks, MEDAL_CARDS, OLD_WAVES, oldWaves, plainMonths, twinsOf, writeMedals } from './rules.js'

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
// The database hands a record back with its keys in another order, so order does not count.
export const sorted = (_, v) =>
  isObject(v)
    ? Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      )
    : v
export const same = (a, b) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted)
const isEmpty = (v) => v === undefined || (isObject(v) && Object.values(v).every(isEmpty))
const full = (v) =>
  isObject(v)
    ? Object.fromEntries(
        Object.entries(v)
          .filter(([, x]) => !isEmpty(x))
          .map(([k, x]) => [k, full(x)]),
      )
    : v
/** Whether both say the same: an entry, or a list of ticks, left empty is like a missing one. */
export const saysSame = (a, b) => (isEmpty(a) && isEmpty(b)) || same(full(a), full(b))
const keysOf = (...objects) => [...new Set(objects.flatMap((o) => Object.keys(o ?? {})))]
// Objects, some perhaps missing: these go field by field. Anything else is one value.
const byField = (all) => all.some(isObject) && all.every((v) => v === undefined || isObject(v))

const changedKeys = (a, b) => keysOf(a, b).filter((k) => !same(a?.[k], b?.[k]))

const differing = (base, record) => Object.fromEntries(changedKeys(base, record).map((k) => [k, { was: base[k], mine: record[k] }]))
/** The entries in which `record` differs from `base`. */
export const changesFrom = (base, record) => differing(byHand(base), byHand(record))

/** What such changes touch, as [item key, field]; a contest row as [item key, 'rs', row]. */
export const placesOf = (changes) =>
  Object.entries(changes).flatMap(([k, { was, mine }]) =>
    changedKeys(was, mine).flatMap((f) => {
      const rows = f === 'rs' || f === 'r' ? changedKeys(was?.[f], mine?.[f]) : []
      const scored = rows.filter((i) => isScored(k, i)).map((i) => [k, 'rs', i])
      return scored.length === rows.length && rows.length ? scored : [...scored, [k, f]]
    }),
  )

// Fields that only mean something together: the ticks and links of the class chosen, the date joined with its company.
// When the first one differs, they go as one.
const TOGETHER = { _me: ['co', 'coSince'], any: ['cls', 'byCls', 'm', 'l', 'pr', 'team'] }
// Not where the class only says which accolade a row asks for (build): the trials beside it stay whatever it is.
const togetherOf = (k) => TOGETHER[k] ?? (BY[k]?.req?.some((x) => x.build) ? [] : TOGETHER.any)
// On a card whose reports tick its operations (linkTicks): an operation's tick, report and proctor mark only mean something
// together, so they go as one, operation by operation. Field by field, a tick or a proctor mark could land beside another
// device's report (Codex, 2026-12-25).
const OP = ['m', 'l', 'pr']
const pick = (v, fields) => Object.fromEntries(fields.filter((f) => v?.[f] !== undefined).map((f) => [f, v[f]]))

// a list as an object by position, for merge
const byPlace = (v) => v && Object.fromEntries(v.map((x, i) => [i, x]))
// the medal history's entries by their ids (plainMonths), never like a number: an object would put that first; null for what is no list
const byId = (v) => (v === undefined || Array.isArray(v) ? Object.fromEntries((v ?? []).map((r) => ['#' + r.id, r])) : null)
// The Draconis report as its page fills it in by itself (DM in engine.js): an imported number as text, a counter not there as 0, no
// waves as an empty list, the Siege counters of before as waves (Codex 12). That is no change of the member's, so the sides are
// compared in one form: else an old month went over the one another device had corrected (Codex 9, 2026-12-30). null: unsure (oneSave),
// and stays so.
function plainReport(d) {
  if (!isObject(d)) return d
  const out = { ...d }
  const old = (k) => OLD_WAVES.some(([x]) => x === k)
  if (isObject(d.c))
    out.c = Object.fromEntries(
      Object.entries(d.c)
        .map(([k, v]) => [k, v === null ? v : Math.max(0, +v || 0)])
        .filter(([k, v]) => v !== 0 && !old(k)),
    )
  if (Array.isArray(d.h)) out.h = plainMonths(d.h)
  if (d.w === undefined || Array.isArray(d.w)) {
    out.w = [...(d.w ?? []).map((v) => parseInt(v, 10)).filter((v) => v > 0), ...oldWaves(d.c)]
    if (!out.w.length) delete out.w
  }
  return out
}
// a card's runs by their ids, in their order; null where one has none (an older run) or two share one: then nobody can tell
// which run is which
const runIds = (v) => {
  const ids = Array.isArray(v) && v.every((x) => typeof x?.id === 'string' && x.id) ? v.map((x) => x.id) : null
  return ids && new Set(ids).size === ids.length ? ids.join('\n') : null
}

// The medal history of the three sides, entry by entry: field by field where all three have it; one entered on both sides for the same
// month, or taken out on one, goes whole. One medal a month: where only both sides together give a month its entries (two that met there, or
// one with the month of one side and the year of the other), those have the month they have here, with a clash (Codex 21, 2026-12-31).
const monthOf = (r) => r && r.mo + ' ' + r.y
function history([w, m, n], path, clashes) {
  m = metThere(w, m, n)
  const out = { ...n }
  for (const k of keysOf(w, m)) {
    if (w[k] && m[k] && n[k]) out[k] = merge(w[k], m[k], n[k], [...path, k], clashes)
    else if (!same(w[k], m[k])) {
      if (!same(n[k], w[k]) && !same(n[k], m[k])) clashes.push([...path, k])
      if (m[k]) out[k] = m[k]
      else delete out[k]
    }
  }
  const beside = (k) => Object.keys(out).filter((j) => monthOf(out[j]) === monthOf(out[k]))
  const met = (k) => [m, n].every((v) => beside(k).some((j) => monthOf(v[j]) !== monthOf(out[j])))
  // each turn gives at least one entry the month it has here, which may bring it beside another
  for (let k; (k = Object.keys(out).find(met));) {
    clashes.push([...path, k])
    for (const j of beside(k)) {
      if (m[j]) out[j] = { ...out[j], mo: m[j].mo, y: m[j].y }
      else delete out[j]
    }
  }
  return Object.values(out)
}

// Mine by their ids, but one new on both sides for the same month is the one there; sure: only with the same proof, which is
// the same post, however its link is written (Codex 26, 2026-12-31).
function metThere(w, m, n, sure) {
  const theirs = Object.keys(n).filter((k) => !w[k] && !m[k])
  return Object.fromEntries(
    Object.entries(m).map(([k, r]) => {
      const at = w[k] || n[k] ? -1 : theirs.findIndex((t) => monthOf(n[t]) === monthOf(r) && (!sure || twinsOf([r.u, n[t].u]).length))
      if (at < 0) return [k, r]
      const [t] = theirs.splice(at, 1)
      return [t, { ...r, id: n[t].id }]
    }),
  )
}
/**
 * The changes as this record takes them: a month entered on both sides is known by the id it has there. A draft put back keeps them so,
 * one still waiting (sure) where the proof is the same too, which is the same medal; with an id of its own that month was two medals
 * once the other device corrected it (Codex 24, 2026-12-31).
 */
export function asPut(record, changes, sure = false) {
  const { was, mine } = changes._dm ?? {}
  const sides = [was, mine, record._dm].map((v) => plainReport(v)?.h)
  if (!Array.isArray(sides[1]) || !sides.every(byId)) return changes
  const h = Object.values(metThere(...sides.map(byId), sure))
  return same(h, sides[1]) ? changes : { ...changes, _dm: { was, mine: { ...mine, h } } }
}

// Mechadendrite Expert's trials (rows with squad): a place's mission (tm), report (ll) and squad (sq) only mean something
// together, so they go as one, place by place; field by field, a report could land beside another device's mission (Codex,
// 2026-12-26). The card's other rows in these fields merge as before.
const SQ = ['tm', 'll', 'sq']
const atPlace = (v, f, i, p) => (f === 'll' ? (Array.isArray(v?.ll?.[i]) ? v.ll[i][p] || undefined : undefined) : v?.[f]?.[i]?.[p])
function trials([was, mine, now], rows, path, clashes) {
  const strip = (v) => v && Object.fromEntries(Object.entries(v).filter(([i]) => !rows.includes(i)))
  const out = Object.fromEntries(SQ.map((f) => [f, { ...merge(strip(was?.[f]), strip(mine?.[f]), strip(now?.[f]), [...path, f], clashes) }]))
  const rowOf = (v, i) => ({ tm: { ...v?.tm?.[i] }, ll: Array.isArray(v?.ll?.[i]) ? [...v.ll[i]] : [], sq: { ...v?.sq?.[i] } })
  for (const i of rows) {
    const places = keysOf(...[was, mine, now].flatMap((v) => SQ.map((g) => (g === 'll' && Array.isArray(v?.ll?.[i]) ? byPlace(v.ll[i]) : v?.[g]?.[i]))))
    let row = rowOf(now, i)
    let clash = false
    for (const p of places) {
      const [w, m, n] = [was, mine, now].map((v) => SQ.map((g) => atPlace(v, g, i, p)))
      if (same(w, m)) continue
      if (!same(n, w) && !same(n, m)) clash = true
      SQ.forEach((g, j) => {
        if (g === 'll') {
          while (row.ll.length <= +p) row.ll.push('')
          row.ll[+p] = m[j] ?? ''
        } else if (m[j] === undefined) delete row[g][p]
        else row[g][p] = m[j]
      })
    }
    // one mission in two places of an enemy's group (each side put it in another): that group goes as here, with a clash; the
    // other group keeps what both sides did (Codex, 2026-12-26)
    const x = BY[path[0]].req[+i]
    const n = x.links / x.per.length
    const here = rowOf(mine, i)
    for (let g = 0; g < x.per.length; g++) {
      const at = [...Array(n).keys()].map((j) => g * n + j)
      const missions = at.map((p) => row.tm[p]).filter((m) => m != null)
      if (new Set(missions).size === missions.length) continue
      clash = true
      for (const p of at) {
        for (const f of ['tm', 'sq']) here[f][p] === undefined ? delete row[f][p] : (row[f][p] = here[f][p])
        while (row.ll.length <= p) row.ll.push('')
        row.ll[p] = here.ll[p] ?? ''
      }
    }
    if (clash) clashes.push([...path, 'tm'])
    while (row.ll.length && !row.ll.at(-1)) row.ll.pop()
    for (const g of SQ) {
      if (g === 'll' ? row.ll.length : Object.keys(row[g]).length) out[g][i] = row[g]
      else delete out[g][i]
    }
  }
  return Object.fromEntries(SQ.map((f) => [f, Object.keys(out[f]).length || mine?.[f] !== undefined ? out[f] : undefined]))
}

function merge(was, mine, now, path, clashes) {
  if (same(was, mine)) return now
  const all = [was, mine, now]
  // a card's runs, where all three hold the same runs in the same order (by id, not by count: a run taken out and another
  // added keeps the count): run by run, field by field (one device's note beside another's link). Else the list goes whole.
  if (path[1] === 'runs' && path.length === 2 && runIds(was) !== null && runIds(was) === runIds(mine) && runIds(was) === runIds(now))
    return Object.values(merge(byPlace(was), byPlace(mine), byPlace(now), path, clashes) ?? {})
  // the medal history entry by entry (Codex, 2026-12-30: as one list, the other device's new medal was gone)
  if (path[0] === '_dm' && path[1] === 'h' && path.length === 2 && all.every(byId)) {
    const out = history(all.map(byId), path, clashes)
    return out.length || mine !== undefined ? out : undefined
  }
  // objects go field by field, a missing one like an empty one; a list or a value goes whole
  if (byField(all)) {
    const out = { ...now }
    const set = (k, v) => (v === undefined ? delete out[k] : (out[k] = v))
    let fields = keysOf(was, mine)
    const group = path.length === 1 ? togetherOf(path[0]) : []
    if (group.length && !all.every((v) => v?.[group[0]] === now?.[group[0]])) {
      const [w, m, n] = all.map((v) => pick(v, group))
      fields = fields.filter((k) => !group.includes(k))
      if (!same(w, m)) {
        if (!same(n, w) && !same(n, m)) clashes.push([...path, group[0]])
        for (const k of group) set(k, m[k])
      }
    }
    const bags = OP.every((f) => all.every((v) => v?.[f] === undefined || isObject(v[f]))) // else each goes whole, as any value
    if (path.length === 1 && BY[path[0]] && linkTicks(BY[path[0]]) && bags && fields.some((k) => OP.includes(k))) {
      fields = fields.filter((k) => !OP.includes(k))
      const unit = (v, i) => OP.map((f) => v?.[f]?.[i])
      for (const i of keysOf(...all.flatMap((v) => OP.map((f) => v?.[f])))) {
        const [w, m, n] = all.map((v) => unit(v, i))
        if (same(w, m)) continue
        if (!same(n, w) && !same(n, m)) clashes.push([...path, 'l'])
        OP.forEach((f, j) => {
          const bag = { ...out[f] }
          if (m[j] === undefined) delete bag[i]
          else bag[i] = m[j]
          set(f, Object.keys(bag).length || mine?.[f] !== undefined ? bag : undefined) // emptied here: gone, as merge leaves it
        })
      }
      // a bag changed here though no operation in it did (made empty here): as merge leaves it
      for (const f of OP) if (out[f] === undefined && mine?.[f] !== undefined && !same(was?.[f], mine[f])) set(f, {})
      // a bag taken out here, holding no operation (m: {}): gone, as merge leaves it, unless the other side put one in
      for (const f of OP) if (mine?.[f] === undefined && was?.[f] !== undefined && isObject(out[f]) && !Object.keys(out[f]).length) set(f, undefined)
    }
    const sqRows = path.length === 1 ? (BY[path[0]]?.req || []).flatMap((x, i) => (x.squad ? [String(i)] : [])) : []
    if (sqRows.length && SQ.every((f) => all.every((v) => v?.[f] === undefined || isObject(v[f]))) && SQ.some((f) => !same(was?.[f], mine?.[f]))) {
      fields = fields.filter((k) => !SQ.includes(k))
      const got = trials(all, sqRows, path, clashes)
      for (const f of SQ) set(f, got[f])
    }
    for (const k of fields) set(k, merge(was?.[k], mine?.[k], now?.[k], [...path, k], clashes))
    return Object.keys(out).length || mine !== undefined ? out : undefined
  }
  if (!same(now, was) && !same(now, mine)) clashes.push(path)
  return mine
}

const eachField = (all, fn) =>
  Object.fromEntries(
    keysOf(...all)
      .map((k) => [k, fn(...all.map((v) => v?.[k]))])
      .filter(([, v]) => v !== undefined),
  )

// In oneSave: the two saves had different values there.
const UNSURE = null

/**
 * Two saves from the same record (base), neither answered, as one: everything that either of them changed. Where both did,
 * and not alike, nobody can say later which value the server may have: UNSURE.
 */
export function oneSave(base, older, newer) {
  if (same(older, newer) || same(newer, base)) return older
  if (same(older, base)) return newer
  const all = [base, older, newer]
  return byField(all) ? eachField(all, oneSave) : UNSURE
}

// What to count an entry's change from: `base`, but as the save had it (sent) where that was undone since and the record
// (now) says it all the same, or may say it.
function undoneFrom(base, mine, sent, now) {
  if (same(base, mine) && (same(sent, now) || (sent === UNSURE && !same(now, mine)))) return sent
  const all = [base, mine, sent, now]
  if (!byField(all)) return base
  const out = eachField(all, undoneFrom)
  return base === undefined && !Object.keys(out).length ? base : out // a field taken out may have been the last one
}

// The Draconis report's history is undone entry by entry, as it is merged: another device's new month keeps none in it.
function undoneReport(all) {
  const was = undoneFrom(...all.map(plainReport).map((v) => (Array.isArray(v?.h) ? { ...v, h: byId(v.h) } : v)))
  return isObject(was?.h) ? { ...was, h: Object.values(was.h) } : was
}

// A tick beside a time or score belongs to that value: it was undone with it, and not where the record has another value.
function undoneTicks(was, k, [base, mine, sent, now]) {
  const rows = keysOf(base?.r, sent?.r, now?.r).filter((i) => isScored(k, i))
  if (!was || !rows.length) return was
  const r = { ...was.r }
  for (const i of rows) {
    const value = sent?.rs?.[i]
    const undone = same(base?.r?.[i], mine?.r?.[i]) && (value === UNSURE || same(value, now?.rs?.[i]))
    const on = (undone ? sent : base)?.r?.[i]
    if (on === undefined) delete r[i]
    else r[i] = on
  }
  return was.r || Object.keys(r).length ? { ...was, r } : was
}

/**
 * The changes, and what was undone since a save that got no answer: it is no change from the record before that save, but
 * it is one if the save arrived and another device built on it. later: what was changed after that save; record: the
 * server's. Where the record says neither, another device wrote there since, and nothing is left to undo.
 */
export function withUndone(changes, later, record) {
  const out = { ...changes }
  record = byHand(record)
  for (const [k, { was: sent, mine }] of Object.entries(later ?? {})) {
    const all = [Object.hasOwn(out, k) ? out[k].was : mine, mine, sent, record?.[k]]
    const was = k === '_dm' ? undoneReport(all) : undoneTicks(undoneFrom(...all), k, all)
    if (!saysSame(was, mine)) out[k] = { was, mine }
  }
  return out
}

// An entry's versions (all) field by field into one: leaf(versions of a field) says what it is there. What only means
// something together goes as one where the first of it differs.
function weave(all, leaf, k) {
  if (!byField(all)) return leaf(all)
  const group = k ? togetherOf(k) : []
  const as1 = group.length && !all.every((v) => same(v?.[group[0]], all[0]?.[group[0]]))
  const out = eachField(all, (...values) => weave(values, leaf))
  if (!as1) return out
  for (const f of group) delete out[f]
  return { ...out, ...leaf(all.map((v) => pick(v, group))) }
}

/**
 * What was changed by hand after drafts were put back counts, not what they had brought there. base: the server's record;
 * brought: with the drafts put back (back: their changes) in it; record: as it is now; waiting: the changes of the drafts
 * not decided yet. → { back: those changes with what was changed since on the same cards, rest: what else differs, changes:
 * all that was changed since, for when the server has those drafts }. Both count it from the server's record. Where a
 * waiting draft has the same field, each keeps its place in the row: it stays out of `back`.
 */
export function settle(base, brought, record, back, waiting) {
  ;[base, brought, record] = [base, brought, record].map((x) => byHand(x))
  const changes = differing(brought, record)
  const rest = { ...changes }
  back = back.map((c) => ({ ...c }))
  const put = (to, k, was, mine) => (saysSame(was, mine) ? delete to[k] : (to[k] = { was, mine }))
  for (const [k, { mine }] of Object.entries(changes)) {
    const own = back.filter((c) => Object.hasOwn(c, k))
    if (!own.length) continue
    const others = waiting.filter((c) => Object.hasOwn(c, k))
    const all = [base[k], brought[k], mine, ...[...own, ...others].flatMap((c) => [c[k].was, c[k].mine])]
    const changed = (v, i) => !same(v[3 + 2 * i], v[4 + 2 * i]) // by the draft i
    const byHand = (v) => !same(v[1], v[2]) && !others.some((_, i) => changed(v, own.length + i))
    // it goes into the last draft that has the field, else the last that has the card
    const into = (v, i) => byHand(v) && i === (own.findLastIndex((_, j) => changed(v, j)) + own.length) % own.length
    const versions = own.map((_, i) => [
      weave(all, (v) => (into(v, i) ? v[0] : v[3 + 2 * i]), k),
      weave(all, (v) => (into(v, i) ? v[2] : v[(byHand(v) ? 3 : 4) + 2 * i]), k),
    ])
    put(
      changes,
      k,
      weave(all, (v) => (byHand(v) ? v[0] : v[1]), k),
      mine,
    )
    put(
      rest,
      k,
      weave(all, (v) => (byHand(v) ? v[2] : v[1]), k),
      mine,
    )
    own.forEach((c, i) => put(c, k, ...versions[i]))
  }
  return { back, rest, changes }
}

/** Whether a row of a card has a time or score to type (a contest's): its tick confirms that value. */
export const isScored = (k, i) => !!BY[k]?.req?.[i]?.sc

/**
 * A contest row changed on both sides, with two values: the value put in stays, but neither tick was given to it beside
 * what the other side did, so it asks for its tick again. Names the row as [item key, 'rs', row].
 */
function confirmAgain(entry, k, sides, clashes) {
  const rows = keysOf(...sides.flatMap((v) => [v?.rs, v?.r])).filter((i) => isScored(k, i))
  for (const i of rows) {
    const [w, m, n] = sides.map((v) => ({ value: v?.rs?.[i], on: !!v?.r?.[i] }))
    if (same(m, w) || same(n, w) || m.value === n.value) continue
    if (!clashes.some((c) => same(c, [k, 'rs', i]))) clashes.push([k, 'rs', i])
    if (!entry?.r?.[i]) continue
    const { [i]: _, ...r } = entry.r
    entry = { ...entry, r }
  }
  return entry
}

// Where the runs changed here and the other side's went in beside them, their count and links follow the runs as merged,
// as runsSync (engine.js) writes them: the post (cl_n) and the runs table never disagree. Their clashes are those of the
// runs. Where nothing of the other side went in, the entry is the member's own as it was.
function withRuns(k, entry, was, mine, clashes) {
  if (!Array.isArray(entry?.runs) || same(was?.runs, mine?.runs)) return entry
  for (let i = clashes.length - 1; i >= 0; i--) if (clashes[i][0] === k && ['cl_n', 'n'].includes(clashes[i][1])) clashes.splice(i, 1)
  if (same(entry.runs, mine?.runs) && same(entry.cl_n, mine?.cl_n) && entry.n === mine?.n) return entry
  const cl_n = Object.fromEntries(entry.runs.map((x, i) => [i, (x?.u || '').trim()]).filter((x) => x[1]))
  return { ...entry, n: entry.runs.length, cl_n }
}

/**
 * The record with the changes put in, and where that replaces what another device changed as well: clashes, as
 * [item key, field, …]. A company given by the Discord role (byRole) is not the member's to put back: it stays as the
 * record has it, with its date.
 */
export function putChanges(record, changes, { byRole = false } = {}) {
  const out = { ...record }
  const clashes = []
  const hand = byHand(record)
  for (const [k, { was, mine }] of Object.entries(changes)) {
    if (k === '_dm') continue
    const own = k === '_me' && byRole && mine?.co !== record._me?.co
    const from = own ? { ...was, co: undefined, coSince: undefined } : was
    const to = own ? { ...mine, co: undefined, coSince: undefined } : mine
    const now = hand[k] // as the record has it; a medal card as entered by hand
    const entry = withRuns(k, confirmAgain(merge(from, to, now, [k], clashes), k, [was, mine, now], clashes), was, mine, clashes)
    const into = MEDAL_CARDS.has(k) ? hand : out
    // both devices changed the count by hand, to the same number: one medal or two, nobody can say, so it is named (Codex 19, 2026-12-31).
    // Not where their posts are the same too: that is one change, as anywhere else, and may be this device's own save
    const n = (v) => v?.n ?? 0
    if (into === hand && n(mine) === n(now) && n(mine) !== n(was) && !same(mine?.posts, now?.posts)) clashes.push([k, 'n'])
    if (entry === undefined) delete into[k]
    else into[k] = entry
  }
  if (changes._dm) {
    const [was, mine, now] = [changes._dm.was, changes._dm.mine, record._dm].map(plainReport)
    if (mine?.t && !was?.t && now?.t) delete mine.t // the wording each page rolls for a report without one
    const entry = merge(was, mine, now, ['_dm'], clashes)
    if (entry === undefined) delete out._dm
    else if (!same(entry, now)) out._dm = entry // else as it is there, in its own form
  }
  const [was, mine] = [changes._dm?.was, changes._dm?.mine].map((v) => plainReport(v)?.h)
  if (!same(was, mine) || [...MEDAL_CARDS].some((k) => changes[k])) writeMedals(out, hand)
  // where the history counts them, two counts by hand no longer differ
  return { record: out, clashes: hasMedal(out._dm?.h) ? clashes.filter(([k, field]) => !(MEDAL_CARDS.has(k) && field === 'n')) : clashes }
}
