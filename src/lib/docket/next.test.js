import { describe, it, expect } from 'vitest'
import { reactive } from 'vue'
import { ALL, BY, BY_CLASS, createRules, opFull, twinsOf } from './rules'
import { FOE, MISSIONS } from './catalogue'
import { createEngine } from './engine'
import { missingLinks, nextMissing, nextStep, sharedMission, stepsOf } from './next'

// Invented records only.
const L = (n) => `https://discord.com/channels/1/2/${n}`
const links = (n) => Array.from({ length: n }, (_, i) => L(i + 1))
const docketOf = (record, more = {}) => {
  const rules = createRules(record)
  const engine = createEngine({ record: structuredClone(record) })
  return { rules, engine, drafts: [], stale: false, me: {}, held: [], confirmed: rules.rOn, ...more }
}
const next = (k, entry = {}, more = {}, others = {}) => nextStep(BY[k], docketOf({ ...others, [k]: entry }, more))

describe('Enduring Shield Vigil', () => {
  // three Tyranid and three Chaos missions: six Tyranid ones are not enough (Codex, 2026-12-23)
  const ops = (list) => ({ team: 'Brother A, Brother B', m: Object.fromEntries(list.map((i) => [i, true])), l: Object.fromEntries(list.map((i) => [i, L(i + 1)])) })
  it('asks for both enemies', () => {
    const judiciar = { rkJudiciarChaplain: { on: true } } // Judiciar or higher (user, 2026-12-24, still to be confirmed)
    expect(next('recShield', ops([0, 1, 5, 6, 8, 10]), {}, judiciar).at).not.toBe('write')
    expect(next('recShield', ops([0, 1, 5, 3, 4, 7]), {}, judiciar).at).toBe('write')
    expect(next('recShield', ops([0, 1, 5, 3, 4, 7])).at).not.toBe('write') // without the rank
  })
})
const rowAt = (k, find) => BY[k].req.findIndex((x) => (x.t || x).includes(find))

// Phase 10.5: Storm Proven is proven by its operations, as a Dominus card is
describe('Storm Proven by its operations', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  const HELD = ['crux', 'irae', 'ultrix', 'obluctor', 'mors', 'immortalis', 'ewVeterancy', 'ewClasses', 'rkFiredrakesstCompany']
  const of = (s) => {
    const record = { ...Object.fromEntries(HELD.map((k) => [k, { on: true, date: '2025-01-01', post: L(50) }])), stormProven: s }
    const docket = docketOf(record)
    return [Math.round(docket.rules.prog(BY.stormProven) * 15), nextStep(BY.stormProven, docket)]
  }
  const FOUR = { 0: true, 1: true, 4: true, 9: true }

  it('counts four operations beside its eleven rows, and asks for the next one', () => {
    expect(of({})).toEqual([9, { rank: 2, text: 'Next operation: Inferno', at: 'l-0', op: 0 }])
    expect(of({ m: FOUR })).toEqual([15, { rank: 1, text: 'Add the report link: Inferno', at: 'l-0' }])
    expect(of({ m: FOUR, l: { 0: L(1), 1: L(2), 4: L(3), 9: L(4) } })).toEqual([15, { rank: 1, text: 'Ready: write the application', at: 'write' }])
  })

  it('keeps older ticks by hand and the reports of before, which make it no more ready', () => {
    const [n, step] = of({ r: { 0: true, 1: true }, ll: { 0: [L(1), L(2)], 1: [L(3), L(4)] } })
    expect([n, step.at]).toEqual([11, 'l-0'])
    expect(missingLinks(BY.stormProven, docketOf({ stormProven: { r: { 0: true }, ll: { 0: ['pending'] } } }))).toEqual([]) // no field of its own any more
  })

  it('is whole once earned', () => {
    const docket = docketOf({ stormProven: { on: true, ll: { 0: [L(1)] } } })
    expect(docket.rules.prog(BY.stormProven)).toBe(1)
  })
})

describe('nextStep', () => {
  it('sends a draft that touches the card to the decision first, whatever else is open', () => {
    const drafts = [{ changes: { irae: {} } }, { changes: { rkCompanyAncient: {} } }]
    expect(next('rkCompanyAncient', { rs: { 6: '2' } }, { drafts })).toEqual({
      rank: 0,
      text: 'Decide on your waiting changes first',
      at: 'conflict',
    })
    expect(next('numquam', {}, { drafts }).rank).toBe(2)
    expect(next('irae', { on: true }, { drafts }).rank).toBe(0) // an earned card too
  })

  // Phase 8.3: without the class of the build nobody knows which Peritus accolade is asked for
  it('asks for the Build class in the place of its row, and only while the row waits for it', () => {
    const K = 'perComperio'
    const ops = { m: Object.fromEntries(BY[K].ms.map((i) => [i, true])), l: Object.fromEntries(BY[K].ms.map((i) => [i, L(i)])) }
    const per = { perPrincipii: { on: true } }
    const step = (entry, others = {}, more) => next(K, entry, more, others)
    expect(step({})).toMatchObject({ op: BY[K].ms[0], at: 'l-' + BY[K].ms[0] }) // the operations first, as before
    expect(step(ops)).toMatchObject({ at: 'r-0' })
    expect(step({ ...ops, r: { 0: true } }, per)).toEqual({ rank: 1, text: 'Select your build class', at: 'cls' })
    expect(step({ ...ops, r: { 0: true }, cls: 'Dreadnought' }, per).at).toBe('cls')
    expect(step({ ...ops, r: { 0: true }, cls: 'Heavy' }, per)).toMatchObject({ at: 'r-1' })
    expect(step({ ...ops, r: { 0: true } }, { perTotalum: { on: true } })).toMatchObject({ at: 'r-1' })
    expect(step({ ...ops, r: { 0: true, 2: true } })).toMatchObject({ at: 'r-1' }) // an older tick by hand
    expect(step({ ...ops, r: { 0: true, 1: true, 3: true }, rl: { 0: L(1), 1: L(1), 3: L(1) }, cls: 'Heavy' })).toMatchObject({ at: 'r-2', text: 'Still needed: Peritus Principii' })
    // first what was begun, and a draft before all
    expect(step({ ...ops, r: { 0: true }, rl: { 3: 'pending' } })).toMatchObject({ at: 'rl-3' })
    expect(step({ ...ops, r: { 0: true } }, {}, { drafts: [{ changes: { [K]: {} } }] })).toMatchObject({ rank: 0, at: 'conflict' })
    expect(step({ on: true })).toMatchObject({ rank: 3 })
  })

  it.each(['rkCompanyAncient', 'rkCompanyChampion'])('leads through the contest of %s', (k) => {
    const [a, b, c, d, r1, r2] = BY[k].req.flatMap((x, i) => (x.sc ? [i] : []))
    const step = (rs, on = []) => next(k, { rs, r: Object.fromEntries(on.map((i) => [i, true])) })
    const times = { [a]: '20', [b]: '20', [c]: '20', [d]: '20' }
    const all = [a, b, c, d]
    expect(step({ [a]: '2' })).toMatchObject({ rank: 1, at: 'r-' + a })
    expect(step({ [a]: '2' }).text).toMatch(/^Review the time: .+ · 2:00 · provisional$/)
    expect(step({ [a]: 'two' }).text).toMatch(/^Check the time: .+ · two$/)
    expect(step({ [a]: 'two' }, [a]).at).toBe('rs-' + a)
    expect(step({ [b]: '20' }, [a, b])).toMatchObject({ at: 'rs-' + a }) // ticked without its time
    expect(step({ ...times, [r1]: '2–2' }, all)).toMatchObject({ at: 'rs-' + r1 })
    expect(step({ ...times, [r1]: '3–2' }, all)).toMatchObject({ at: 'r-' + r1 })
    // a time the member ticked, but a waiting draft of another row disputes: never final
    const open = docketOf({ [k]: { rs: times, r: { [a]: true, [b]: true, [c]: true, [d]: true } } }, { confirmed: (_, i) => i !== b })
    expect(nextStep(BY[k], open).at).toBe('r-' + b)
    // out: confirm what is typed, then nothing more, neither a missing time nor a round
    const out = { [a]: '2:00:01', [r1]: '3–2' }
    expect(step(out).at).toBe('r-' + a)
    expect(step(out, [a, r2])).toEqual({ rank: 1, text: 'Stage 1: 2:00:01 · over 2 h: out', at: undefined })
    const slow = { [a]: '30', [b]: '30', [c]: '30', [d]: '30', [r1]: '0–3', [r2]: '0–3', [r2 + 1]: '3–0' }
    expect(step(slow, [...all, r1, r2, r2 + 1]).text).toMatch(/^Stage 2: .*out$/)
  })

  it('leads to the report that is not a whole link yet, then asks for the next one', () => {
    const i = rowAt('rkBattleBrother', 'Completed at least 8')
    const step = (list) => next('rkBattleBrother', { ll: { [i]: list } })
    expect(step([...links(7), 'pending'])).toMatchObject({ rank: 1, at: `ll-${i}-7` })
    expect(step([...links(7), 'pending']).text).toMatch(/^Complete report 8 · 7 of 8: /)
    expect(step(['pending', L(1)]).at).toBe(`ll-${i}-0`)
    expect(step(links(3))).toMatchObject({ at: `ll-${i}-3` })
    expect(step(links(3)).text).toMatch(/^Add a report · 3 of 8: /)
    expect(step(links(8))).toMatchObject({ at: 'r-' + i }) // its tick was taken back
  })

  it('numbers a grouped report within its group, as its field is', () => {
    const i = BY.masterArms.req.findIndex((x) => x.per)
    const n = BY.masterArms.req[i].links / BY.masterArms.req[i].per.length
    const list = [L(1), ...Array(n - 1).fill(''), 'pending']
    expect(next('masterArms', { ll: { [i]: list } })).toMatchObject({ at: `ll-${i}-${n}` })
    expect(next('masterArms', { ll: { [i]: list } }).text).toMatch(/^Complete report 1 · 1 of 12: /)
    expect(next('masterArms', { ll: { [i]: [L(1), ...Array(n - 1).fill(''), L(2)] } }).at).toBe(`ll-${i}-1`)
  })

  // Review of 5db8140, 3
  const grouped = ALL.flatMap((a) => (a.req || []).flatMap((x, i) => (x.per ? [[a.k, i, x.links, x.links / x.per.length]] : [])))
  it('knows the grouped rows', () => expect(grouped).toHaveLength(16))
  it.each(grouped)('offers the first free place of %s row %i, however long the list is', (k, i, need, n) => {
    const step = (list, r) => next(k, { ll: { [i]: list }, ...(r && { r }) })
    const free = (count, j) => ({ rank: 1, at: `ll-${i}-${j}`, text: expect.stringMatching(new RegExp(`^Add a report · ${count} of ${need}: `)) })
    const last = [...Array(need - n).fill(''), ...links(n)]
    expect(step(last)).toEqual(free(n, 0))
    const gap = links(need).with(n, '')
    expect(step(gap)).toEqual(free(need - 1, n))
    expect(step(links(need))).toMatchObject({ rank: 1, at: 'r-' + i, text: expect.stringMatching(/^Confirm: /) })
    expect(step(gap, { [i]: true }).at).not.toBe('r-' + i) // ticked by hand: the tick stays, nothing to confirm
    expect(missingLinks(BY[k], docketOf({ [k]: { ll: { [i]: gap }, r: { [i]: true } } }))).toMatchObject([{ at: `ll-${i}-${n}` }])
  })

  it('completes or confirms the operation a link was typed on', () => {
    expect(next('numquam', { l: { 1: 'pending' } })).toEqual({ rank: 1, text: `Complete the report link: ${MISSIONS[1][0]}`, at: 'l-1' })
    expect(next('numquam', { m: { 0: true }, l: { 0: L(1), 1: L(2) } }).at).toBe('l-1')
  })

  it('offers the next operation the card still takes: the number needed, the enemy asked for', () => {
    expect(next('numquam')).toEqual({ rank: 2, text: `Next operation: ${MISSIONS[0][0]}`, at: 'l-0', op: 0 })
    const k = 'domLegionarii'
    const m = {}
    const l = {} // every card is in the new design: an operation is ticked by its whole report (linkTicks)
    for (let step = next(k); step.op !== undefined; step = next(k, { m, l })) [m[step.op], l[step.op]] = [true, L(step.op)]
    expect(Object.keys(m)).toHaveLength(BY[k].need)
    expect(Object.keys(m).every((i) => opFull(BY[k], { m }, +i))).toBe(true)
    expect(createRules({ [k]: { m } }).rOn(BY[k], rowAt(k, 'Tyranid'))).toBe(true)
    const late = MISSIONS.findIndex(([, , since]) => since > 1)
    const before = Object.fromEntries(MISSIONS.flatMap(([, , since], i) => (since > 1 ? [] : [[i, true]])))
    expect(next('numquam', { m: before }).at).toBe('l-' + late)
  })

  it('names what is needed from other cards, and waits for roles it cannot read', () => {
    const { text } = next('proTotalum')
    expect(text).toMatch(/^Still needed: /)
    const held = rowAt('rkCompanyAncient', 'Hold Company Veteran')
    const entry = { r: Object.fromEntries(BY.rkCompanyAncient.req.flatMap((x, i) => (x.a || x.held ? [] : [[i, true]]))), rs: {} }
    BY.rkCompanyAncient.req.forEach((x, i) => x.sc && (entry.rs[i] = x.sc === 'Time' ? '20' : '3–2'))
    expect(next('rkCompanyAncient', entry)).toMatchObject({ at: 'r-' + held, text: expect.stringMatching(/^Still needed: Hold/) })
    expect(next('rkCompanyAncient', entry, { stale: true }).text).toMatch(/^Waiting for your Discord roles: Hold/)
    expect(next('rkCompanyAncient', entry, { me: null }).text).toMatch(/^Waiting for your Discord roles: Hold/)
    expect(next('proTotalum', {}, { stale: true }).text).toMatch(/^Still needed: /) // accolades, not roles
  })

  it('counts up a counter, and asks for the names that recommend', () => {
    expect(next('libWarp', { cm: 12 })).toEqual({ rank: 1, text: 'Next: Chaos missions (last 90 days) · 12 of 60', at: 'c-cm' })
    const i = BY.rkSergeant.req.findIndex((x) => x.who)
    expect(next('rkSergeant', { rn: { [i]: 'Brother One' } })).toMatchObject({ text: 'Add a recommendation · 1 of 3', at: 'rn-' + i })
    expect(next('rkSergeant', { rn: { [i]: 'One, Two, Three' } })).toMatchObject({ at: 'r-' + i }) // its tick was taken back
  })

  it('asks for the team, then the missing links, then the application', () => {
    const m = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
    const l = Object.fromEntries(MISSIONS.map((_, i) => [i, L(i)]))
    expect(next('numquam', { m })).toMatchObject({ at: 'team' })
    expect(next('numquam', { m, team: 'Brother One', l: { ...l, 2: undefined } })).toMatchObject({ at: 'l-2' })
    expect(next('numquam', { m, l, team: 'Brother One' })).toEqual({ rank: 1, text: 'Ready: write the application', at: 'write' })
  })

  it('gives a closed card no task, and a card without a checklist only its card', () => {
    expect(next('numquam', { on: true })).toEqual({ rank: 3, text: '' })
    expect(next('reliquiiLegionarii', {}, {}, { reliquii: { on: true } }).rank).toBe(3) // covered by the Totalum
    expect(next('rkScout')).toEqual({ rank: 2, text: 'See what it takes', at: undefined })
  })

  it('has a step for every card and changes no record', () => {
    for (const a of ALL) {
      const record = Object.freeze({ [a.k]: Object.freeze({ team: 'Brother One' }) })
      const step = nextStep(a, docketOf(record))
      expect([a.k, step.rank === 3 || !!step.text]).toEqual([a.k, true])
      expect(step.text).not.toMatch(/undefined|NaN|\{\w+\}/)
    }
  })
})

// Review of phase 8.1: an import may bring a text of nothing but spaces. It says no more than an empty one, anywhere.
describe('a text of spaces', () => {
  const reports = rowAt('rkBattleBrother', 'Completed at least 8')
  const grouped = BY.masterArms.req.findIndex((x) => x.per)
  const rows = (k, value) => Object.fromEntries(BY[k].req.map((_, i) => [i, value]))
  const ticked = (k) => ({ r: rows(k, true) })
  const every = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
  const CASES = [
    ['an operation’s report', 'irae', (v) => ({ l: { 0: v } })],
    ['the report of a ticked operation', 'irae', (v) => ({ m: { 0: true }, l: { 0: v } })],
    ['a requirement’s report', 'finalTempering', (v) => ({ rl: rows('finalTempering', v) })],
    ['the report of a ticked requirement', 'finalTempering', (v) => ({ ...ticked('finalTempering'), rl: rows('finalTempering', v) })],
    ['the report of a ticked requirement of a rank', 'rkLexicanium', (v) => ({ ...ticked('rkLexicanium'), rl: rows('rkLexicanium', v) })],
    ['a proctor’s report', 'dracoPrimus', (v) => ({ m: { 0: true, 3: true }, rl: { 0: v, 1: v } })],
    ['a first of several reports', 'rkBattleBrother', (v) => ({ ll: { [reports]: [v, L(1)] } })],
    ['the only one of several reports', 'rkBattleBrother', (v) => ({ ll: { [reports]: [v] } })],
    ['one pasted before the row asked for several', 'rkBattleBrother', (v) => ({ rl: { [reports]: v } })],
    ['a gap in grouped reports', 'masterArms', (v) => ({ ll: { [grouped]: [L(1), v, L(2)] } })],
    ['a contest’s times', 'rkCompanyAncient', (v) => ({ rs: rows('rkCompanyAncient', v) })],
    ['a contest’s ticked times', 'rkCompanyAncient', (v) => ({ ...ticked('rkCompanyAncient'), rs: rows('rkCompanyAncient', v) })],
    ['a contest’s scores', 'rkCompanyAncient', (v) => ({ rs: { 6: '20', 7: '20', 8: '20', 9: '20', 10: v }, r: { 6: true, 7: true, 8: true, 9: true } })],
    ['the names that recommend', 'rkSergeant', (v) => ({ rn: rows('rkSergeant', v) })],
    ['the team', 'numquam', (v) => ({ m: every, team: v })],
    ['a granted post', 'numquam', (v) => ({ on: true, post: v })],
  ]
  const says = (k, entry) => {
    const docket = docketOf({ [k]: entry })
    return { status: docket.rules.status(BY[k]), next: nextStep(BY[k], docket), missing: missingLinks(BY[k], docket) }
  }
  it.each(CASES)('is an empty one: %s (%s)', (_, k, entry) => {
    const before = JSON.stringify(entry(' \t '))
    const record = entry(' \t ')
    expect(says(k, record)).toEqual(says(k, entry('')))
    expect(JSON.stringify(record)).toBe(before) // what is stored stays
  })

  it('is an empty one in every text field of every card, ticked or not', () => {
    const same = (n, v) => Object.fromEntries([...Array(n)].map((_, i) => [i, v]))
    const ops = (v) => same(MISSIONS.length, v)
    const all = (ticks, v, lists) => {
      const docket = docketOf(
        Object.fromEntries(
          ALL.map((a) => {
            const req = (x) => same((a.req || []).length, x)
            const ticked = { ...(ticks.m && { m: ops(true) }), ...(ticks.r && { r: req(true) }), ...(ticks.on && { on: true }) }
            return [a.k, { ...ticked, l: ops(v), rl: req(v), rs: req(v), rn: req(v), team: v, u: v, note: v, post: v, ...(lists && { ll: req([v, v]) }) }]
          }),
        ),
      )
      return ALL.map((a) => [a.k, docket.rules.status(a), nextStep(a, docket), missingLinks(a, docket)])
    }
    for (const ticks of [{}, { m: 1 }, { r: 1 }, { m: 1, r: 1 }, { on: 1 }])
      for (const lists of [false, true]) expect(all(ticks, '   ', lists)).toEqual(all(ticks, '', lists))
  })

  it('asks for nothing on an untouched card, and still for what was begun', () => {
    expect(next('irae', { pin: true, l: { 0: '   ' } })).toEqual({ rank: 2, text: 'Next operation: Inferno', at: 'l-0', op: 0 })
    expect(next('irae', { l: { 0: ' pending ' } })).toEqual({ rank: 1, text: 'Complete the report link: Inferno', at: 'l-0' })
    expect(next('irae', { l: { 0: L(1) } })).toEqual({ rank: 1, text: 'Confirm: Inferno', at: 'l-0' })
    expect(next('irae', { m: { 0: true }, l: { 0: '  ' } }).op).toBe(1) // the tick stands
    expect(next('rkBattleBrother', { ll: { [reports]: [' ', 'pending'] } }).at).toBe(`ll-${reports}-1`)
    expect(next('rkCompanyAncient', { rs: { 6: ' ', 7: 'two' } })).toMatchObject({ rank: 1, at: 'rs-7' })
  })
})

// Review of phase 7: a proctor's row ticks only from With proctor on an operation, so nothing may ask to confirm it.
const PROCTOR = ['obluctor', 'dracoPrimus', 'art3'].flatMap((k) => BY[k].req.flatMap((x, i) => (x.proctor ? [[k, i, x.proctor]] : [])))
describe.each(PROCTOR)('the proctor of %s #%i, %s', (k, i, foe) => {
  const other = foe === 'Chaos' ? 'Tyranid' : 'Chaos'
  const opsOf = (f) => MISSIONS.flatMap(([n], m) => (FOE[n] === f ? [m] : []))
  const on = (ms) => Object.fromEntries(ms.map((m) => [m, true]))
  const [first, second, last] = [...opsOf(foe).slice(0, 2), opsOf(foe).at(-1)]
  const rl = { [i]: L(1) }

  it('leads a report to the With proctor of the operation, not to the locked row', () => {
    const entry = { m: on([first]), rl }
    expect(next(k, entry)).toEqual({ rank: 1, text: `Mark With proctor: ${MISSIONS[first][0]}`, at: 'pr-' + first })
    expect(next(k, { ...entry, pr: { [first]: true } }).op).toBeDefined() // witnessed: on to the next operation
  })

  it('names none where several could be meant, and starts at the first', () => {
    const entry = { m: on([last, second]), rl }
    expect(next(k, entry)).toEqual({ rank: 1, text: `Mark With proctor: one of your ${foe} operations`, at: 'pr-' + second })
  })

  it('asks for an operation while none of that enemy is done, whatever is marked', () => {
    const m = on(opsOf(other).slice(0, 1))
    for (const entry of [{ rl }, { rl, m }, { rl, m, pr: { [first]: true } }]) {
      const step = next(k, entry)
      expect(step).toEqual({ rank: expect.any(Number), text: `Next operation: ${MISSIONS[step.op][0]}`, at: 'l-' + step.op, op: step.op })
    }
  })

  it('completes a link first, and leaves an older tick by hand alone', () => {
    expect(next(k, { m: on([first]), rl: { [i]: 'pending' } })).toMatchObject({ at: 'rl-' + i, text: expect.stringMatching(/^Complete the report link/) })
    expect(next(k, { m: on([first]), rl, r: { [i]: true } }).op).toBeDefined()
  })

  it('without a report asks for the operations first, then for the mark', () => {
    expect(next(k, { m: on([first]) }).op).toBeDefined()
    const m = on(MISSIONS.map((_, j) => j))
    const pr = { [opsOf(other)[0]]: true }
    expect(next(k, { m, pr })).toMatchObject({ text: `Mark With proctor: one of your ${foe} operations`, at: 'pr-' + first })
  })
})

it('says what a proctor row needs where the card takes no more operations', () => {
  const m = Object.fromEntries(MISSIONS.flatMap(([n], j) => (FOE[n] === 'Chaos' ? [] : [[j, true]])).slice(0, 7))
  expect(next('art3', { m, rl: { 0: L(1) }, pr: { 0: true }, r: { 2: true } })).toMatchObject({ at: 'r-0', text: 'Still needed: Proctor witnessed a full Chaos operation' })
})

describe('missingLinks', () => {
  const missing = (k, entry) => missingLinks(BY[k], docketOf({ [k]: entry }))
  it('counts only whole links, as the post does', () => {
    const i = rowAt('rkBattleBrother', 'Completed at least 8')
    const entry = (list) => ({ r: { [i]: true }, ll: { [i]: list } })
    expect(missing('rkBattleBrother', entry([...links(7), 'pending']))).toMatchObject([{ at: `ll-${i}-7` }])
    expect(missing('rkBattleBrother', entry(links(8)))).toEqual([])
    expect(missing('numquam', { m: { 0: true }, l: { 0: 'pending' } })).toMatchObject([{ at: 'l-0' }])
    expect(missing('numquam', { on: true, post: 'pending' })).toEqual([{ text: 'Granted post', at: 'post' }])
  })
  // Review of 5db8140, 4
  it('asks for the granted post only where the card keeps one', () => {
    const asked = (a) => missing(a.k, { on: true }).some((x) => x.at === 'post')
    expect(ALL.filter((a) => (a.plain || a.norecord) && asked(a))).toEqual([])
    expect(ALL.filter((a) => a.plain || a.norecord)).toHaveLength(8)
    expect(['numquam', 'rkScout', 'rkCaptain', 'proTotalum'].every((k) => asked(BY[k]))).toBe(true)
  })
  it('asks for none where the card has no field for it', () => {
    const i = BY.obluctor.req.findIndex((x) => x.proctor)
    expect(missing('obluctor', { r: { [i]: true } })).toEqual([])
  })
})

// Phase 10.3: the missing links one after another, by missingLinks alone.
describe('nextMissing', () => {
  const B = rowAt('rkBattleBrother', 'Completed at least 8')
  const CARDS = ['numquam', 'rkBattleBrother', 'rkScout'].map((k) => BY[k])
  const RECORD = {
    numquam: { m: { 0: true, 1: true, 2: true }, l: { 1: 'pending' } }, // three, one of them begun
    rkBattleBrother: { r: { [B]: true }, ll: { [B]: links(8).with(2, '').with(5, '') } }, // one row, two gaps
    rkScout: { on: true }, // its granted post
  }
  const walk = (record, from, n) => {
    const docket = docketOf(record)
    const out = []
    for (let x = from; out.length < n; out.push(x.at ? `${x.k} ${x.at}` : x)) x = nextMissing(CARDS, docket, x)
    return out
  }

  it('goes through the rest of the card, then the cards after it, then round from the first, and changes nothing', () => {
    const record = structuredClone(RECORD)
    expect(walk(record, { k: 'numquam', at: 'l-0', pos: 0 }, 6)).toEqual(['numquam l-1', 'numquam l-2', `rkBattleBrother ll-${B}-2`, `rkBattleBrother ll-${B}-5`, 'rkScout post', 'numquam l-0'])
    // in at a later card, every other one is still reached
    expect(walk(record, { k: 'rkBattleBrother', at: `ll-${B}-2`, pos: 0 }, 5)).toEqual([`rkBattleBrother ll-${B}-5`, 'rkScout post', 'numquam l-0', 'numquam l-1', 'numquam l-2'])
    expect(record).toEqual(RECORD)
  })

  it('goes on from the place of one just filled in: the next gap of a grouped row, or what stood after it', () => {
    const filled = { ...RECORD, rkBattleBrother: { ...RECORD.rkBattleBrother, ll: { [B]: links(8).with(5, '') } } }
    expect(walk(filled, { k: 'rkBattleBrother', at: `ll-${B}-2`, pos: 0 }, 1)).toEqual([`rkBattleBrother ll-${B}-5`])
    const one = { ...RECORD, numquam: { ...RECORD.numquam, l: { 0: L(1), 1: 'pending' } } }
    expect(walk(one, { k: 'numquam', at: 'l-0', pos: 0 }, 1)).toEqual(['numquam l-1'])
  })

  // Review of 10.3, 1: every report field a row shows and still misses, at its own place, and none the card does not show
  it('goes through every missing report of one row, a begun one kept for last', () => {
    const at = (k, record, from) => walk(record, from, 1)[0]
    // Mechadendrite Expert, build 1: four reports, the first begun
    const begun = { armMech: { r: { 0: true }, ll: { 0: ['pending'] } } }
    const from = (record, at, pos) => nextMissing([BY.armMech], docketOf(record), { k: 'armMech', at, pos })
    expect(from(begun, 'll-0-0', 0)).toEqual({ k: 'armMech', at: 'll-0-1', pos: 1 })
    expect(missingLinks(BY.armMech, docketOf(begun))).toEqual([{ text: expect.any(String), at: 'll-0-0' }]) // the Overview's one line, as before
    const filled = { armMech: { r: { 0: true }, ll: { 0: ['pending', L(1)] } } }
    expect(from(filled, 'll-0-1', 1)).toEqual({ k: 'armMech', at: 'll-0-2', pos: 1 })
    expect(from(filled, 'll-0-2', 1)).toEqual({ k: 'armMech', at: 'll-0-0', pos: 0 }) // the begun one last
    // Master of Arms row 2: four groups of three, its first and its last place open
    const arms = { masterArms: { r: { 2: true }, ll: { 2: links(12).with(0, '').with(11, '') } } }
    expect(missingLinks(BY.masterArms, docketOf(arms), true).map((x) => x.at)).toEqual(['ll-2-0', 'll-2-11'])
    expect(nextMissing([BY.masterArms], docketOf(arms), { k: 'masterArms', at: 'll-2-0', pos: 0 })).toMatchObject({ at: 'll-2-11' })
    expect(at('rkBattleBrother', RECORD, { k: 'rkBattleBrother', at: `ll-${B}-2`, pos: 0 })).toBe(`rkBattleBrother ll-${B}-5`)
    // only the fields the card shows: one more than the list holds, or up to one after a group's last typed place
    expect(missingLinks(BY.rkBattleBrother, docketOf({ rkBattleBrother: { r: { [B]: true }, ll: { [B]: links(3) } } }), true).map((x) => x.at)).toEqual([`ll-${B}-3`])
    expect(missingLinks(BY.masterArms, docketOf({ masterArms: { r: { 2: true }, ll: { 2: [L(1)] } } }), true).map((x) => x.at)).toEqual(['ll-2-1', 'll-2-3', 'll-2-6', 'll-2-9'])
  })

  // every row with several reports in the catalogue: a begun first report, then each other field it shows, the begun one last
  const MULTI = ALL.flatMap((a) => (a.req || []).flatMap((x, i) => ((x.links || 0) > 1 ? [[a.k, i]] : [])))
  it('knows the rows with several reports', () => expect([MULTI.length, new Set(MULTI.map(([k]) => k)).size]).toEqual([79, 31])) // + the 5th Company's operations on Company Champion and Ancient (2026-12-28); + Defender of the Final Vault's seven company trackers and its events, Medica Ignis's Forging Trials, Warp Harvester's three maps; Storm Proven's two rows are its operations now; + four of each Sergeant-at-Arms tracker; + Mechadendrite Praeceptor's three builds
  it.each(MULTI)('reaches every field of %s row %i still missing a report', (k, i) => {
    const only = BY[k].req[i].only // a company's own row counts for its members alone
    const docket = docketOf({ [k]: { r: { [i]: true }, ll: { [i]: ['pending'] } }, ...(only && { _me: { co: 'co' + only } }) })
    const list = missingLinks(BY[k], docket, true)
    expect(list.length).toBeGreaterThan(1)
    expect(list[0].at).toBe(`ll-${i}-0`)
    const seen = []
    for (let x = { k, ...list[0], pos: 0 }; seen.length < list.length; seen.push(x.at)) x = nextMissing([BY[k]], docket, x)
    expect(seen).toEqual([...list.slice(1), list[0]].map((y) => y.at))
  })

  it('brings one skipped back last, says when only that one is left, and when none is', () => {
    expect(walk(RECORD, { k: 'numquam', at: 'l-1', pos: 1 }, 6)).toEqual(['numquam l-2', `rkBattleBrother ll-${B}-2`, `rkBattleBrother ll-${B}-5`, 'rkScout post', 'numquam l-0', 'numquam l-1'])
    const only = { numquam: { m: { 1: true }, l: { 1: 'pending' } } }
    expect(walk(only, { k: 'numquam', at: 'l-1', pos: 0 }, 1)).toEqual([{ last: true }])
    expect(walk(only, { k: 'rkScout', at: 'post', pos: 0 }, 1)).toEqual(['numquam l-1'])
    expect(nextMissing(CARDS, docketOf({ numquam: { m: { 1: true }, l: { 1: L(1) } } }), { k: 'numquam', at: 'l-1', pos: 0 })).toBe(null)
  })
})

// Phase 4: one mission for several tracked cards.
describe('sharedMission', () => {
  const FIVE = ['irae', 'aeternum', 'punctum', 'domLegionarii', 'art3']
  const op = (name) => MISSIONS.findIndex((m) => m[0] === name)
  const plan = (keys, record = {}, more = {}) => {
    const docket = docketOf(record, more)
    return sharedMission(keys.map((k) => ({ a: BY[k], ...nextStep(BY[k], docket) })), docket)
  }
  const keysOf = (p) => p?.cards.map((x) => x.a.k)
  const about = (p, k) => p.cards.find((x) => x.a.k === k)

  it('names the mission all five ask for next, and changes nothing', () => {
    const record = Object.fromEntries(FIVE.map((k) => [k, { pin: true }]))
    const before = JSON.stringify(record)
    const p = plan(FIVE, record)
    expect([MISSIONS[p.op][0], keysOf(p)]).toEqual(['Inferno', FIVE])
    expect(JSON.stringify(record)).toBe(before)
  })

  it('leaves out what is earned and what that covers', () => {
    expect(keysOf(plan(FIVE, { irae: { on: true } }))).toEqual(['domLegionarii', 'art3'])
  })

  it('leaves out a card with something of its own to do first, at the same place or not', () => {
    const confirm = { irae: { l: { 0: L(1) } } }
    expect(next('irae', confirm.irae)).toEqual({ rank: 1, text: 'Confirm: Inferno', at: 'l-0' }) // no op: nothing to play
    expect(keysOf(plan(FIVE, confirm))).toEqual(FIVE.slice(1))
    expect(keysOf(plan(FIVE, { irae: { l: { 0: 'pending' } } }))).toEqual(FIVE.slice(1))
    expect(keysOf(plan(FIVE, {}, { drafts: [{ changes: { art3: {} } }] }))).toEqual(FIVE.slice(0, 4))
  })

  it('asks for two at least', () => {
    expect(plan([])).toBeNull()
    expect(plan(['irae'])).toBeNull()
    expect(plan(['irae', 'libWarp', 'rkScout'])).toBeNull()
    expect(plan(['recDevourer', 'recFlame'])).toBeNull() // Tyranid missions and Chaos missions
  })

  it('takes the mission most cards ask for, and the first in the game’s order when several do', () => {
    const past = { m: { 0: true } } // next: Decapitation
    expect(plan(['irae', 'aeternum', 'numquam'], { irae: past, aeternum: past }).op).toBe(1)
    expect(plan(['irae', 'aeternum', 'numquam', 'punctum'], { irae: past, aeternum: past }).op).toBe(0)
    expect(plan(['numquam', 'punctum', 'irae', 'aeternum'], { numquam: past, punctum: past }).op).toBe(0)
  })

  it('keeps to the enemies a card still needs', () => {
    const two = { domLegionarii: { m: { 0: true, 1: true } } } // both Tyranid operations done: next a Chaos one
    expect(MISSIONS[plan(['irae', 'domLegionarii'], two).op][0]).toBe('Reliquary') // not Inferno, which irae asks for
    const p = plan(['recFlame', 'domLegionarii'], two)
    expect([MISSIONS[p.op][0], about(p, 'domLegionarii').facts]).toEqual([
      'Reliquary',
      'Tactical · Absolute custom · 2 Tyranid + 2 Chaos · 2 of 4 operations · Chaos 0 of 2 · own stratagem modifiers',
    ])
  })

  it('takes an operation whose report is only spaces as open', () => {
    const p = plan(['irae', 'numquam'], { irae: { l: { 0: '   ' } } })
    expect([p.op, p.direct, keysOf(p)]).toEqual([0, true, ['irae', 'numquam']])
    expect(p).toEqual(plan(['irae', 'numquam'], { irae: { l: { 0: '' } } }))
    // also when another is the next of each
    const m = { irae: { m: { 1: true }, l: { 0: 'pending' } }, numquam: {} }
    expect(plan(['irae', 'numquam'], m)).toBeNull() // begun: that card has its own thing to do
  })
  it('counts a report of a proctor as no new operation', () => {
    const m = { [op('Reliquary')]: true }
    expect(plan(['dracoPrimus', 'obluctor'], { dracoPrimus: { m }, obluctor: { m } }).op).toBe(op('Inferno'))
    const marked = { dracoPrimus: { m, rl: { 0: L(1) } }, obluctor: { m } }
    expect(nextStep(BY.dracoPrimus, docketOf(marked))).not.toHaveProperty('op')
    expect(plan(['dracoPrimus', 'obluctor'], marked)).toBeNull()
  })
  it('says what each card asks of the run, and what is not met yet', () => {
    const p = plan(FIVE, { art3: { m: { 3: true } } })
    expect(about(p, 'irae')).toMatchObject({ facts: `Absolute · zero team incaps · 0 of ${MISSIONS.length} operations`, open: [] })
    expect(about(p, 'art3').facts).toContain('true solo · 3 Tyranid, 3 Chaos, 1 hybrid · 1 of 7 operations')
    expect(about(p, 'art3').open).toEqual([expect.stringContaining('Firedrake Veteran'), expect.stringContaining('full Tyranid operation')])
    expect(about(p, 'domLegionarii').open).toHaveLength(3)
    expect(about(plan(FIVE, { perLegionarii: { on: true } }), 'domLegionarii').open).toHaveLength(2)
    for (const { open } of plan(FIVE, {}, { me: null }).cards)
      for (const text of open.filter((x) => /rank of/.test(x))) expect(text).toMatch(/^Waiting for your Discord roles: /)
  })

  it('marks one series, and a solo run among team runs', () => {
    const { notes, split, mixed } = plan(FIVE)
    expect(notes).toEqual([
      'One accolade series: Irae Draconis, Aeternum Scutum Hominis, Punctum Aeternum. A higher one can cover the lower ones.',
    ])
    expect([split, mixed]).toEqual([false, true])
    expect(plan(['ultrix', 'irae']).notes).toEqual([expect.stringMatching(/^One accolade series: Ultrix Draconis, Irae Draconis\./)])
    expect(plan(['irae', 'recDevourer']).notes).toEqual([])
  })

  it('says when the classes rule out one run for all', () => {
    const p = plan(['irae', 'domLegionarii', 'domPrincipii'])
    expect(p.split).toBe('Tactical and Heavy require separate runs.')
    expect(p.notes).toEqual(['Different stratagem modifiers: Dominus Legionarii, Dominus Principii. Compare them on the cards.'])
    const three = plan(['domPrincipii', 'domSagittarii', 'domLegionarii', 'art3'])
    expect(three.split).toBe('Tactical, Sniper and Heavy require separate runs.')
    expect(three.notes[0]).toBe('Solo: The Spear of Vulkan. Check whether the cards with a team accept a solo run.')
    expect(plan(['iraeLegionarii', 'domLegionarii']).split).toBe(false)
    expect(about(plan(['iraeLegionarii', 'domLegionarii']), 'iraeLegionarii').facts).toMatch(/^Absolute · zero team incaps · Tactical only · /)
    expect(plan(['soloOps', 'domPrincipii'], { soloOps: { cls: 'Tactical' } }).split).toMatch(/^Tactical and Heavy/) // the class picked on the card
    expect(plan(['soloOps', 'domPrincipii']).split).toBe(false)
    // others run the build too in Peritus Comperio: its class is no class of the run
    for (const cls of ['Heavy', 'Sniper']) expect(plan(['perComperio', 'domPrincipii'], { perComperio: { cls } })).toEqual(plan(['perComperio', 'domPrincipii']))
  })

  it('knows every solo card with operations', () => {
    // Sublata Causa's boss fights are solo, its operations not: a Biologis or the Chief Apothecary joins, brothers clear the adds
    const solo = ALL.filter((a) => a.ms && a.k !== 'apoSublata' && /solo/i.test(a.s + (a.mhd || '')))
    expect(solo.map((a) => a.k).sort()).toEqual(['art3', 'soloOps', 'stormProven'])
    for (const a of solo) expect(plan(['irae', a.k]).mixed).toBe(true)
  })

  // Phase 10.5: Storm Proven's operations are true solo
  it('runs Storm Proven with another solo card, and marks it among team runs', () => {
    const solo = plan(['stormProven', 'soloOps'])
    expect([keysOf(solo), solo.op, solo.mixed]).toEqual([['stormProven', 'soloOps'], op('Inferno'), false])
    const team = plan(['stormProven', 'domLegionarii'])
    expect([keysOf(team), team.mixed]).toEqual([['stormProven', 'domLegionarii'], true])
  })

  // Phase 8.5: a card is known by its key, not by which object it is. Compared with the catalogue's own, word for word.
  describe.each([['a copy', (a) => structuredClone(a)], ['Vue’s reactive one', (a) => reactive(a)]])('%s of a card', (_, copy) => {
    const both = (keys, record = {}) => {
      const docket = docketOf(record)
      const of = (make) => {
        const p = sharedMission(keys.map((k) => ({ a: make(BY[k]), ...nextStep(make(BY[k]), docket) })), docket)
        return p && { ...p, cards: p.cards.map(({ a, ...x }) => ({ k: a.k, ...x })) }
      }
      return [of(copy), of((a) => a)]
    }

    it('says once what all of the Irae and of the Numquam series ask', () => {
      const series = BY_CLASS.filter(([a]) => a.k !== 'reliquii') // the Reliquii by class have no operations
      const keys = series.flat().map((a) => a.k)
      expect(keys).toHaveLength(16)
      const [p, own] = both(keys)
      expect([p.op, p.direct, p.cards.map((c) => c.k)]).toEqual([0, true, keys])
      for (const [main, ...classes] of series) {
        const facts = (a) => p.cards.find((c) => c.k === a.k).facts
        const count = `0 of ${MISSIONS.length} operations`
        expect(facts(main)).toBe(`${main.s} · ${count}`)
        for (const a of classes) expect(facts(a)).toBe(`${main.s} · ${a.s} · ${count}`)
      }
      expect(p).toEqual(own)
    })

    it.each([
      ['the first mission of the game (0)', ['irae', 'numquam'], {}, { op: 0, direct: true }],
      ['Reliquary, open on all three though none asks for it next', ['irae', 'domLegionarii', 'art3'],
        { irae: { m: Object.fromEntries(MISSIONS.flatMap(([n], i) => (['Decapitation', 'Reliquary'].includes(n) ? [] : [[i, true]]))) }, domLegionarii: { m: { [op('Decapitation')]: true } }, art3: { m: { [op('Inferno')]: true, [op('Decapitation')]: true } } },
        { op: op('Reliquary'), direct: false, mixed: true, split: false }],
      ['classes that need a run each', ['numquam', 'domLegionarii', 'domPrincipii'], {}, { split: 'Tactical and Heavy require separate runs.', mixed: false }],
      ['a class picked on the card, and a solo run among team runs', ['soloOps', 'domPrincipii', 'irae'], { soloOps: { cls: 'Tactical' } }, { split: 'Tactical and Heavy require separate runs.', mixed: true }],
      ['one series', ['ultrix', 'irae', 'aeternum'], {}, { notes: [expect.stringMatching(/^One accolade series: Ultrix Draconis, Irae Draconis, Aeternum/)] }],
    ])('finds the same: %s', (_, keys, record, want) => {
      const [p, own] = both(keys, record)
      expect(p).toMatchObject(want)
      expect(p).toEqual(own)
    })
  })

  // Phase 4.1: each card asks for another operation next, and one is still open on several.
  describe('when no two ask for the same next', () => {
    const done = (...names) => {
      const at = names.map(op)
      return { m: Object.fromEntries(at.map((i) => [i, true])), l: Object.fromEntries(at.map((i) => [i, L(i + 1)])) }
    }
    const allBut = (...names) => done(...MISSIONS.map((m) => m[0]).filter((n) => !names.includes(n)))
    const THREE = ['irae', 'domLegionarii', 'art3']
    const record = (more = {}) => ({
      irae: allBut('Decapitation', 'Reliquary'),
      domLegionarii: done('Decapitation'),
      art3: done('Inferno', 'Decapitation'),
      ...more,
    })
    const found = (p) => p && [MISSIONS[p.op][0], keysOf(p), p.direct]

    it('finds the one all three have open, and leaves their own next steps alone', () => {
      const rec = record()
      const before = JSON.stringify(rec)
      expect(THREE.map((k) => next(k, rec[k]).text.replace('Next operation: ', ''))).toEqual(['Decapitation', 'Inferno', 'Vox Liberatis'])
      const p = plan(THREE, rec)
      expect(found(p)).toEqual(['Reliquary', THREE, false])
      expect([p.mixed, p.split]).toEqual([true, false])
      expect(about(p, 'domLegionarii').facts).toContain('1 of 4 operations · Chaos 0 of 2')
      expect(JSON.stringify(rec)).toBe(before)
    })

    it('counts no card that has it ticked, begun, or enough of that enemy', () => {
      const irae = record().irae
      const two = ['domLegionarii', 'art3']
      expect(keysOf(plan(THREE, record({ irae: { ...irae, m: { ...irae.m, 3: true }, l: { ...irae.l, 3: L(4) } } })))).toEqual(two)
      expect(keysOf(plan(THREE, record({ irae: { ...irae, l: { ...irae.l, 3: 'pending' } } })))).toEqual(two)
      // two Chaos operations done: Reliquary is down to two cards, as is Decapitation, which irae asks for next
      const chaos = record({ domLegionarii: done('Fall of Atreus', 'Obelisk') })
      expect(found(plan(THREE, chaos))).toEqual(['Decapitation', ['irae', 'domLegionarii'], false])
      expect(plan(['irae', 'domLegionarii'], { ...chaos, irae: allBut('Reliquary') })).toBeNull()
    })

    it('comes second to a mission two ask for next', () => {
      expect(found(plan([...THREE, 'numquam'], record()))).toEqual(['Inferno', ['domLegionarii', 'numquam'], true])
    })

    it('takes, among equals, what a card asks for next, then the game’s order', () => {
      const few = { irae: allBut('Decapitation', 'Ballistic Engine'), aeternum: allBut('Exfiltration') }
      const numquam = allBut('Vox Liberatis', 'Ballistic Engine', 'Exfiltration')
      expect(found(plan(['irae', 'numquam', 'aeternum'], { ...few, numquam }))).toEqual(['Exfiltration', ['numquam', 'aeternum'], false])
      const tie = { irae: allBut('Decapitation', 'Reliquary', 'Fall of Atreus'), art3: done('Inferno', 'Decapitation') }
      expect(found(plan(['irae', 'art3'], tie))).toEqual(['Reliquary', ['irae', 'art3'], false])
    })

    it('keeps to cards with nothing else to do first', () => {
      const late = { irae: allBut('Decapitation', 'Purgation'), numquam: allBut('Reliquary', 'Purgation') }
      expect(found(plan(['irae', 'numquam'], late))).toEqual(['Purgation', ['irae', 'numquam'], false])
      expect(plan(['irae', 'numquam'], late, { drafts: [{ changes: { irae: {} } }] })).toBeNull()
      expect(plan(['irae', 'numquam'], { ...late, irae: { ...late.irae, on: true } })).toBeNull()
      expect(plan(['irae'], late)).toBeNull()
    })
  })
})

// Codex review 2026-12-25: a line of a point (the Final Vault's hosted events) is ticked by its report alone, never by its tick
it('leads a missing hosted event of the Final Vault to its report field', () => {
  const r = Object.fromEntries(BY.apoVault.req.map((_, i) => [i, true]).filter(([i]) => ![4, 5, 14].includes(i)))
  expect(next('apoVault', { r, rn: { 3: 'Brother A' } }, {}, { rkApothecary: { on: true } })).toMatchObject({ at: 'rl-4' }) // the brother helped named
})

// Codex review of 2026-12-26: Black Helm's duo, Praeceptor's team and builds (invented ids)
describe('specialist cards after the Codex review of 2026-12-26', () => {
  const ME = '<@111111111111111111>'
  const opsOf = (k) => {
    const chaos = BY[k].ms.filter((i) => FOE[MISSIONS[i][0]] === 'Chaos').slice(0, 2)
    const tyr = BY[k].ms.filter((i) => FOE[MISSIONS[i][0]] === 'Tyranid').slice(0, 1)
    const list = [...chaos, ...tyr]
    return { m: Object.fromEntries(list.map((i) => [i, true])), l: Object.fromEntries(list.map((i) => [i, L(i + 1)])) }
  }
  it('never takes yourself as Black Helm’s duo partner, and leads to the team field', () => {
    const me = { _me: { applicant: ME } }
    expect(next('blackHelm', { ...opsOf('blackHelm'), team: ME }, {}, me)).toMatchObject({ text: 'Add your duo partner (Judiciar or higher)', at: 'team' })
    expect(next('blackHelm', { ...opsOf('blackHelm'), team: '<@!111111111111111111>' }, {}, me).at).toBe('team')
    expect(next('blackHelm', { ...opsOf('blackHelm'), team: '<@222222222222222222>' }, {}, me).at).toBe('write')
  })
  it('asks two team mates of Mechadendrite Praeceptor, never yourself, each once', () => {
    const me = { _me: { applicant: ME } }
    const team = (t) => docketOf({ ...me, armPraeceptor: { team: t } })
    const n = (t) => next('armPraeceptor', { team: t }, {}, me)
    expect(team('x').rules).toBeTruthy()
    for (const t of ['<@222222222222222222>', `<@222222222222222222>, ${ME}`, '<@222222222222222222>, <@222222222222222222>']) expect(n(t).at).not.toBe('write')
  })
  it('meets Praeceptor’s build row by its three whole links alone', () => {
    const i = BY.armPraeceptor.req.findIndex((x) => x.armoury)
    const on = (s) => createRules({ armPraeceptor: s }).rOn(BY.armPraeceptor, i)
    expect(on({ ll: { [i]: links(3) } })).toBe(true) // no tick needed
    expect(on({ ll: { [i]: [...links(2), 'pending'] }, r: { [i]: true } })).toBe(false) // a tick never stands for a pending link
  })
})

// Codex, second round (2026-12-26): your own server name, typed before the member list came, is never your partner once it has
describe('Black Helm with your own server name in the team', () => {
  const ME = '<@111111111111111111>'
  const find = (t) => (t.trim() === 'Brother Me' ? { id: '111111111111111111', name: 'Brother Me', company: null } : undefined)
  const record = { _me: { applicant: ME }, blackHelm: { team: 'Brother Me' } }
  const duo = BY.blackHelm.req.findIndex((x) => x.duo)
  it('meets no rank row, counts no progress there and lists no team mate once the list has come', () => {
    expect(createRules(record).autoOn(BY.blackHelm, duo)).toBe(true) // without the list: the known limit
    const rules = createRules(record, { find })
    expect(rules.autoOn(BY.blackHelm, duo)).toBe(false)
    expect(rules.rOn(BY.blackHelm, duo)).toBe(false)
    expect(createEngine({ record: structuredClone(record), find }).app(BY.blackHelm, find)).not.toMatch(/Team Member/)
  })
})

// Codex, third round (2026-12-26): three different build posts, until command allows one for several builds
describe('Mechadendrite Praeceptor’s build posts', () => {
  const i = BY.armPraeceptor.req.findIndex((x) => x.armoury)
  const P = 'https://discord.com/channels/111111111111111111/222222222222222222/'
  const same = [P + '333333333333333333', `https://ptb.discord.com/channels/111111111111111111/222222222222222222/333333333333333333/`, P + '444444444444444444']
  it('count a post once, however its link is written, and lead to the second', () => {
    expect(createRules({ armPraeceptor: { ll: { [i]: same } } }).rOn(BY.armPraeceptor, i)).toBe(false)
    expect(createRules({ armPraeceptor: { ll: { [i]: [...same, P + '555555555555555555'] } } }).rOn(BY.armPraeceptor, i)).toBe(true)
    expect(next('armPraeceptor', { ll: { [i]: same } })).toMatchObject({ at: `ll-${i}-1` })
    expect(next('armPraeceptor', { ll: { [i]: same } }).text).toMatch(/^Add a different build post · Build 2/)
    const post = createEngine({ record: { armPraeceptor: { ll: { [i]: same } } } }).app(BY.armPraeceptor)
    expect(post).not.toMatch(/ptb\.discord/)
  })
  // Codex, round 4 (2026-12-27): case and the default port make no other post; a spare twin past three posts is no step
  it.each([['Discord.com'], ['discord.com:443'], ['DISCORD.COM']])('count %s as the same post', (host) => {
    const list = [P + '333333333333333333', `https://${host}/channels/111111111111111111/222222222222222222/333333333333333333`, P + '444444444444444444']
    expect(createRules({ armPraeceptor: { ll: { [i]: list } } }).rOn(BY.armPraeceptor, i)).toBe(false)
    expect(next('armPraeceptor', { ll: { [i]: list } })).toMatchObject({ at: `ll-${i}-1` })
  })
  it('leave a twin past three different posts as it is', () => {
    const list = [P + '333333333333333333', P + '444444444444444444', P + '555555555555555555', P + '333333333333333333']
    expect(createRules({ armPraeceptor: { ll: { [i]: list } } }).rOn(BY.armPraeceptor, i)).toBe(true)
    expect(next('armPraeceptor', { ll: { [i]: list } }).text).not.toMatch(/different build post/)
    expect(createEngine({ record: { armPraeceptor: { ll: { [i]: list } } } }).app(BY.armPraeceptor)).toMatch(/Builds: \[1\]\([^)]+\) · \[2\]\([^)]+\) · \[3\]\([^)]+\)$/m)
  })
  // a message path is that message, whatever port or user name stands before it: no other build post (Codex 14, 2026-12-28)
  it('take a message path with a port or a user name for the same post', () => {
    const path = '/channels/111111111111111111/222222222222222222/333333333333333333'
    expect(twinsOf([P + '333333333333333333', 'https://discord.com:8443' + path])).toEqual([1])
    expect(twinsOf([P + '333333333333333333', 'https://invented@discord.com' + path])).toEqual([1])
  })
})

// Codex review of b7fdb45 (2026-12-28), findings 13-17, 19 and 21; all records invented
describe('the Codex review of b7fdb45', () => {
  const OPS = 'https://discord.com/channels/1322056087792521269/1322056090468356099/'
  const post = (n) => OPS + (1450000000000000000n + BigInt(n)).toString()
  const lex = BY.rkLexicanium.req.find((x) => x.opsBy)

  it('reads an operation by its place written one way only, and never throws on another (16)', () => {
    // Irae's operation 3 is one the Lexicanium's count takes (Chaos, Ruthless or higher)
    const odd = { irae: { pin: true, l: { '03': post(1), '3.0': post(2), '+3': post(3) } }, rkLexicanium: { pin: true } }
    expect(() => stepsOf(docketOf(odd))).not.toThrow()
    expect(createRules(odd).opsCount(lex).n).toBe(0)
    expect(createRules({ irae: { l: { 3: post(1) } } }).opsCount(lex).n).toBe(1)
  })

  it('counts a report with one slash after https: as none (13)', () => {
    expect(createRules({ irae: { l: { 3: post(1).replace('https://', 'https:/') } } }).opsCount(lex).n).toBe(0)
  })

  for (const [k, n] of [['rkCompanyChampion', 50], ['rkCompanyAncient', 30]]) {
    const a = BY[k]
    const i = a.req.findIndex((x) => x.only === 5 && x.links === n)
    const me = { _me: { co: 'co5' } }

    it(`counts one post of ${k} once, however often it stands in its row (17)`, () => {
      const docket = docketOf({ ...me, [k]: { r: { [i]: true }, ll: { [i]: Array(n).fill(post(1)) } } })
      expect(missingLinks(a, docket, true).map((x) => x.at)).toEqual(expect.arrayContaining([`ll-${i}-1`, `ll-${i}-${n - 1}`]))
      expect(docket.engine.app(a).split(post(1)).length - 1).toBe(1)
    })

    it(`asks nothing of an unfinished place past the ${n} posts of ${k} (19)`, () => {
      const docket = docketOf({ ...me, [k]: { r: { [i]: true }, ll: { [i]: [...Array.from({ length: n }, (_, j) => post(j)), 'pending'] } } })
      expect(missingLinks(a, docket, true).filter((x) => x.at.startsWith(`ll-${i}-`))).toEqual([])
      expect(stepsOf(docket).find((x) => x.a.k === k)?.step?.at ?? nextStep(a, docket).at).not.toBe(`ll-${i}-${n}`)
    })
  }

  it('asks nothing of a fourth unfinished build once three different posts are in (15)', () => {
    const a = BY.armPraeceptor
    const i = a.req.findIndex((x) => x.armoury && x.links)
    const docket = docketOf({ armPraeceptor: { ll: { [i]: [post(1), post(2), post(3), 'pending'] } } })
    expect(docket.rules.rOn(a, i)).toBe(true)
    expect(nextStep(a, docket).at).not.toBe(`ll-${i}-3`)
  })

  // second look (2026-12-28): one rule for the places that count (countedAt), in every row of several reports
  it('fills a group of Master of Arms only from its own places, each post once (24)', () => {
    const a = BY.masterArms
    const list = [...Array.from({ length: 12 }, (_, j) => post(j)), post(12)]
    list[4] = list[3] // a twin in the second group; a thirteenth post past the twelve places
    const docket = docketOf({ masterArms: { r: { 2: true }, ll: { 2: list } } })
    expect(docket.rules.rOn(a, 2)).toBe(true) // ticked by hand, as before
    expect(nextStep(a, docket).at).not.toBe('write')
    expect(missingLinks(a, docket, true).map((x) => x.at)).toContain('ll-2-4')
    const app = docket.engine.app(a)
    expect([app.split(post(3)).length - 1, app.includes(post(12))]).toEqual([1, false])
  })

  it('names no post twice in any post, whatever row of several reports holds it (25)', () => {
    const wrong = []
    for (const a of ALL)
      (a.req || []).forEach((raw, i) => {
        const x = typeof raw === 'string' ? {} : raw
        if (!(x.links > 1) || x.opsWith) return
        const list = Array.from({ length: x.links }, (_, j) => post(1000 + j))
        list[1] = list[0]
        const record = { [a.k]: { on: true, r: { [i]: true }, ll: { [i]: list } }, ...(x.only && { _me: { co: 'co' + x.only } }) }
        const app = docketOf(record).engine.app(a)
        if (app.split(list[0]).length - 1 > 1) wrong.push(a.k + ' ' + i)
      })
    expect(wrong).toEqual([])
  })

  it('leads a tracker inside its card to its twin, a field that stands (26)', () => {
    const list = Array.from({ length: 10 }, (_, j) => post(j))
    list[6] = list[2]
    const r = Object.fromEntries(BY.apoMedica.req.map((_, i) => [i, true])) // the rest of the card met, as far as ticks go
    const steps = []
    const record = { apoMedica: { r }, medicaTrials: { ll: { 0: list } } }
    for (let n = 0; n < 12; n++) {
      const { at } = nextStep(BY.apoMedica, docketOf(record))
      steps.push(at)
      if (!at || at.startsWith('in:') || at === 'write') break
      ;(record.apoMedica[at.split('-')[0]] ||= {})[at.split('-')[1]] = at.startsWith('rl') || at.startsWith('l') ? post(500 + n) : true
    }
    expect(steps.at(-1)).toBe('in:medicaTrials:ll-0-6')
  })

  it("lets a kill's report stand twice on Warp Harvester, also among the missing links (27)", () => {
    const docket = docketOf({ apoWarp: { r: { 3: true }, ll: { 3: [post(1), post(1)] } } })
    expect(missingLinks(BY.apoWarp, docket, true).map((x) => x.at)).not.toContain('ll-3-1')
  })

  it('reads a report the card counts as none (HTTPS://) as none in a count too (28)', () => {
    expect(createRules({ irae: { l: { 3: post(1).replace('https://', 'HTTPS://') } } }).opsCount(lex).n).toBe(0)
  })

  it('asks only for the places a grouped row shows, whatever an import put past them (30)', () => {
    const a = BY.masterArms
    for (const extra of ['pending', post(3)]) {
      const list = [...Array.from({ length: 11 }, (_, j) => post(j)), '', extra] // the twelfth empty, a thirteenth unfinished or a twin
      const docket = docketOf({ masterArms: { r: { 2: true }, ll: { 2: list } } })
      expect(nextStep(a, docket), extra).toEqual(nextStep(a, docketOf({ masterArms: { r: { 2: true }, ll: { 2: list.slice(0, 11) } } }))) // as without the import
      expect(missingLinks(a, docket, true).map((x) => x.at), extra).toEqual(['ll-2-11'])
      expect(docket.engine.rowLinks('masterArms', 2)).toHaveLength(13) // kept
      list[11] = post(11)
      expect(nextStep(a, docketOf({ masterArms: { r: { 2: true }, ll: { 2: list } } })).at, extra).not.toMatch(/^ll-2-/)
    }
  })

  it("begins nothing by a tick on another company's own row (21)", () => {
    const a = BY.rkCompanyChampion
    const first = a.req.findIndex((x) => x.only === 1)
    const fifth = a.req.findIndex((x) => x.only === 5)
    expect(createRules({ _me: { co: 'co5' }, [a.k]: { r: { [first]: true } } }).status(a)).toBe('open')
    expect(createRules({ _me: { co: 'co5' }, [a.k]: { r: { [fifth]: true } } }).status(a)).toBe('prog')
  })
})
