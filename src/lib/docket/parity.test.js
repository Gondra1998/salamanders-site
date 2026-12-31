// What is earned, met and how far is worked out in one place, createRules (rules.js); createEngine (engine.js) writes the posts
// and says what proves a row. These tests hold the rules to the catalogue, and the posts and the cards to the rules.
//
// 1. What the catalogue asks for: for every row of every card the smallest record that meets it and those that just miss it,
//    worked out here from the row alone, not by the rules.
// 2. Random records (fixed seed): reading changes nothing, and nothing depends on how the record is kept.
// 3. The links of the posts, each field with a link of its own: none lost, none beside what it does not prove.
// 4. An item is known by its key, not by which object it is; and a field of nothing but spaces is an empty one in a post.
//
// Invented records only. More random records: DOCKET_PARITY_RUNS=5000 bunx vitest run src/lib/docket/parity.test.js
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import { reactive } from 'vue'
import { CATS, CLASSES, FOE, MISSIONS, RANK_TIER } from './catalogue'
import { contestOf, contestPost } from './contest'
import { createEngine } from './engine'
import { ALL, autoRow, bindMedals, BY, createRules, offRow, TOTALUM } from './rules'

const RUNS = Number(process.env.DOCKET_PARITY_RUNS) || 60
const SEED = 20261214
const PATIENT = { timeout: Math.max(30_000, RUNS * 200) }
const NOON = new Date(2026, 5, 15, 12)
// where counting days goes wrong if it does: both changes of the clocks, around midnight, a leap day, New Year
const TIMES = [NOON, new Date(2026, 2, 29, 0, 30), new Date(2026, 2, 30, 0, 5), new Date(2026, 9, 25, 23, 55), new Date(2028, 1, 29, 12), new Date(2027, 0, 1)]

beforeAll(() => vi.useFakeTimers({ toFake: ['Date'], now: NOON }))
beforeEach(() => vi.setSystemTime(NOON))
afterAll(() => vi.useRealTimers())

const LINK = 'https://discord.com/channels/1/2/3'
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const ago = (days, now = new Date()) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days))
const list = (v) => (v === undefined ? [] : [].concat(v))
const row = (x) => (typeof x === 'string' ? { t: x } : x)
const rowsOf = (a) => (a.req || []).map(row)
const held = (keys, entry = {}) => Object.fromEntries(keys.map((k) => [k, { ...(BY[k].nocheck ? { n: 1 } : { on: true }), ...entry }]))
const ticks = (keys) => Object.fromEntries(keys.map((i) => [i, true]))
const opsOf = (a) => (a.ms === true ? MISSIONS.map((_, i) => i) : a.ms || [])
const foeOf = (i) => FOE[MISSIONS[i][0]]
const RANKS = ALL.filter((a) => RANK_TIER[a.k]).map((a) => a.k)

// The rules and an engine on one record. Both read it anew at every question, so one pair serves all: an engine also draws every
// ribbon when it is made.
const live = {}
let pair
const on = (record) => {
  pair ??= { rules: createRules(live), engine: createEngine({ record: live }) }
  for (const k of Object.keys(live)) delete live[k]
  Object.assign(live, structuredClone(record))
  return pair
}
const rulesOf = (record) => on(record).rules
const engineOf = (record) => on(record).engine

/* ---------- 1. what the catalogue asks for ---------- */

// The records for one row x (i) of card a, as [what, record, met]. A rule of a new kind needs its cases here: see the test below.
function* cases(a, x, i, whole = x) {
  const own = (entry, rest = {}) => ({ ...rest, [a.k]: entry })
  if (x.or) return yield* x.or.flatMap((y) => [...cases(a, y, i, x)])
  const n = x.n || 1

  if (x.held || x.min) {
    const named = list(whole.or ?? whole).flatMap((y) => (y.min ? RANKS.filter((k) => RANK_TIER[k] >= RANK_TIER[y.min]) : y.held))
    for (const k of x.min ? named : x.held) {
      if (x.days) {
        yield [`${k}, ${x.days} days`, held([k], { date: ago(x.days) }), true]
        yield [`${k}, a day short`, held([k], { date: ago(x.days - 1) }), false]
        yield [`${k}, no date`, held([k]), false]
      } else yield [k, held([k]), true]
      yield [`${k}, not held any more`, { [k]: { on: false, date: ago(9999) } }, false]
    }
    yield ['every other rank', held(RANKS.filter((k) => !named.includes(k)), { date: ago(9999) }), false]
  }
  // duo: the partner named on the card holds the rank (Black Helm); a team of commas names nobody
  if (x.duo) {
    yield ['a duo partner named', own({ team: 'Brother A' }), true]
    yield ['a team of commas and spaces', own({ team: ' , ' }), false]
    yield ['yourself as the partner', own({ team: '<@111111111111111111>' }, { _me: { applicant: '<@111111111111111111>' } }), false]
  }
  if (x.co) {
    const co = x.coId || 'co3'
    yield ['days in the company', { _me: { co, coSince: ago(x.co) } }, true]
    yield ['a day short', { _me: { co, coSince: ago(x.co - 1) } }, false]
    yield ['no date', { _me: { co } }, false]
    yield ['no company', { _me: { co: '', coSince: ago(9999) } }, false]
    if (x.coId) yield ['another company', { _me: { co: 'co3', coSince: ago(9999) } }, false]
  }
  if (x.dm) {
    const h = (entry) => ({ _dm: { h: [{ y: '2024', mo: 'May', p: '20', ...entry }] } })
    yield ['a month long ago', h(), true]
    yield ['points with a mark', h({ p: '20*' }), true]
    yield ['this month', h({ y: '2026', mo: 'June' }), false]
    yield ['no points', h({ p: '0' }), false]
    yield ['no month', h({ mo: 'Mai' }), false]
  }
  if (x.mb) {
    // four operations a brother, of mixed classes (user, 2026-12-20)
    const brother = (more, op, ms = [0, 1, 6, 9]) => ({ w: 'Test Brother', home: x.mb === 'home', ops: ms.map((m, j) => ({ m, c: j % 2 ? 'Signifer' : 'Sagittarii', u: LINK, ...op })), ...more })
    const mb = (k, more, op, ms) => own({ mb: Array.from({ length: k }, () => brother(more, op, ms)) })
    yield ['full sets', mb(x.sets || 1), true]
    yield ['one short', mb((x.sets || 1) - 1), false]
    yield ['of the other group', mb(9, { home: x.mb !== 'home' }), false]
    yield ['without a class', mb(9, {}, { c: '' }), false]
    yield ['with half a link', mb(9, {}, { u: 'pending' }), false]
    yield ['three operations', mb(9, {}, {}, [0, 1, 6]), false]
    yield ['a mission of no enemy', mb(9, {}, {}, [0, 1, 2, 6]), false]
    yield ['an older set: a class and an application', mb(9, { c: 'Signifer', u: LINK, ops: undefined }), false]
  }
  if (x.foe || x.proctor) {
    const ops = opsOf(a)
    const its = ops.filter((i) => foeOf(i) === (x.foe || x.proctor))
    const others = ops.filter((i) => !its.includes(i))
    if (x.foe) {
      yield ['as many operations', own({ m: ticks(its.slice(0, n)) }), true]
      yield ['one short, and all of the other enemy', own({ m: ticks([...its.slice(1, n), ...others]) }), false]
    } else {
      yield ['one With proctor', own({ m: ticks([its[0]]), pr: ticks([its[0]]) }), true]
      yield ['all without', own({ m: ticks(ops), pr: ticks(others) }), false]
      yield ['the mark without the operation', own({ m: ticks(others), pr: ticks(ops) }), false]
    }
    yield ['reports alone', own({ l: Object.fromEntries(ops.map((i) => [i, LINK])) }), false]
  }
  if (x.rows) {
    yield ['all of those rows', own({ r: ticks(x.rows) }), true]
    yield ['one short', own({ r: ticks(x.rows.slice(1)) }), false]
  }
  if (x.met) {
    const all = BY[x.met].req.map((_, j) => j)
    const by = (k) => ({ [x.met]: { r: ticks(all.slice(0, k)) } })
    yield ['the rows of that card', by(x.n || all.length), true]
    yield ['one short', by((x.n || all.length) - 1), false]
  }
  if (x.team) {
    const [k, name] = x.team
    const ops = opsOf(BY[k])
    const first = BY[k].pick[0] === name
    yield ['every operation, filed away', { [k]: { cls: first ? BY[k].pick[1] : BY[k].pick[0], byCls: { [name]: { m: ticks(ops) } } } }, true]
    yield ['every operation, shown', { [k]: { cls: name, m: ticks(ops) } }, true]
    yield ['one short', { [k]: { cls: name, m: ticks(ops.slice(1)) } }, false]
    yield ['with none picked: the first', { [k]: { m: ticks(ops) } }, first]
    yield ['the other teams', { [k]: { cls: name, byCls: Object.fromEntries(BY[k].pick.map((p) => [p, { m: ticks(ops) }])) } }, false]
  }
  if (x.times) {
    yield ['as often', { [x.times[0]]: { n: x.times[1] } }, true]
    yield ['once less', { [x.times[0]]: { n: x.times[1] - 1 } }, false]
  }
  if (x.cat) {
    for (const co of x.cat === 'mine' ? ['co1', 'co3', 'co7'] : [undefined]) {
      const keys = CATS.find(([id]) => id === (co ?? x.cat))[2].flatMap((s) => s[2]).filter((b) => !b.track && !b.nocheck).map((b) => b.k)
      const by = (k) => ({ _me: { co }, ...held(keys.slice(0, k)) })
      yield [`${co ?? x.cat}: enough`, by(x.n || keys.length), true]
      yield [`${co ?? x.cat}: one short`, by((x.n || keys.length) - 1), false]
      if (co) yield ['those of no company', held(keys), false]
    }
  }
  if (x.a) {
    const all = list(x.all)
    for (const k of all) yield [`${k} alone`, held([k]), true]
    if (x.builds) {
      // one accolade per build filed on that card, by the build's class; a build of one class twice counts twice
      const runs = (...cls) => ({ [x.builds]: { on: true, runs: cls.map((c) => ({ ...(c && { cls: c }) })) } })
      const per = (latin) => x.a.find((k) => k.endsWith(latin))
      yield ['three builds, each Peritus held', { ...runs('Tactical', 'Heavy', 'Sniper'), ...held([per('Legionarii'), per('Principii'), per('Sagittarii')]) }, true]
      yield ['two of one class', { ...runs('Tactical', 'Tactical', 'Heavy'), ...held([per('Legionarii'), per('Principii')]) }, true]
      yield ['one Peritus missing', { ...runs('Tactical', 'Heavy', 'Sniper'), ...held([per('Legionarii'), per('Principii')]) }, false]
      yield ['a build without a class', { ...runs('Tactical', 'Heavy', ''), ...held(x.a) }, false]
      yield ['two builds, all Peritus held', { ...runs('Tactical', 'Heavy'), ...held(x.a) }, false]
      yield ['earned once, no run on file', { [x.builds]: { on: true, cls: 'Tactical' }, ...held(x.a) }, false]
      return
    }
    if (x.build) {
      for (const [cls, latin] of CLASSES) {
        const [its] = x.a.filter((k) => k.endsWith(latin))
        yield [`${cls} by its own`, { [x.build]: { cls }, [its]: { on: true } }, true]
        yield [`${cls} by the six others`, { ...held(x.a.filter((k) => k !== its)), [x.build]: { cls } }, false]
      }
      for (const cls of [undefined, '', 'Dreadnought', 'constructor']) yield [`class ${cls}`, { ...held(x.a), [x.build]: { cls } }, false]
      return
    }
    // cls: Peritus and Promethean of one class are one class
    const sets = Object.values(Object.groupBy(x.a.filter((k) => !all.includes(k)), (k) => (x.cls ? k.slice(3) : k)))
    if (!sets.length) return
    yield ['as many', held(sets.slice(0, n).map((s) => s[0])), true]
    yield ['the last of them', held(sets.slice(-n).map((s) => s.at(-1))), true]
    yield ['one short', held(sets.slice(0, n - 1).flat()), false]
    yield ['begun, starred, with a date', Object.fromEntries(x.a.map((k) => [k, { on: false, pin: true, date: ago(9999), post: LINK }])), false]
    if (n > 1) return
    for (const k of sets.flat()) {
      yield [k, held([k]), true]
      // a higher one covers it, but in an exclusive chain (x) each stands for itself
      for (const b of ALL.filter((b) => b.over?.includes(k) && !x.a.includes(b.k) && !all.includes(b.k)))
        yield [`${b.k} over ${k}`, held([b.k]), !BY[k].x]
    }
  }
}
const AUTOMATIC = ['a', 'held', 'min', 'co', 'dm', 'mb', 'foe', 'proctor', 'met', 'team', 'times', 'cat', 'or', 'rows']
const isAuto = (x) => AUTOMATIC.some((f) => x[f] !== undefined)

describe('every row of the catalogue', () => {
  it('is met by the least it asks for, and by nothing short of it', () => {
    const wrong = []
    let n = 0
    for (const a of ALL)
      rowsOf(a).forEach((x, i) => {
        if (!isAuto(x)) return
        const seen = new Set()
        for (const [what, record, met] of cases(a, x, i)) {
          n++
          seen.add(met)
          const got = rulesOf(record).rOn(a, i)
          if (got !== met) wrong.push(`${a.k} #${i}, ${what}: ${met}, but ${got}`)
          // the tick by hand counts beside it, and one taken back does not
          const by = (tick) => ({ ...record, [a.k]: { ...record[a.k], r: { ...record[a.k]?.r, [i]: tick } } })
          const hand = [true, false].map((tick) => rulesOf(by(tick)).rOn(a, i))
          if (hand[0] !== true || hand[1] !== met) wrong.push(`${a.k} #${i}, ${what}: by hand ${hand}`)
        }
        // a rule of a new kind has to say above what meets it
        if (seen.size < 2) wrong.push(`${a.k} #${i}: no case that ${seen.has(true) ? 'misses' : 'meets'} it`)
      })
    expect(wrong).toEqual([])
    expect(n).toBeGreaterThan(1500)
  })

  it('is met by the tick alone where it names no rule, whatever else is held', () => {
    const everything = {
      ...Object.fromEntries(ALL.map((a) => [a.k, { on: true, n: 99, date: ago(9999), m: ticks(opsOf(a)), pr: ticks(opsOf(a)) }])),
      _me: { co: 'co1', coSince: ago(9999) },
      _dm: { h: [{ y: '2020', mo: 'May', p: '100' }] },
    }
    const rules = rulesOf(everything)
    expect(ALL.flatMap((a) => rowsOf(a).flatMap((x, i) => (!isAuto(x) && rules.rOn(a, i) ? [`${a.k} #${i}`] : [])))).toEqual([])
  })

  it('counts Draconis activity from the first day of the first month with points', () => {
    const i = BY.rkLieutenant.req.findIndex((x) => x.dm)
    const days = BY.rkLieutenant.req[i].dm
    const h = [{ y: '2026', mo: 'April', p: '40' }, { y: '2026', mo: 'March', p: '20' }, { y: '2025', mo: 'March', p: '0' }]
    const met = (now) => (vi.setSystemTime(now), rulesOf({ _dm: { h } }).rOn(BY.rkLieutenant, i))
    expect(met(new Date(2026, 2, 1 + days, 2))).toBe(true)
    expect(met(new Date(2026, 2, days, 22))).toBe(false)
  })

  it('counts days by the calendar, whatever the hour and the clocks', () => {
    const wrong = []
    for (const now of TIMES)
      for (const n of [0, 1, 13, 14, 90, 366]) {
        vi.setSystemTime(now)
        const got = createRules({}).ageDays(ago(n))
        if (got !== n) wrong.push([iso(now), n, got])
      }
    expect(wrong).toEqual([])
  })
})

describe('how far a card is', () => {
  // the operations it needs, its rows and its counted steps, one after the other: each is one of the whole
  const steps = (a) => [
    // a row that sums up others is no step of its own, unless they are its lines (sub: Final Vault's events), which then are none
    ...rowsOf(a).flatMap((x, i) =>
      x.rows && x.rows.every((j) => rowsOf(a)[j].sub)
        ? [(s) => x.rows.forEach((j) => ((s.r ||= {})[j] = true))]
        : x.rows || x.inTracker || x.sub || x.only || x.gone // a company's own row: no step without that company (these records name none); gone: no longer asked
        ? []
        : x.opsWith || (x.armoury && x.links) // kills, or build links (armoury): met by them alone
          ? [(s) => ((s.ll ||= {})[i] = Array.from({ length: x.links }, (_, n) => 'https://discord.com/channels/1/2/' + n))] // kills: a report each
          : [(s) => ((s.r ||= {})[i] = true)],
    ),
    ...opsOf(a).slice(0, a.need).map((i) => (s) => ((s.m ||= {})[i] = true)),
    ...(a.ctr || []).filter((c) => c[3]).flatMap(([c, , max]) => Array.from({ length: max }, (_, n) => (s) => (s[c] = n + 1))),
  ]
  const counts = ALL.filter((a) => !a.nocheck)

  it('goes up by one part with each step, from nothing to all, and no further', () => {
    const wrong = []
    for (const a of counts) {
      const todo = steps(a)
      const s = {}
      const at = (n) => {
        const got = rulesOf({ [a.k]: s }).prog(a)
        const want = todo.length ? n / todo.length : 0
        if (!(Math.abs(got - want) <= 1e-9)) wrong.push(`${a.k}: ${n} of ${todo.length}, but ${got}`)
      }
      at(0)
      todo.forEach((step, n) => (step(s), at(n + 1)))
      s.m = ticks([...MISSIONS.keys(), 99]) // more than it needs, also what it does not list
      for (const [c, , max] of a.ctr || []) s[c] = max + 5
      at(todo.length)
      s.on = true
      expect(rulesOf({ [a.k]: s }).prog(a)).toBe(1)
    }
    expect(wrong).toEqual([])
  })

  it('ticks no row of a contest by its time or score: that takes the member', () => {
    const contests = ALL.filter((a) => rowsOf(a).some((x) => x.sc))
    expect(contests.map((a) => a.k)).toEqual(['rkCompanyChampion', 'rkCompanyAncient'])
    for (const a of contests) {
      const at = rowsOf(a).flatMap((x, i) => (x.sc ? [i] : []))
      const rs = Object.fromEntries(at.map((i) => [i, a.req[i].sc === 'Time' ? '20' : '3–2']))
      const met = (r) => at.map((i) => rulesOf({ [a.k]: { rs, r } }).rOn(a, i))
      expect(met({})).toEqual(at.map(() => false))
      expect(met(ticks(at.slice(1)))).toEqual(at.map((_, n) => n > 0))
    }
  })

  it('writes the contest into the post as the page reads it', () => {
    for (const a of [BY.rkCompanyChampion, BY.rkCompanyAncient]) {
      const of = (sc) => a.req.flatMap((x, i) => (x.sc === sc && !x.only ? [i] : [])) // the Legion's contest; the 1st Company's bouts have no stages
      const [times, scores] = [of('Time'), of('Score')]
      const texts = { 'on the limit': ['30', '30', '30', '30'], 'a second over': ['30', '30', '30', '30:01'], 'four points': ['15', '15', '15', '15'], 'a second too long for four': ['15', '15', '15', '15:01'], 'one open': ['15', '', '15', '15'] }
      const seen = new Set()
      for (const [what, t] of Object.entries(texts))
        for (const result of ['3–2', '1–3'])
          for (const open of [[], [times[0]], [scores[0]]]) {
            const s = { rs: {}, r: {} }
            times.forEach((i, n) => (s.rs[i] = t[n % 4]))
            scores.forEach((i) => (s.rs[i] = result))
            for (const i of [...times, ...scores]) if (s.rs[i] && !open.includes(i)) s.r[i] = true
            const page = createRules({ [a.k]: structuredClone(s) })
            const sum = contestPost(contestOf(a.req.map((x) => (x.only ? {} : x)), s.rs, (i) => page.rOn(a, i)))
            const engine = createEngine({ record: { [a.k]: s } })
            const post = engine.app(a)
            expect([a.k, what, post.includes(sum.time), post.includes(sum.rounds)]).toEqual([a.k, what, true, true])
            expect(open.filter((i) => s.rs[i]).every((i) => post.includes('Not confirmed yet: ' + engine.tok(a.req[i].t)))).toBe(true)
            seen.add(sum.time).add(sum.rounds)
          }
      expect(seen.size).toBeGreaterThan(12)
    }
  })
})

describe('where a card stands', () => {
  const status = (record, a) => rulesOf(record).status(a)
  const started = (a) => (a.nocheck ? null : opsOf(a).length ? { m: ticks([opsOf(a)[0]]) } : a.req ? { r: { 0: true } } : { note: 'begun' })

  it('is open, then begun, then earned; one no longer awarded is legacy until it is earned', () => {
    for (const a of ALL) {
      const rest = a.legacy ? 'legacy' : 'open'
      expect([a.k, status({}, a), status({ [a.k]: { pin: true, date: ago(3), post: LINK, cls: 'Heavy' } }, a)]).toEqual([a.k, rest, rest])
      if (started(a)) expect([a.k, status({ [a.k]: started(a) }, a)]).toEqual([a.k, a.legacy ? 'legacy' : 'prog'])
      const earned = a.nocheck ? { n: 1 } : { on: true }
      expect([a.k, status({ [a.k]: { ...started(a), ...earned } }, a)]).toEqual([a.k, 'earned'])
      expect(rulesOf({ [a.k]: earned }).done(a)).toBe(true)
      expect(rulesOf({ [a.k]: a.nocheck ? { n: 0, on: true } : { on: false, n: 3 } }).done(a)).toBe(false)
    }
  })

  it('is superseded by a held higher one, and by one further up its chain, begun or not', () => {
    const above = (a) => ALL.filter((b) => b.over?.includes(a.k) || (a.x && b.x === a.x && ALL.indexOf(b) < ALL.indexOf(a)))
    let pairs = 0
    for (const a of ALL)
      for (const b of ALL) {
        if (a === b || !(a.x || b.x || a.over || b.over)) continue
        const up = above(a).includes(b)
        pairs += up
        const seen = rulesOf({ [b.k]: { on: true, n: 1 } }).supBy(a)?.k ?? null
        expect([a.k, b.k, seen]).toEqual([a.k, b.k, up ? b.k : null])
        if (!up) continue
        expect([a.k, b.k, status({ ...held([b.k]), [a.k]: started(a) ?? {} }, a)]).toEqual([a.k, b.k, 'sup'])
        expect(status(held([a.k, b.k]), a)).toBe('earned')
      }
    expect(pairs).toBeGreaterThan(40)
  })

  it('is former on a rank the member went through, begun or not, and begun where the way is not certain', () => {
    expect(status({ rkSergeant: { on: true } }, BY.rkBattleBrother)).toBe('passed')
    expect(status({ rkSergeant: { on: true }, rkBattleBrother: { r: { 0: true } } }, BY.rkBattleBrother)).toBe('passed')
    expect(status({ rkSergeant: { on: true }, rkScout: { note: 'begun' } }, BY.rkScout)).toBe('prog')
    expect(status({ _sr: { l: [{ k: 'rkScout' }] }, rkScout: { note: 'begun' } }, BY.rkScout)).toBe('prog') // a kept Service Record counts for nothing
  })

  it('names the highest rank held', () => {
    for (const k of RANKS) {
      const lower = RANKS.filter((b) => RANK_TIER[b] < RANK_TIER[k])
      expect(rulesOf(held([k, ...lower])).topRank().k).toBe(k)
      expect(engineOf({ ...held([k, ...lower], { post: LINK + '/lower' }), [k]: { on: true, post: LINK } }).rankLine()).toContain(`[**${BY[k].n}**](${LINK})`)
    }
    expect(rulesOf(held(['irae'])).topRank()).toBe(null)
    expect(engineOf(held(['irae'])).rankLine()).toBe('')
  })
})

/* ---------- 2. random records ---------- */

// the days the catalogue asks for, each with the day before and after
const AGES = [...new Set(ALL.flatMap(rowsOf).flatMap((x) => [x, ...(x.or || [])]).flatMap((x) => [x.days, typeof x.co === 'number' ? x.co : 0]).filter(Boolean))].flatMap((d) => [d - 1, d, d + 1])
const age = fc.constantFrom(null, '', -1, 0, 9999, ...AGES) // days ago; made a date once the time is set
const word = fc.constantFrom('', '   ', 'pending', LINK)
const some = (keys, value) => fc.subarray(keys).chain((ks) => fc.tuple(...ks.map(() => value)).map((vs) => Object.fromEntries(ks.map((k, i) => [k, vs[i]]))))
const tick = fc.constantFrom(true, true, true, false)

// any of these fields, now and then null, as a backup may bring it
const fields = (of) => fc.record(Object.fromEntries(Object.entries(of).map(([f, v]) => [f, fc.option(v, { freq: 19 })])), { requiredKeys: [] })
const entryOf = (a) => {
  const ops = [...opsOf(a), 99]
  const rows = rowsOf(a).map((_, i) => i)
  const names = [...CLASSES.map(([c]) => c), ...(a.pick || []), '', 'Dreadnought']
  return fields({
    on: tick,
    n: fc.integer({ min: 0, max: 3 }),
    age,
    m: some(ops, tick),
    pr: some(ops, tick),
    l: some(ops, word),
    r: some(rows, tick),
    rl: some(rows, word),
    rs: some(rows, fc.constantFrom('', '  ', '25', '30:01', '3–2', '1-3', 'won')),
    rn: some(rows, word),
    ll: some(rows, fc.array(word, { maxLength: 3 })),
    cls: fc.constantFrom(...names),
    byCls: some(names, fc.record({ m: some(ops, tick), team: word }, { requiredKeys: [] })),
    mb: fc.array(fc.record({ w: word, home: fc.boolean(), ops: fc.array(fc.record({ m: fc.constantFrom(0, 2, 6), c: fc.constantFrom('', 'Signifer'), u: word }), { maxLength: 5 }) }), { maxLength: 4 }),
    ...Object.fromEntries(['note', 'team', 'u', 'post'].map((f) => [f, word])),
    parts: fc.array(word, { maxLength: 2 }),
    runs: fc.array(fc.record({ t: word, u: word, m: some(ops, tick) }), { maxLength: 2 }),
    ...Object.fromEntries(['n', ...(a.ctr || []).map(([c]) => c)].map((c) => ['cl_' + c, some([0, 1, 2], word)])),
    ...Object.fromEntries((a.ctr || []).map(([c, , max]) => [c, fc.constantFrom(0, 1, max - 1, max, max + 1)])),
  })
}
const ENTRY = Object.fromEntries(ALL.map((a) => [a.k, entryOf(a)]))
// Peritus Comperio and its kind are one card of two hundred: what the rules look at most comes more often
const HUBS = ['perComperio', 'perTotalum', 'proTotalum', 'domTotalum', 'dgTeam1', 'ewClasses', 'rkSergeant', 'rkBattleBrother', 'libTempestas', ...CLASSES.map(([, l]) => 'per' + l)]
// and what takes many at once: every accolade of a kind or a company, a team with every operation, a Minister's brothers
const keysOf = (test) => ALL.filter(test).map((a) => a.k)
const BUNDLES = [
  ...['pro', 'per', 'dom', 'reliquii'].map((kind) => held(CLASSES.map(([, l]) => kind + l))),
  held(BY.vigilia.req.flatMap((x) => x.a || [])),
  ...['co1', 'co3', 'co7'].map((co) => ({ _me: { co }, ...held(CATS.find(([id]) => id === co)[2].flatMap((s) => s[2]).filter((a) => !a.track && !a.nocheck).map((a) => a.k)) })),
  held(keysOf((a) => a.of === 'dragonguard'), { m: ticks(opsOf(BY.dgTeam1)), post: LINK, parts: [LINK], team: 'Test Brother, Other Brother' }),
  { domMinister: { mb: [true, false, false].map((home) => ({ w: 'Test Brother', home, ops: [0, 1, 6, 9].map((m) => ({ m, c: 'Signifer', u: LINK })) })) } },
  held(keysOf((a) => a.track === 3 && RANK_TIER[a.k] > 40), { date: ago(9999) }),
  held(keysOf((a) => a.of === 'sgtArms'), { post: LINK, parts: [LINK, LINK], team: 'Test Brother, Other Brother' }),
]
const anyRecord = fc
  .tuple(
    fc.constantFrom(...TIMES),
    fc.oneof({ weight: 2, arbitrary: fc.constant([]) }, { weight: 1, arbitrary: fc.subarray(BUNDLES, { minLength: 1, maxLength: 3 }) }),
    fc.uniqueArray(fc.constantFrom(...ALL.map((a) => a.k), ...HUBS, ...HUBS).chain((k) => fc.tuple(fc.constant(k), ENTRY[k])), { selector: ([k]) => k, maxLength: 70, size: 'max' }),
    fields({
      _me: fields({ co: fc.constantFrom('', 'co1', 'co3', 'co7', 'co9'), age }),
      _dm: fields({ h: fc.array(fc.record({ y: fc.constantFrom('2025', '2026', 2027), mo: fc.constantFrom('January', 'May', 'June', 'Mai'), p: fc.constantFrom('', '0', '20', '60*', 80) }), { maxLength: 3 }) }),
      _sr: fields({ l: fc.array(fc.record({ k: fc.constantFrom(...RANKS, undefined) }), { maxLength: 3 }) }),
    }),
  )
  .map(([now, bundles, entries, own]) => {
    const dated = ({ age, ...x }, field) => ({ ...x, ...(age !== undefined && age !== null && { [field]: age === '' ? '' : ago(age, now) }) })
    const record = Object.fromEntries(entries.map(([k, x]) => [k, dated(x, 'date')]))
    return { now, record: { ...record, ...Object.assign({}, ...bundles), ...own, ...(own._me && { _me: dated(own._me, 'coSince') }) } }
  })

// what the rules say of every card, a line each
const reading = (rules, items = ALL) =>
  items.map((a) => {
    const rows = (read) => rowsOf(a).map((x, i) => +read(x, i)).join('')
    return `${a.k}: ${rules.status(a)}, done ${rules.done(a)}, prog ${rules.prog(a)}, met ${rules.rCnt(a)}, rOn ${rows((_, i) => rules.rOn(a, i))}, autoOn ${rows((_, i) => rules.autoOn(a, i))}, refOk ${rows((x) => rules.refOk(x))}`
  })
const check = (property, numRuns = Math.ceil(RUNS / 5)) =>
  fc.assert(fc.property(anyRecord, ({ now, record }) => (vi.setSystemTime(now), property(record))), { seed: SEED, numRuns })
const bare = (record) => Object.fromEntries(Object.entries(record).filter(([, x]) => x && Object.keys(x).length))

describe('a random record', PATIENT, () => {
  it('names the same highest rank in the rank line of its posts', () =>
    check((record) => {
      const { rules, engine } = on(record)
      const top = rules.topRank()
      const link = top && record[top.k].post === LINK
      expect(engine.rankLine().replace(/^:\w+: /, '')).toBe(!top ? '' : link ? `[**${top.n}**](${LINK})` : `**${top.n}**`)
    }))

  it('is only read: the rules change nothing in it, the engine adds empty entries at most', () =>
    check((record) => {
      const [a, b] = [structuredClone(record), structuredClone(record)]
      const rules = createRules(a)
      reading(rules)
      rules.topRank()
      const engine = createEngine({ record: b })
      ALL.forEach((x) => (engine.app(x), rowsOf(x).forEach((_, i) => [engine.fixedRow(x, i), engine.refPost(x, i)])))
      expect(a).toEqual(record)
      expect(bare(b)).toEqual(bare(record))
    }))

  it('reads the same through the store’s reactive record, and with its entries in another order', () =>
    check((record) => {
      const first = reading(createRules(record))
      expect(reading(createRules(reactive(structuredClone(record))))).toEqual(first)
      expect(reading(createRules(Object.fromEntries(Object.entries(record).reverse())))).toEqual(first)
    }))

  it('is no further from anything for one more accolade or rank', () =>
    check((record) => {
      const more = { ...record }
      for (const a of ALL.filter((_, i) => i % 3 === 0)) more[a.k] = { ...more[a.k], on: true, n: 9 }
      const [before, after] = [record, more].map((x) => {
        const rules = rulesOf(x)
        return ALL.flatMap((a) => rowsOf(a).flatMap((_, i) => (rules.rOn(a, i) ? [`${a.k} #${i}`] : [])))
      })
      expect(before.filter((x) => !after.includes(x))).toEqual([])
    }))
})

// The page keeps one engine and lets it write (a run, a medal): what that engine writes next, and the rules on its record, must go
// by the record as it is now.
it('reads what it has just written itself, with the same engine', () => {
  const record = { armOmni: {}, _dm: { h: [] } }
  const [rules, engine] = [createRules(record), createEngine({ record })]
  const posts = (e) => ALL.map((a) => [a.k, e.app(a), rowsOf(a).map((_, i) => [e.fixedRow(a, i), e.refPost(a, i)])])
  const now = (read) => {
    const anew = structuredClone(record)
    expect(posts(engine)).toEqual(posts(createEngine({ record: anew })))
    expect(reading(rules)).toEqual(reading(createRules(anew)))
    return read()
  }
  const irae = () => [rules.done(BY.irae), rules.rOn(BY.armOmni, 0), rules.supBy(BY.numquam)?.k, rules.status(BY.numquam), engine.app(BY.armOmni).includes('**Irae Draconis**')]
  expect(now(irae)).toEqual([false, false, undefined, 'open', false])
  engine.runsSync(BY.irae, [{ u: LINK, d: ago(1) }])
  expect(now(irae)).toEqual([true, true, 'irae', 'sup', true])

  const tours = () => [0, 1].map((i) => [rules.rOn(BY.art7, i), engine.refPost(BY.art7, i)?.[1]])
  const [first, second] = [LINK + '/1', LINK + '/2']
  expect(now(tours)).toEqual([[false, undefined], [false, undefined]])
  engine.runsSync(BY.xenosbane, [{ u: first }])
  expect(now(tours)).toEqual([[true, first], [false, undefined]])
  engine.runsSync(BY.xenosbane, [{ u: first }, { u: second }])
  expect(now(tours)).toEqual([[true, first], [true, second]])
  engine.runsSync(BY.xenosbane, [{ u: second }])
  expect(now(tours)).toEqual([[true, second], [false, undefined]])

  const medals = () => [rules.done(BY.dmCuprum), rules.done(BY.dmInfinitus), rules.rOn(BY.rkLieutenant, BY.rkLieutenant.req.findIndex((x) => x.dm))]
  expect(now(medals)).toEqual([false, false, false])
  record._dm.h = [{ y: '2026', mo: 'January', p: '25', u: LINK }]
  bindMedals(record)
  expect(now(medals)).toEqual([true, false, true])
  record._dm.h = [{ y: '2026', mo: 'June', p: '100', u: LINK }]
  bindMedals(record)
  expect(now(medals)).toEqual([false, true, false])
})

/* ---------- 3. the links of the posts ---------- */

// Every field with a link of its own, which says where it was typed: https://example.org/<card>/<field>/<row>
const SITE = 'https://example.org/'
const at = (...path) => SITE + path.join('/')
const apart = (record) =>
  Object.fromEntries(
    Object.entries(record).map(([k, s]) => {
      const walk = (v, path) => (v === LINK ? at(...path) : v && typeof v === 'object' ? Object.assign(Array.isArray(v) ? [] : {}, Object.fromEntries(Object.entries(v).map(([f, x]) => [f, walk(x, [...path, f])]))) : v)
      return [k, walk(s, [k])]
    }),
  )
// [text, where it was typed] of every link in a post, and [name, null] of every accolade named without one
const proofs = (post) =>
  [...post.matchAll(/\[([^\]]+)\]\(https:\/\/example\.org\/([^)]+)\)|^> +- (?::\w+: )?(\*\*[^*[]+\*\*)$/gm)].map((m) => (m[3] ? [m[3], null] : [m[1], m[2]]))
const named = (k, link = true) => [`**${BY[k].n}**`, link ? k + '/post' : null]
const granted = (...ks) => Object.fromEntries(ks.map((k) => [k, { ...held([k])[k], post: at(k, 'post') }]))

describe('the links of a post', () => {
  // by hand, from what the guild's posts name: [what, card, record, its links in order]
  const PRO = CLASSES.map(([, l]) => 'pro' + l)
  const DOM = CLASSES.slice(0, 5).map(([, l]) => 'dom' + l)
  // Master of Arms: a line per mode, numbered from 1 in each
  const { links: all, per } = BY.masterArms.req[2]
  const GROUPED = Array.from({ length: all }, (_, j) => [String((j % (all / per.length)) + 1), 'r' + j])
  it.each([
    ['as many accolades as the row asks for, each its own', 'rkScoutSergeant', granted(...PRO.slice(0, 3)), PRO.slice(0, 3).map((k) => named(k))],
    ['one of them with half a link: named without', 'rkScoutSergeant', { ...granted(...PRO.slice(0, 3)), [PRO[1]]: { on: true, post: 'https://' } }, PRO.slice(0, 3).map((k, i) => named(k, i !== 1))],
    ['the Totalum alone, at each of the rows it meets', 'rkScoutSergeant', granted('proTotalum', PRO[0]), [named('proTotalum'), named('proTotalum')]],
    ['one Totalum for two rows, where the list does not say which row a line is for', 'art2', granted('domTotalum'), [named('domTotalum')]],
    ['the Totalum, and no report of the member’s own where the rules meet the row', 'armOmni', { ...granted('proTotalum', ...PRO), armOmni: { rl: { 1: at('own') } } }, [named('proTotalum')]],
    ['five accolades, where the Totalum has no post', 'armOmni', { ...granted(...PRO.slice(0, 5)), proTotalum: { on: true, post: 'pending' } }, PRO.slice(0, 5).map((k) => named(k))],
    ['two requirements, each by its own', 'armOmni', granted('irae', 'proTotalum'), [named('irae'), named('proTotalum')]],
    ['the higher accolade for the one it replaces', 'armOmni', granted('ultrix', 'irae'), [named('ultrix')]],
    ['the parts of a Totalum in its own application', 'proTotalum', granted('proTotalum', ...PRO), PRO.map((k) => named(k))],
    ['the reports of two rows in their order, without the unfinished one', 'armMech', { armMech: { r: { 0: true, 1: true }, ll: { 0: [at('a'), at('b')], 1: [at('c'), 'https://', at('d')] } } }, [['Chaos 1', 'a'], ['Chaos 2', 'b'], ['Chaos 1', 'c'], ['Tyranid 1', 'd']]], // two Chaos, then two Tyranid
    ['the operations under their foe rows, then a report kept from before, none twice', 'stormProven', { stormProven: { m: { 0: true, 4: true }, l: { 0: at('inferno'), 4: at('atreus') }, ll: { 0: [at('inferno'), at('old')] } } }, [['Inferno', 'inferno'], ['1', 'old'], ['Fall of Atreus', 'atreus']]],
    // rows whose reports count as well (rep): Veterancy since the Codex review of 2026-12-19, the three classes before
    ['two rows and an operation, each with its report', 'stormProven', { stormProven: { m: { 0: true }, r: { 8: true, 9: true }, rl: { 8: at('eighth'), 9: at('ninth') } } }, [['Eternal War Veterancy Rank 30', 'eighth'], ['Three classes at max level in Eternal War', 'ninth']]],
    ['five accolades of a list, each its own', 'art2', granted(...DOM), DOM.map((k) => named(k))],
    ['the tour of each count', 'art7', { xenosbane: { n: 2, cl_n: { 0: at('first'), 1: at('second') } } }, BY.art7.req.slice(0, 2).map((x, i) => [x.t, ['first', 'second'][i]])],
    ['the first month with points', 'rkLieutenant', { _dm: { h: [{ y: '2026', mo: 'May', p: '20', u: at('may') }, { y: '2026', mo: 'April', p: '20', u: at('april') }] } }, [[BY.rkLieutenant.req[0].t, 'april']]],
    ['the reports of each group', 'masterArms', { masterArms: { r: { 2: true }, ll: { 2: Array.from({ length: all }, (_, j) => at('r' + j)) } } }, GROUPED],
  ])('are %s (%s)', (_, k, record, links) => expect(proofs(engineOf(record).app(BY[k]))).toEqual(links))

  // What stands beside a row on the card (fixedRow), or was typed there, is what the post names, and nothing else.
  it('are those of the card in a random record, each where it belongs', PATIENT, () =>
    check((raw) => {
      const record = apart(raw)
      const { rules, engine } = on(record)
      const wrong = []
      for (const a of ALL) {
        const s = record[a.k] || {}
        const post = engine.app(a)
        const lines = post.split('\n')
        const tell = (what) => wrong.push(`${a.k}: ${what}`)
        const whole = (u) => !!u?.startsWith?.(SITE)
        const has = (text, u) => post.includes(whole(u) ? `[${text}](${u})` : text) || tell(`lost ${text} ${u}`)

        for (const i of opsOf(a)) if (s.m?.[i]) has(MISSIONS[i][0], s.l?.[i])
        const run = a.run && s.on // another run of one held: a post, its granted post as the tracker
        const proof = a.of || a.track === 1 || (run && a.x === 'ops') // a proof post: the operations, no accolades
        const tracker = a.track === 1 ? (a.k.startsWith('numquam') ? 'numquam' : 'irae') : a.k
        const from = new Set(proof || run ? [tracker + '/post'] : [])
        rowsOf(a).forEach((x, i) => {
          if (offRow(a, i, rules.S)) return // not the member's (another company's own, or the Legion's where theirs has its own): never posted
          // a foe row lists the reports it held before operations proved it (Storm Proven), as a row with several reports does
          if (x.links || x.foe) (s.ll?.[i] || [s.rl?.[i]]).forEach((u) => whole(u) && from.add(u.slice(SITE.length)))
          // what the card offers instead of a report is the post of an accolade the row names, or of a higher one
          const [name, offer] = engine.refPost(a, i) || []
          const [k, field] = offer?.slice(SITE.length).split('/') || []
          // a row its tracker inside the card meets (a Dragonguard team's Siege run) links that tracker's report
          if (x.met && BY[x.met].of === a.k && whole(offer)) from.add(offer.slice(SITE.length))
          // a proof post lists its own rows' reports (that Siege run)
          if (proof && !x.links && whole(s.rl?.[i])) from.add(s.rl[i].slice(SITE.length))
          if (field === 'post' && !(BY[k].n === name && [k, ...(BY[k].over || [])].some((b) => x.a.includes(b)))) tell(`offers ${name} ${offer}`)
          // a row never posted (nopost: the Final Vault's companies, listed under the row they make up) asks nothing of the post
          if (proof || !rules.rOn(a, i) || x.foe || x.proctor || x.mb || x.nopost) return
          const beside = x.sec && x.rank && engine.rankLine() ? [[rules.topRank().n, record[rules.topRank().k].post]] : x.sec && x.proof ? [] : engine.fixedRow(a, i) || []
          for (const [name, u] of beside) (has(x.crew ? ALL.find((b) => b.n === name).t : `**${name}**`, u), whole(u) && from.add(u.slice(SITE.length)))
          if (x.crew) for (const k of x.a) (record[k]?.parts || []).forEach((u) => rules.done(BY[k]) && whole(u) && from.add(u.slice(SITE.length)))
          // a tick row posts no link: an older one stays stored, unused
          // so does a row the rules meet (autoRow)
          if (x.links || x.tick || autoRow(x) || beside.length || (x.sec && (x.rank || x.proof))) return
          // its own report, else the post the card offers for it
          const u = [s.rl?.[i], !x.sec && !beside.length && engine.refPost(a, i)?.[1]].find(whole)
          if (u && !(typeof s.rl?.[i] === 'string' && s.rl[i].trim() && !whole(s.rl[i]))) (post.includes(`](${u})`) || tell(`lost ${i} ${u}`), from.add(u.slice(SITE.length)))
        })

        for (const [text, path] of proofs(post)) {
          if (!path) continue
          const [k, field, i] = path.split('/')
          const line = lines.findIndex((l) => l.includes(at(path)))
          const x = rowsOf(a)[i]
          const own = k === a.k
          const right =
            field === 'l' ? own && text === MISSIONS[i][0]
            : field === 'rl' && BY[k].of === a.k ? from.has(path) && rowsOf(a).some((y) => y.met === k && engine.plain(y.t) === text)
            : field === 'rl' && own && a.of && !x.links ? from.has(path) && text === 'Siege Report'
            : field === 'rl' && !x.links && !x.foe ? own && from.has(path) && (text === 'Report' ? lines[line - 1].endsWith(engine.tok(x.t)) : engine.said(a, engine.plain(x.t)).endsWith(text)) // AS_SENT: without the hint in brackets
            : field === 'parts' ? from.has(path) && /^Part \d+$/.test(text)
            : field === 'post' ? from.has(path) && (text === `**${BY[k].n}**` || (text === BY[k].t && !!BY[k].of) || text === BY[k].n + ' Tracker' || rowsOf(a).some((x) => engine.plain(x.t) === text && [].concat(x.a || [], x.all || []).length))
            : field === 'mb' || field === 'u' || field.startsWith('cl_') ? own || rowsOf(a).some((x) => x.a?.includes(k) || x.times?.[0] === k)
            : from.has(path)
          if (!right) tell(`wrong: [${text}] ${path}`)
        }
      }
      expect(wrong).toEqual([])
    }))
})

describe('the proof of a row that asks for one part of a Totalum', () => {
  // from the catalogue: one accolade, or the one of the build's class, and the Totalum beside it
  const parts = ALL.flatMap((a) => rowsOf(a).flatMap((x, i) => (TOTALUM[x.all] && (x.build || x.a?.length === 1) ? [[a, x, i]] : [])))
  const links = (record, a) => [...engineOf(record).app(a).matchAll(/\((https:[^)]+)\)/g)].map((m) => m[1])

  // user, 2026-12-18: the rules meet the row, so a report of the member's own is neither asked for nor posted
  it('is the Totalum’s post, else that of the part, whatever report was typed there', () => {
    expect(parts).toHaveLength(16)
    for (const [a, x, i] of parts) {
      const [part] = x.build ? x.a.filter((k) => k.endsWith('Principii')) : x.a
      const own = (rl) => ({ [a.k]: { cls: 'Heavy', r: { [i]: true }, rl: { [i]: rl } } })
      const post = (k, u) => ({ [k]: { on: true, post: u } })
      const say = (rl, total, its) => links({ ...own(rl), ...post(x.all, total), ...post(part, its) }, a)
      const [P, T] = [at(part), at(x.all)]
      expect([a.k, i, say(LINK, T, P)]).toEqual([a.k, i, [T]])
      expect([a.k, i, say('pending', T, P)]).toEqual([a.k, i, [T]])
      expect([a.k, i, say('  ', T, P)]).toEqual([a.k, i, [T]])
      expect([a.k, i, say('', 'pending', P)]).toEqual([a.k, i, [P]])
      expect([a.k, i, say('', '', '')]).toEqual([a.k, i, []])
    }
  })
})

/* ---------- 4. by the key, and nothing but spaces ---------- */

// An item by its key, not by which object it is: a copy, or what Vue makes of it
const COPIES = { 'a copy': (a) => structuredClone(a), 'Vue’s reactive one': (a) => reactive(a) }
const FULL = { _me: { co: 'co3', coSince: ago(400) }, ...Object.fromEntries(ALL.map((a) => [a.k, { r: ticks(rowsOf(a).map((_, i) => i)), m: ticks(opsOf(a)), post: at(a.k, 'post') }])) }
const EVERYTHING = Object.fromEntries(Object.entries(FULL).map(([k, s]) => [k, { ...s, on: true, n: 1 }]))
// a Totalum's own rows name its parts, as that post is their table
const TABLES = [
  ['proTotalum', [0, 1, 2, 3, 4, 5, 6]],
  ['perTotalum', [0, 1, 2, 3, 4, 5, 6]],
  ['domTotalum', [1, 2]],
  ['vigilia', [0, 1, 2, 3, 4, 5]],
]

// the rows that name parts of a Totalum and are met by it too, with how many they ask for: 17, and the build's class
const PARTS = [
  ...['per', 'dom'].flatMap((p) => CLASSES.map(([, latin]) => [p + latin, p === 'per' ? 0 : 1, 1])),
  ['armOmni', 1, 5],
  ['art2', 0, 1],
  ['art2', 1, 5],
  ['perComperio', 2, 1],
]

it('knows every row on which a Totalum names its parts', () => {
  expect(TABLES).toEqual(Object.keys(TOTALUM).map((k) => [k, rowsOf(BY[k]).flatMap((x, i) => (x.a ? [i] : []))]))
  expect(TABLES.flatMap(([, rows]) => rows)).toHaveLength(22)
})

describe.each(Object.entries(COPIES))('%s of an item', (_, copy) => {
  it('is as far, stands the same and meets the same rows', () =>
    check((record) => {
      const rules = rulesOf(record)
      expect(reading(rules, ALL.map(copy))).toEqual(reading(rules))
    }, 5))

  it('is superseded like the item itself, outside a chain', () => {
    for (const a of ALL.filter((a) => !a.x))
      for (const b of ALL.filter((b) => b.over?.includes(a.k))) expect(rulesOf(held([b.k])).supBy(copy(a))?.k).toBe(b.k)
  })
  const CHAINS = ALL.flatMap((b, i) => (b.x ? ALL.slice(i + 1).filter((a) => a.x === b.x).map((a) => [b, a]) : []))
  it.each([
    ['by the one before it', (rules, a) => rules.supBy(a)?.k, (b) => b.k],
    ['and stands so', (rules, a) => rules.status(a), () => 'sup'],
  ])('is superseded in its chain, %s', (_, read, want) => {
    expect(CHAINS.map(([b, a]) => [b.k, a.k])).toContainEqual(['irae', 'numquam'])
    for (const [b, a] of CHAINS) {
      expect([b.k, a.k, read(rulesOf(held([b.k])), copy(a))]).toEqual([b.k, a.k, want(b)])
      expect([a.k, b.k, rulesOf(held([a.k])).supBy(copy(b))?.k ?? null]).toEqual([a.k, b.k, null]) // never by one after it
    }
  })

  describe.each(TABLES)('%s names its parts, not itself', (k, rows) => {
    const a = BY[k]
    const parts = rows.map((i) => a.req[i].a)
    const want = parts.map((ks) => ks.map((b) => [BY[b].n, at(b, 'post')]))
    it.each([
      ['for the row (gotOf)', (e, c) => rows.map((i) => e.gotOf(c, i).map((b) => [b.n, e.S(b.k).post])), want],
      ['beside the row on the card (fixedRow)', (e, c) => rows.map((i) => e.fixedRow(c, i)), want],
      ['in its application (app)', (e, c) => proofs(e.app(c)).map(([name, path]) => [name.replaceAll('*', ''), SITE + path]), want.flat()],
    ])('%s', (_, read, want) => {
      const engine = engineOf(granted(k, ...parts.flat()))
      expect(read(engine, a)).toEqual(want)
      expect(read(engine, copy(a))).toEqual(want)
    })
  })

  // The member's own report, else the Totalum's post, else those of the accolades: on the row of a copied card too
  it.each(PARTS)('proves %s #%i by its accolades where only they have a granted post', (k, i, n) => {
    const a = BY[k]
    const { a: names, all } = a.req[i]
    const ks = a.req[i].build ? names.filter((b) => b.endsWith('Principii')) : names
    const own = { [k]: { cls: 'Heavy', r: { [i]: true } } }
    const total = held([all])
    const STANDS = [
      ['parts with a post, Totalum without', { ...granted(...ks), ...total }, ks],
      ['Totalum with a post', { ...granted(...ks), ...granted(all) }, [all]],
      ['Totalum with half a link', { ...granted(...ks), ...held([all], { post: 'pending' }) }, ks],
      ['no post at all', { ...held(ks), ...total }, [all]],
      ['too few parts', { ...granted(...ks.slice(0, n - 1)), ...total }, [all]],
      ['no Totalum', granted(...ks), ks],
      ['nothing', {}, []],
    ]
    for (const [what, record, want] of STANDS) {
      const engine = engineOf({ ...own, ...record })
      for (const c of [a, copy(a)]) {
        expect([what, engine.gotOf(c, i).map((b) => b.k)]).toEqual([what, want])
        expect([what, engine.fixedRow(c, i)?.map(([name]) => name)]).toEqual([what, want.length ? want.map((b) => BY[b].n) : undefined])
      }
      // a report of the member's own from before changes nothing (user, 2026-12-18)
      const reported = engineOf({ [k]: { ...own[k], rl: { [i]: LINK } }, ...record })
      for (const c of [a, copy(a)]) {
        expect([what, reported.fixedRow(c, i)]).toEqual([what, engine.fixedRow(c, i)])
        expect(reported.app(c)).toBe(engine.app(c))
      }
    }
  })

  it('armOmni names the Totalum alone, whatever report was typed beside it', () => {
    const engine = engineOf({ ...granted('proTotalum'), armOmni: { rl: { 1: at('own') } } })
    expect(proofs(engine.app(copy(BY.armOmni)))).toEqual([named('proTotalum')])
  })

  it('wears its ribbon in the same place', () => {
    const { RORD } = engineOf({})
    const order = ALL.map((a) => RORD(a))
    expect(new Set(order).size).toBeGreaterThan(100)
    expect(ALL.map((a) => RORD(copy(a)))).toEqual(order)
  })

  it('proves, offers and writes the same as the item itself, on every card', () => {
    for (const record of [FULL, EVERYTHING, { ...EVERYTHING, armOmni: { on: true } }]) {
      const engine = engineOf(record)
      const say = (a) => rowsOf(a).map((_, i) => ['fixedRow', 'refPost', 'fillsItself'].map((f) => engine[f](a, i)))
      for (const a of ALL) expect([a.k, say(copy(a)), engine.app(copy(a))]).toEqual([a.k, say(a), engine.app(a)])
    }
  })
})

describe('a field of nothing but spaces, which only an import can bring', () => {
  // a post that ends with the note as it is: a run of a Survivalist accolade held, of Irae or Numquam by class, a team's
  const NOTED = ALL.filter((a) => a.track === 1 || a.of || a.x === 'ops').map((a) => a.k)
  const CONTEST = ['rkCompanyChampion', 'rkCompanyAncient'].flatMap((k) => rowsOf(BY[k]).flatMap((x, i) => (x.sc ? [[k, i]] : [])))
  const says = (a, entry, me) => engineOf({ [a.k]: { on: a.x === 'ops', r: ticks(rowsOf(a).map((_, i) => i)), m: ticks(opsOf(a)), ...entry }, ...(me && { _me: me }) }).app(a)

  it('can be one of 41 notes and 20 times or scores', () => expect([NOTED.length, CONTEST.length]).toEqual([41, 20])) // + the 1st Company's six bouts (2026-12-28)
  it.each(NOTED)('is no note in the post of %s, and a real one stays as it was typed', (k) => {
    const none = says(BY[k], {})
    expect(says(BY[k], { note: '   ' })).toBe(none)
    expect(says(BY[k], { note: ' An invented note. ' })).toBe(none + '\n\n An invented note. ')
  })
  it('is no note, team, report or granted post on every other card', () => {
    for (const a of ALL) for (const f of ['note', 'team', 'u', 'post']) expect([a.k, f, says(a, { [f]: '   ' })]).toEqual([a.k, f, says(a, {})])
    // Irae not held yet is an application, not the post of a run
    expect(says(BY.irae, { on: false, note: '   ' })).toBe(says(BY.irae, { on: false }))
  })

  it.each(CONTEST)('is no time or score in the post of %s, row %i, ticked or not, and a real one has its line', (k, i) => {
    const a = BY[k]
    const me = a.req[i].only && { co: 'co' + a.req[i].only } // a company's own row is posted for its members
    const all = ticks(rowsOf(a).map((_, j) => j))
    for (const r of [all, { ...all, [i]: false }]) expect(says(a, { r, rs: { [i]: '  ' } }, me)).toBe(says(a, { r }, me))
    const value = a.req[i].sc === 'Time' ? '25:30' : '3–2'
    const lines = (r) => says(a, { r, rs: { [i]: value } }, me).split('\n')
    const line = `> -# ${a.req[i].sc}: ${value}`
    expect(lines(all).filter((l) => l === line)).toHaveLength(1)
    const open = lines({ ...all, [i]: false })
    expect(open[open.indexOf(line) - 1]).toBe('> - Not confirmed yet: ' + engineOf({}).tok(a.req[i].t))
  })
  it('is no report or name on any row', () => {
    for (const a of ALL)
      rowsOf(a).forEach((_, i) => {
        for (const f of ['rl', 'rn', 'll']) expect([a.k, f, i, says(a, { [f]: { [i]: f === 'll' ? ['  '] : '  ' } })]).toEqual([a.k, f, i, says(a, {})])
      })
  })
})
