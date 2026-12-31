import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { changesFrom, oneSave, placesOf, putChanges, same, withUndone } from './draft.js'
import { ALL, medalCounts } from './rules.js'

// Invented records only.
const put = (was, mine, now, options) => putChanges(now, changesFrom(was, mine), options)

// Codex, 2026-12-30: the history is a list and went whole, so a medal of the other device was gone
describe('the medal history of two devices', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  const row = (mo, p, u = '') => ({ id: mo + ' 2026 0', y: '2026', mo, p, u, x: '' }) // the id the page gives a month without one
  const [jan, feb, mar] = [row('January', '63', L(1)), row('February', '25', L(2)), row('March', '105', L(3))]
  const [ARG, CUP, INF] = ['dmArgentum', 'dmCuprum', 'dmInfinitus']
  const synced = (h) => ({ _dm: { h }, ...medalCounts(h) }) // as bindMedals (rules.js) leaves a record
  const medalsOf = (r) => Object.fromEntries(Object.keys(medalCounts([])).map((k) => [k, [r[k]?.n || 0, r[k]?.cl_n ?? {}]]))
  const was = { _dm: { h: [jan] }, [ARG]: { n: 1, cl_n: { 0: L(1) } } }

  it('keeps the months of both, and the medals count them', () => {
    const mine = { _dm: { h: [jan, feb] }, [ARG]: was[ARG], [CUP]: { n: 1, cl_n: { 0: L(2) } } }
    const now = { _dm: { h: [jan, mar] }, [ARG]: was[ARG], [INF]: { n: 1, cl_n: { 0: L(3) } } }
    const got = put(was, mine, now)
    expect(got.clashes).toEqual([])
    expect(got.record._dm.h).toEqual([jan, mar, feb])
    expect([ARG, CUP, INF].map((k) => got.record[k])).toEqual([was[ARG], mine[CUP], now[INF]])
    // two of one medal, one from each: counted, not the last word of either
    const [a, b] = [row('April', '30', L(4)), row('February', '25', L(2))]
    const one = (r) => ({ _dm: { h: [jan, r] }, [ARG]: was[ARG], [CUP]: { n: 1, cl_n: { 0: r.u } } })
    const two = put(was, one(a), one(b))
    expect([two.clashes, two.record[CUP]]).toEqual([[], { n: 2, cl_n: { 0: L(2), 1: L(4) } }]) // in the order of the months
  })

  // Codex 8, 2026-12-30: Jan 100, here 80, there 60: 80 stayed, with an Aureum and an Argentum
  it('leaves no medal without its month, whatever each side did with two months', () => {
    const points = [null, '15', '30', '60', '80', '100'] // null: the month is not there
    const lists = points.flatMap((a) => [null, '25'].map((b) => [a && row('January', a, L(1)), b && row('February', b, L(2))].filter(Boolean)))
    for (const [was, mine, now] of lists.flatMap((a) => lists.flatMap((b) => lists.map((c) => [a, b, c])))) {
      const { record } = put(synced(was), synced(mine), synced(now))
      const h = record._dm?.h ?? []
      expect(medalsOf(record), JSON.stringify([was, mine, now])).toEqual(medalsOf(synced(h)))
      // nothing that only the other side did is taken back
      for (const mo of ['January', 'February']) {
        const [w, m, n, got] = [was, mine, now, h].map((l) => l.find((r) => r.mo === mo)?.p)
        expect(got, JSON.stringify([mo, was, mine, now])).toBe(w === m ? n : m)
      }
    }
  })

  // Codex 9: what the page fills in or turns into text (engine DM) was put over what the other device had
  it('takes what the page fills in for no change: an imported number, a counter at 0, no waves yet', () => {
    const number = { ...jan, y: 2026, p: 100 }
    const h = { _dm: { h: [number], c: { wn: '2' } } }
    const mine = { _dm: { h: [{ ...jan, p: '100' }], c: { wn: 2, ops: 1, ew: 0 }, w: [] } }
    const now = { _dm: { h: [{ ...jan, p: '60' }], c: { wn: 5, ew: 3 }, w: [32] } }
    expect(put(h, mine, now)).toEqual({ record: { _dm: { h: [{ ...jan, p: '60' }], c: { wn: 5, ew: 3, ops: 1 }, w: [32] } }, clashes: [] })
    // nothing but that: the record there stays as it is, its numbers too, so no draft waits for a decision
    expect(put(h, { _dm: { ...mine._dm, c: { wn: 2, ew: 0 } } }, h)).toEqual({ record: h, clashes: [] })
    // a counter set back to 0 is a change
    expect(put({ _dm: { c: { ew: 3 } } }, { _dm: { c: { ew: 0 } } }, { _dm: { c: { ew: 3, ops: 2 } } }).record._dm.c).toEqual({ ops: 2 })
  })

  it('takes back a month undone since a save without an answer, though another device added one', () => {
    const [base, sent] = [synced([jan]), synced([jan, feb])]
    const there = synced([jan, feb, mar])
    const got = putChanges(there, withUndone(changesFrom(base, base), changesFrom(sent, base), there))
    expect([got.record._dm.h, medalsOf(got.record)]).toEqual([[jan, mar], medalsOf(synced([jan, mar]))])
  })

  it('takes a month field by field, one taken out or entered on both sides whole, and names what it replaces', () => {
    const [noted, dearer] = [{ ...jan, x: 'note' }, { ...jan, p: '80' }]
    const h = (a, b, c) => { const { record, clashes } = put({ _dm: { h: a } }, { _dm: { h: b } }, { _dm: { h: c } }); return [record._dm.h, clashes] }
    expect(h([jan], [noted], [dearer])).toEqual([[{ ...jan, x: 'note', p: '80' }], []])
    expect(h([jan], [], [jan, mar])).toEqual([[mar], []])
    expect(h([jan], [], [dearer])).toEqual([[], [['_dm', 'h', expect.any(String)]]])
    expect(h([jan], [dearer], [])).toEqual([[dearer], [['_dm', 'h', expect.any(String)]]])
    expect(h([], [feb], [{ ...feb, p: '90' }, mar])).toEqual([[feb, mar], [['_dm', 'h', expect.any(String)]]])
    const again = { ...jan, id: 'again' }
    expect(h([jan], [jan, again], [jan, mar])).toEqual([[jan, mar, again], []]) // a month entered twice here stays twice, the page names it
    expect(h([{ ...jan, y: 2026 }], [{ ...jan, y: 2026 }, feb], [jan])).toEqual([[jan, feb], []]) // a year imported as a number is that year
  })

  // Codex 21 and 22, 2026-12-31: an entry is known by its id, so a month corrected is no month taken out and another entered
  it('knows an entry whose month was corrected, and lets no two of them meet in one month unsaid', () => {
    const h = (a, b, c) => { const { record, clashes } = put({ _dm: { h: a } }, { _dm: { h: b } }, { _dm: { h: c } }); return [record._dm.h, clashes.length] }
    const at = (r, mo, y = '2026') => ({ ...r, mo, y })
    expect(h([jan], [at(jan, 'May')], [{ ...jan, p: '80' }])).toEqual([[{ ...at(jan, 'May'), p: '80' }], 0]) // the month here, the points there
    expect(h([jan], [at(jan, 'May')], [at(jan, 'January', '2025')])).toEqual([[at(jan, 'May')], 1]) // a month and a year are one date
    expect(h([jan], [at(jan, 'May')], [{ ...at(jan, 'January', '2025'), u: L(9) }])).toEqual([[{ ...at(jan, 'May'), u: L(9) }], 1]) // its proof stays
    expect(h([jan], [at(jan, 'May')], [at(jan, 'May')])).toEqual([[at(jan, 'May')], 0])
    // both in February: the entry as it is here, whoever moved it, and only where a side did not have both there itself
    expect(h([jan], [at(jan, 'February')], [jan, feb])).toEqual([[at(jan, 'February')], 1])
    expect(h([jan], [jan, feb], [at(jan, 'February')])).toEqual([[jan, feb], 1])
    expect(h([jan, mar], [at(jan, 'February'), mar], [jan, at(mar, 'February')])).toEqual([[at(jan, 'February'), mar], 1])
    expect(h([jan, mar], [at(jan, 'March'), mar], [jan, { ...mar, p: '20' }])).toEqual([[at(jan, 'March'), { ...mar, p: '20' }], 0])
    // granted on both, each with an id of its own: one medal, named only where they differ
    const [one, two] = ['a', 'b'].map((id) => ({ ...feb, id }))
    expect(h([jan], [jan, one], [jan, two])).toEqual([[jan, two], 0])
    expect(h([jan], [jan, one], [jan, { ...two, p: '90' }])).toEqual([[jan, two], 1])
    // digits alone, as an id by chance is: the order stays
    expect(h([], [{ ...mar, id: '7' }], [jan, { ...feb, id: '12345678' }])[0].map((r) => r.mo)).toEqual(['January', 'February', 'March'])
  })

  it('leaves every proof at its own entry and doubles no month, whatever both sides did, and says what it replaces', () => {
    const MO = ['January', 'February', 'March']
    const at = fc.nat(3)
    const act = fc.oneof(
      fc.tuple(fc.constant('mo'), at, fc.constantFrom(...MO)),
      fc.tuple(fc.constant('p'), at, fc.constantFrom('25', '80')),
      fc.tuple(fc.constant('u'), at, fc.nat(1)),
      fc.tuple(fc.constant('out'), at, fc.constant(0)),
      fc.tuple(fc.constant('add'), fc.nat(9), fc.constantFrom(...MO)),
    )
    const acts = fc.array(act, { maxLength: 4 })
    // x says whose entry it is, and its proofs begin with that
    const doing = (h, list, side) => list.reduce((l, [what, i, v], n) => {
      if (what === 'add') return [...l, { id: side + n, y: '2026', mo: v, p: '60', u: '', x: side + n + '-' }]
      const j = i % (l.length || 1)
      return what === 'out' ? l.filter((_, k) => k !== j) : l.map((r, k) => (k === j ? { ...r, [what]: what === 'u' ? r.x + side + v : v } : r))
    }, h)
    const times = (h, mo) => h.filter((r) => r.mo === mo).length
    const by = (h) => Object.fromEntries(h.map((r) => [r.id, r]))
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...MO), { maxLength: 3 }), acts, acts, (from, a, b) => {
        const was = from.map((mo, i) => ({ id: 'w' + i, y: '2026', mo, p: '40', u: '', x: 'w' + i + '-' }))
        const [mine, now] = [doing(was, a, 'm'), doing(was, b, 'n')]
        const { record, clashes } = put({ _dm: { h: was } }, { _dm: { h: mine } }, { _dm: { h: now } })
        const got = record._dm?.h ?? []
        for (const r of got) expect(r.u.startsWith(r.u && r.x)).toBe(true)
        expect(new Set(got.map((r) => r.id)).size).toBe(got.length)
        for (const mo of MO) expect(times(got, mo)).toBeLessThanOrEqual(Math.max(times(mine, mo), times(now, mo)))
        // what only one side did is there, unless the page names the history; what was done here is there in any case
        const [w, m, n, g] = [was, mine, now, got].map(by)
        for (const id of new Set([...Object.keys(w), ...Object.keys(m), ...Object.keys(n)])) for (const f of ['mo', 'p', 'u']) {
          const [x, y, z, r] = [w, m, n, g].map((v) => v[id]?.[f])
          if (x !== y && w[id]) expect(r).toBe(y)
          else if (x === y && !clashes.length) expect(r).toBe(z)
        }
        for (const r of mine) if (!w[r.id]) expect(got.map(({ mo, p, u, x }) => [mo, p, u, x])).toContainEqual([r.mo, r.p, r.u, r.x])
      }),
      { numRuns: 3000 },
    )
  })
})

// base: the record before a save; sent: that save, without an answer; mine: the record now; there: the server's.
describe('what was undone since a save without an answer', () => {
  const waits = (base, sent, mine, there) => withUndone(changesFrom(base, mine), changesFrom(sent, mine), there)
  const base = { irae: { on: true, m: { 0: true } } }
  const sent = { irae: { on: true, m: { 0: true, 1: true }, note: 'x' }, mors: { on: true } }

  it('is a change when the record says what that save said, beside what else was changed', () => {
    const mine = { irae: { on: true, m: { 0: true, 2: true } } } // 1, the note and mors taken back, 2 ticked
    const there = { ...sent, irae: { ...sent.irae, pin: true }, crux: { on: true } }
    expect(putChanges(there, waits(base, sent, mine, there))).toEqual({
      record: { irae: { on: true, m: { 0: true, 2: true }, pin: true }, crux: { on: true } },
      clashes: [],
    })
  })

  it('is none when the save never arrived, or another device wrote there since', () => {
    expect(waits(base, sent, base, base)).toEqual({})
    const there = { irae: { on: true, m: { 0: true, 1: false }, note: 'there' }, mors: { on: true, n: 2 } }
    expect(putChanges(there, waits(base, sent, base, there))).toEqual({
      record: { irae: there.irae, mors: { n: 2 } }, // only mors still says what the save said
      clashes: [],
    })
  })

  it('leaves a change that was not undone as it was', () => {
    const mine = { irae: { on: true, m: { 0: true }, note: 'y' } }
    const there = { irae: { ...base.irae, note: 'x' } }
    expect(waits(base, { irae: there.irae }, mine, there)).toEqual(changesFrom(base, mine))
    expect(withUndone(changesFrom(base, mine), null, undefined)).toEqual(changesFrom(base, mine))
  })

  it('always leads back to the record of the member when that save is what the server has', () => {
    const entry = fc.dictionary(
      fc.constantFrom('on', 'note', 'm', 'runs'),
      fc.oneof(fc.boolean(), fc.string(), fc.array(fc.string()), fc.dictionary(fc.constantFrom('0', '1', '2'), fc.boolean())),
    )
    const record = fc.dictionary(fc.constantFrom('irae', 'mors'), entry)
    fc.assert(
      fc.property(record, record, (before, save) => {
        // all of it undone: an entry or map left empty says the same as none
        const got = putChanges(save, waits(before, save, before, save)).record
        const bare = (v) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bare(x)]).filter(([, x]) => JSON.stringify(x) !== '{}'))
            : v
        expect(same(bare(got), bare(before))).toBe(true)
      }),
    )
  })
})

it('names only what was undone, not the ticks beside it', () => {
  const K = 'rkCompanyAncient'
  const card = (more) => ({ [K]: { rs: { 6: '20' }, ...more } })
  const there = card({ r: { 7: true } }) // the note taken out, and a row ticked by another device
  expect(placesOf(withUndone({}, changesFrom(card(), card({ note: 'x' })), there))).toEqual([[K, 'note']])
  const untick = changesFrom(card({ r: {} }), card({ r: { 7: true } })) // a tick taken out, and put back by Undo
  expect(placesOf(withUndone({}, untick, card()))).toEqual([[K, 'rs', '7']])
})

// Codex follow-up 1: the oldest saves without an answer become one.
describe('two saves in one', () => {
  it('keeps what either changed, taken out or added, and is unsure where both did', () => {
    const base = { irae: { note: 'a', pin: true, m: { 0: true } }, mors: { on: true } }
    const older = { irae: { note: 'b', m: { 0: true, 1: true } }, mors: { on: true } } // the star taken out
    const newer = { irae: { note: 'c', pin: true, m: { 2: true } }, crux: { on: true } } // the tick and mors taken out
    const both = { irae: { note: null, m: { 1: true, 2: true } }, crux: { on: true } }
    expect(oneSave(base, older, newer)).toEqual(both)
    expect(oneSave(base, both, { ...base, irae: { ...base.irae, note: 'd' } })).toEqual(both) // and stays unsure
    expect(oneSave(base, older, base)).toEqual(older)
    expect(oneSave(base, base, newer)).toEqual(newer)
  })
})

// Codex follow-up 2, for any record: what another device changed beside it stays, and what was undone comes back.
it('puts back exactly what was undone beside any other change of the same cards', () => {
  const ticks = (...keys) => fc.dictionary(fc.constantFrom(...keys), fc.boolean())
  const card = (list, ...texts) => fc.record({ m: ticks(...list), ...Object.fromEntries(texts.map((f) => [f, fc.string()])) }, { requiredKeys: [] })
  const cards = (c) => fc.dictionary(fc.constantFrom('irae', 'mors'), c)
  const bare = (v) =>
    v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bare(x)]).filter(([, x]) => JSON.stringify(x) !== '{}')) : v
  fc.assert(
    fc.property(cards(card(['0', '1'], 'note', 'date')), cards(card(['0', '1'], 'note', 'date')), cards(card(['2', '3'], 'post')), (base, sent, theirs) => {
      const there = putChanges(sent, changesFrom({}, theirs)).record
      const got = putChanges(there, withUndone({}, changesFrom(sent, base), there))
      expect(same(bare(got.record), bare(putChanges(base, changesFrom({}, theirs)).record))).toBe(true)
      expect(got.clashes).toEqual([])
    }),
    { numRuns: 1000 },
  )
})

describe('a draft: what was changed here, put into what is there now', () => {
  it('changes nothing else, and has no clash, when nothing else changed', () => {
    const entry = fc.dictionary(
      fc.constantFrom('on', 'note', 'm', 'r', 'cls', 'byCls', 'runs', 'co', 'coSince'),
      fc.oneof(fc.boolean(), fc.string(), fc.array(fc.string()), fc.dictionary(fc.constantFrom('0', '1', '2'), fc.boolean())),
    )
    const record = fc.dictionary(fc.constantFrom('irae', 'mors', '_me'), entry)
    fc.assert(
      fc.property(record, record, (was, mine) => {
        const got = put(was, mine, was)
        expect(same(got.record, mine)).toBe(true)
        expect(got.clashes).toEqual([])
      }),
    )
  })

  it('keeps ticks, links and fields that both sides changed in one card', () => {
    const was = { irae: { m: { 0: true }, l: { 0: 'a' } } }
    const mine = { irae: { m: { 1: true }, l: { 0: 'a' }, note: 'x' } } // 0 taken back, 1 ticked
    const now = { irae: { m: { 0: true, 2: true }, l: { 0: 'a', 2: 'c' }, pin: true }, mors: { on: true } }
    expect(put(was, mine, now)).toEqual({
      record: { irae: { m: { 1: true, 2: true }, l: { 0: 'a', 2: 'c' }, note: 'x', pin: true }, mors: { on: true } },
      clashes: [],
    })
  })

  it('takes out what was taken out here, and leaves no empty entry behind', () => {
    expect(put({ irae: { m: { 0: true } } }, {}, { irae: { m: { 0: true } } }).record).toEqual({})
    expect(put({ irae: { m: { 0: true } } }, {}, { irae: { m: { 0: true, 1: true } } }).record).toEqual({ irae: { m: { 1: true } } })
    // an empty bag on a card whose reports tick its operations (fast-check found it, 2026-12-26), and one the other side filled
    expect(put({ irae: { m: {} } }, {}, { irae: { m: {} } }).record).toEqual({})
    expect(put({ irae: { m: {}, on: true } }, { irae: { on: true } }, { irae: { m: {}, on: true } }).record).toEqual({ irae: { on: true } })
    expect(put({ irae: { m: {} } }, {}, { irae: { m: { 2: true } } }).record).toEqual({ irae: { m: { 2: true } } })
  })

  it('names a list or a value changed on both sides, unless both say the same', () => {
    const was = { _sr: { l: [1] }, irae: { date: '2026-01-01' } }
    const mine = { _sr: { l: [1, 2] }, irae: { date: '2026-01-02' } }
    expect(put(was, mine, { _sr: { l: [1, 3] }, irae: { date: '2026-01-02' } })).toEqual({ record: mine, clashes: [['_sr', 'l']] })
  })

  it('never mixes the ticks of two classes: class, ticks and links go as one', () => {
    const was = { irae: { m: { 0: true } } }
    const mine = { irae: { cls: 'Tactical', m: { 5: true }, byCls: { '': { m: { 0: true } } } } }
    expect(put(was, mine, { irae: { m: { 0: true }, pin: true } })).toEqual({
      record: { irae: { ...mine.irae, pin: true } },
      clashes: [],
    })
    expect(put(was, mine, { irae: { m: { 0: true, 1: true } } })).toEqual({ record: mine, clashes: [['irae', 'cls']] })
    // the other side changed the class, this one only a note: nothing of the class goes in
    expect(put(was, { irae: { m: { 0: true }, note: 'x' } }, mine)).toEqual({ record: { irae: { ...mine.irae, note: 'x' } }, clashes: [] })
  })

  // Phase 8.3: the Build class of Peritus Comperio only says which accolade a row asks for. Its trials stay whatever it is.
  it('keeps the trials both sides did beside another Build class', () => {
    const entry = (more) => ({ perComperio: { m: { 0: true }, l: { 0: 'a' }, team: 'x', ...more } })
    const mine = entry({ cls: 'Heavy', m: { 0: true, 6: true } })
    const now = entry({ m: { 0: true, 4: true }, l: { 0: 'a', 4: 'b' }, team: 'y' })
    expect(put(entry(), mine, now)).toEqual({ record: entry({ cls: 'Heavy', m: { 0: true, 4: true, 6: true }, l: { 0: 'a', 4: 'b' }, team: 'y' }), clashes: [] })
    expect(put(entry(), now, mine)).toEqual({ record: entry({ cls: 'Heavy', m: { 0: true, 4: true, 6: true }, l: { 0: 'a', 4: 'b' }, team: 'y' }), clashes: [] })
    // two classes: that field alone is asked about
    expect(put(entry({ cls: 'Sniper' }), mine, entry({ cls: 'Bulwark', l: { 0: 'a', 4: 'b' } }))).toEqual({
      record: entry({ cls: 'Heavy', m: { 0: true, 6: true }, l: { 0: 'a', 4: 'b' } }),
      clashes: [['perComperio', 'cls']],
    })
  })

  // Mechadendrite Expert: a trial's mission, report and squad go as one, place by place (Codex, 2026-12-26)
  it('never puts a trial report beside a mission the other side put in its place', () => {
    const was = { armMech: { tm: { 0: { 0: 3, 1: 4 } } } }
    const mine = { armMech: { tm: { 0: { 0: 3, 1: 4 } }, ll: { 0: ['a'] } } } // a report for the mission at place 0
    const now = { armMech: { tm: { 0: { 0: 5, 1: 4 } } } } // that place given to another mission
    expect(put(was, mine, now)).toEqual({ record: mine, clashes: [['armMech', 'tm']] })
    // places apart: both kept, no clash
    const there = { armMech: { tm: { 0: { 0: 3, 1: 4 } }, sq: { 0: { 0: 'x' } } } }
    const here = { armMech: { tm: { 0: { 0: 3, 1: 4 } }, ll: { 0: ['', 'b'] } } }
    expect(put(was, here, there)).toEqual({ record: { armMech: { ...there.armMech, ll: { 0: ['', 'b'] } } }, clashes: [] })
    // one mission in two places: here put in place 1, there in place 0 instead of another. The row goes as here, with a clash
    const add = { armMech: { tm: { 0: { 0: 3, 1: 5 } }, ll: { 0: ['', 'b'] }, sq: { 0: { 1: 'y' } } } }
    const swap = { armMech: { tm: { 0: { 0: 5 } } } }
    expect(put({ armMech: { tm: { 0: { 0: 3 } } } }, add, swap)).toEqual({ record: add, clashes: [['armMech', 'tm']] })
    // only the group of that enemy goes as here: the Tyranid places the other side filled stay (Codex, third round)
    const swapMore = { armMech: { tm: { 0: { 0: 5, 2: 7 } }, ll: { 0: ['', '', 'c'] }, sq: { 0: { 2: 'z' } } } }
    expect(put({ armMech: { tm: { 0: { 0: 3 } } } }, add, swapMore)).toEqual({
      record: { armMech: { tm: { 0: { 0: 3, 1: 5, 2: 7 } }, ll: { 0: ['', 'b', 'c'] }, sq: { 0: { 1: 'y', 2: 'z' } } } },
      clashes: [['armMech', 'tm']],
    })
    // a mission taken out here goes with its report and squad
    expect(put(mine, was, { armMech: { ...mine.armMech, note: 'n' } })).toEqual({ record: { armMech: { ...was.armMech, note: 'n' } }, clashes: [] })
  })

  // every time and score row of the catalogue, whichever side ticked and whichever wrote
  const rows = ALL.flatMap((a) => (a.req || []).flatMap((x, i) => (x.sc ? [[a.k, i]] : [])))
  it('knows the contest rows from the catalogue', () => expect(rows).toHaveLength(20)) // + the six PVP bouts of the 1st Company's Champion and Ancient (2026-12-28)
  it.each(rows)('keeps the tick of %s row %i with the value it confirmed', (k, i) => {
    const [value, other] = ['20', '2']
    const entry = (v, on) => ({ [k]: { rs: { [i]: v, 0: 'x' }, r: { 0: true, ...(on && { [i]: true }) } } })
    const open = entry(value, false)
    const want = { record: entry(other, false), clashes: [[k, 'rs', String(i)]] }
    expect(put(open, entry(value, true), entry(other, false))).toEqual(want) // ticked here, written there
    expect(put(open, entry(other, false), entry(value, true))).toEqual(want) // written here, ticked there
    expect(put(open, entry(other, true), entry('5', true))).toEqual(want) // written and ticked on both sides
    expect(put(entry(value, true), entry(other, true), entry(value, false))).toEqual(want) // taken back there
    // both say the same, or the other side left the row alone
    expect(put(open, entry(other, true), entry(other, true))).toEqual({ record: entry(other, true), clashes: [] })
    expect(put(open, entry(other, true), entry(other, false))).toEqual({ record: entry(other, true), clashes: [] })
    expect(put(open, entry(other, true), open)).toEqual({ record: entry(other, true), clashes: [] })
  })

  it('keeps two contest rows apart', () => {
    const was = { rkCompanyAncient: { rs: { 6: '20', 7: '20' } } }
    const mine = { rkCompanyAncient: { rs: { 6: '20', 7: '20' }, r: { 6: true } } }
    const now = { rkCompanyAncient: { rs: { 6: '20', 7: '2' } } }
    expect(put(was, mine, now)).toEqual({ record: { rkCompanyAncient: { rs: { 6: '20', 7: '2' }, r: { 6: true } } }, clashes: [] })
  })

  it('leaves a company given by the role, with its date, as the record has it', () => {
    const was = { _me: { co: 'co3' } }
    const mine = { _me: { co: 'co3', coSince: '2025-05-05', tables: [] } }
    const now = { _me: { co: 'co1', coSince: '2026-11-01' } }
    expect(put(was, mine, now, { byRole: true })).toEqual({ record: { _me: { ...now._me, tables: [] } }, clashes: [] })
    expect(put(was, mine, now)).toEqual({ record: mine, clashes: [['_me', 'co']] }) // chosen by hand: the member decides
    expect(put(was, mine, { _me: { co: 'co3' } }, { byRole: true }).record).toEqual(mine) // the same company
  })
})

// Phase 10.5: two devices give Storm Proven's earlier reports to operations at once. The list they were kept in (ll) goes
// whole, the operations (m, l) field by field: nothing is lost, the clash is named, and no report stands twice in the post.
describe('earlier reports given away on two devices at once', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  it('keeps every report, names the clash, and writes each report once', async () => {
    const { createEngine } = await import('./engine.js')
    const { BY } = await import('./rules.js')
    const { readBackup } = await import('./backup.js')
    const base = { stormProven: { r: { 0: true }, ll: { 0: [L(1), L(2)] } } }
    const here = { stormProven: { r: { 0: true }, ll: { 0: [L(2)] }, m: { 0: true }, l: { 0: L(1) } } } // the server has it
    const there = { stormProven: { r: { 0: true }, ll: { 0: [L(1)] }, m: { 1: true }, l: { 1: L(2) } } } // the draft
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect(record.stormProven).toEqual({ r: { 0: true }, ll: { 0: [L(1)] }, m: { 0: true, 1: true }, l: { 0: L(1), 1: L(2) } })
    expect(clashes).toEqual([['stormProven', 'll', '0']])
    const post = createEngine({ record }).app(BY.stormProven)
    expect(post).toContain(`> -# Reports: :1Inferno: [Inferno](${L(1)}) · :2Decapitation: [Decapitation](${L(2)})`)
    expect(post.split(L(1)).length - 1).toBe(1)
    // a backup of it reads back as it is
    expect(readBackup(JSON.stringify({ _docket: 1, ...record }))).toEqual({ record })
  })
})

// Final review of 10.5, 1: one earlier report given to Inferno on one device and to Decapitation on another. Both go in
// (m and l merge field by field, no clash): the record keeps both, and the card and the next step say so until it is settled.
describe('one earlier report given to two operations on two devices', () => {
  const A = 'https://discord.com/channels/1/2/100'
  it('keeps both, is never ready on it, and leads to the second until one is taken back', async () => {
    const { createEngine } = await import('./engine.js')
    const { BY, createRules } = await import('./rules.js')
    const { nextStep } = await import('./next.js')
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const held = Object.fromEntries(['crux', 'irae', 'ultrix', 'obluctor', 'mors', 'immortalis', 'ewVeterancy', 'ewClasses', 'rkFiredrakesstCompany'].map((k) => [k, { on: true, date: '2025-01-01', post: L(50) }]))
    const chaos = { m: { 4: true, 9: true }, l: { 4: L(3), 9: L(4) } }
    const base = { ...held, stormProven: { ...chaos, ll: { 0: [A] } } }
    const one = { ...held, stormProven: { m: { ...chaos.m, 0: true }, l: { ...chaos.l, 0: A } } } // the server has it
    const two = { ...held, stormProven: { m: { ...chaos.m, 1: true }, l: { ...chaos.l, 1: A } } } // the draft
    const { record, clashes } = putChanges(one, changesFrom(base, two))
    expect([record.stormProven.l[0], record.stormProven.l[1], clashes]).toEqual([A, A, []]) // both kept
    const step = (r) => {
      const rules = createRules(r)
      return nextStep(BY.stormProven, { rules, engine: createEngine({ record: structuredClone(r) }), drafts: [], stale: false, me: {}, held: [], confirmed: rules.rOn })
    }
    expect(step(record)).toEqual({ rank: 1, text: 'One report on two operations: Inferno and Decapitation', at: 'l-1' })
    const settled = structuredClone(record)
    delete settled.stormProven.l[1]
    expect(step(settled)).toEqual({ rank: 1, text: 'Add the report link: Decapitation', at: 'l-1' })
  })
})

// Review of the run posts, 1 and 5: a run's note changed on one device, its report link on another. The runs merge run by run,
// field by field, only where both devices still hold the same runs in the same order (by id); the count and links (n, cl_n)
// follow them, so the post and the runs table say the same.
describe('one run changed on two devices at once', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  const run = (id, u, note, t = '@' + id) => ({ t, d: '2026-12-01', u, m: {}, l: {}, ...(note ? { note } : {}), ...(id ? { id } : {}) })
  const entry = (...runs) => ({ on: true, runs, n: runs.length, cl_n: Object.fromEntries(runs.flatMap((r, i) => (r.u ? [[i, r.u]] : []))) })

  it('keeps one device’s note beside the other’s link, with no clash', async () => {
    const base = { mors: entry(run('a', L(1)), run('b', L(2))) }
    const here = { mors: entry(run('a', L(1)), run('b', L(3))) } // the server: run 2's link corrected
    const there = { mors: entry(run('a', L(1)), run('b', L(2), 'Run with the Tactical')) } // the draft: run 2's note
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect(record.mors).toEqual(entry(run('a', L(1)), run('b', L(3), 'Run with the Tactical')))
    expect(clashes).toEqual([])
    const { createEngine } = await import('./engine.js')
    const { BY } = await import('./rules.js')
    const e = createEngine({ record: structuredClone(record) })
    expect(e.runsTable(BY.mors)).toContain(`[__Team 2__](${L(3)})`)
    expect(e.app(BY.mors)).toContain(`[Report 2](${L(3)})`)
    expect(e.app(BY.mors)).not.toContain(L(2))
    // a backup of it reads back; a run's note in another form is damage (backup.js)
    const { readBackup } = await import('./backup.js')
    expect(readBackup(JSON.stringify({ _docket: 1, ...record }))).toEqual({ record })
    const bad = { mors: { ...record.mors, runs: [run('a', L(1)), { ...run('b', L(3)), note: 7 }] } }
    expect(readBackup(JSON.stringify({ _docket: 1, ...bad }))).toEqual({ error: 'This backup is damaged: “Mors Draconis” (runs) cannot be read.' })
    // a run's kill reports are lists, never null: the card counts them (Codex, 2026-12-23)
    const warp = (ll) => readBackup(JSON.stringify({ _docket: 1, apoWarp: { runs: [{ t: '', d: '2026-12-01', ll }] } }))
    expect(warp({ 3: [L(1)] }).error).toBe(undefined)
    expect(warp({ 3: null }).error).toContain('Warp Harvester')
  })

  it('names a field both changed, and the count and links follow the runs put back', () => {
    const base = { mors: entry(run('a', L(1))) }
    const { record, clashes } = putChanges({ mors: entry(run('a', L(2))) }, changesFrom(base, { mors: entry(run('a', L(3))) }))
    expect([record.mors, clashes]).toEqual([entry(run('a', L(3))), [['mors', 'runs', '0', 'u']]])
  })

  it('takes the runs whole where a run was added or taken out, and the links still follow them', () => {
    const base = { mors: entry(run('a', L(1)), run('b', L(2))) }
    const here = { mors: entry(run('a', L(1)), run('b', L(3))) }
    const there = { mors: entry(run('a', L(1))) } // the draft took run 2 out
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect([record.mors, clashes]).toEqual([entry(run('a', L(1))), [['mors', 'runs']]])
  })

  // Review 2, finding 5: one device adds Team A's link; the other takes Team A out and saves Team C. The count stays two, but
  // the runs are others: Team A's link must not go to Team B, and the clash is named.
  it('takes the runs whole, with a clash, where one was taken out and another added (the same count)', async () => {
    const base = { mors: entry(run('a', ''), run('b', '')) }
    const here = { mors: entry(run('b', ''), run('c', '')) } // the server: Team A out, Team C saved
    const there = { mors: entry(run('a', L(1)), run('b', '')) } // the draft: Team A's link
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect([record.mors, clashes]).toEqual([entry(run('a', L(1)), run('b', '')), [['mors', 'runs']]])
    const { createEngine } = await import('./engine.js')
    const { BY } = await import('./rules.js')
    expect(createEngine({ record: structuredClone(record) }).runsTable(BY.mors)).toContain(`[__Team 1__](${L(1)})**\n> @a`)
  })

  it('takes runs without ids (older ones) whole, as nobody can tell which is which', () => {
    const base = { mors: entry(run('', L(1), '', '@a'), run('', L(2), '', '@b')) }
    const here = { mors: entry(run('', L(1), '', '@a'), run('', L(3), '', '@b')) }
    const there = { mors: entry(run('', L(1), '', '@a'), run('', L(2), 'Run with the Tactical', '@b')) }
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect([record.mors, clashes]).toEqual([there.mors, [['mors', 'runs']]])
  })
})

// Review 3: two runs sharing an id (only a damaged import could bring that) say nothing about which run is which
describe('runs sharing an id', () => {
  const L = 'https://discord.com/channels/1/2/3'
  const run = (t, u = '') => ({ id: 'x', t, d: '2026-12-01', u, m: {}, l: {} })
  const entry = (...runs) => ({ on: true, runs, n: runs.length, cl_n: Object.fromEntries(runs.flatMap((r, i) => (r.u ? [[i, r.u]] : []))) })

  it('go whole, with a clash, so that no link goes to another team', () => {
    const base = { mors: entry(run('@a'), run('@b')) }
    const here = { mors: entry(run('@b'), run('@a')) } // the server: the two swapped
    const there = { mors: entry(run('@a', L), run('@b')) } // the draft: Team A's link
    const { record, clashes } = putChanges(here, changesFrom(base, there))
    expect([record.mors, clashes]).toEqual([there.mors, [['mors', 'runs']]])
  })

  it('make a backup damaged', async () => {
    const { readBackup } = await import('./backup.js')
    const record = { mors: entry(run('@a'), run('@b')) }
    expect(readBackup(JSON.stringify({ _docket: 1, ...record }))).toEqual({ error: 'This backup is damaged: “Mors Draconis” (runs) cannot be read.' })
  })
})
