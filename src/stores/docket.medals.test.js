import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fc from 'fast-check'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('../lib/buildsApi', () => ({
  getDocketEarned: vi.fn(),
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(async () => ({})),
  putDocketRecord: vi.fn(),
}))
vi.mock('./auth', () => ({ useAuth: () => ({ token: 'invented-token', member: { id: '111111111111111111' } }) }))
import { getDocketRecord, putDocketRecord } from '../lib/buildsApi'
import { createEngine } from '../lib/docket/engine'
import { bindMedals, hasMedal, medalCounts } from '../lib/docket/rules'
import { placeOf } from '../lib/docket/backup'
import { placesOf } from '../lib/docket/draft'
import { useDocket } from './docket'

// The medal cards count the medal history (bindMedals): whatever two devices do to it, and in whatever order the drafts go back, no medal
// is left without its month, nor a month without its medal (Codex 8, 2026-12-30). Invented data only.
const copy = (v) => JSON.parse(JSON.stringify(v))
const refusal = (status, body = null) => Object.assign(new Error('no'), { status, body })
const row = (mo, p) => ({ y: '2026', mo, p, u: 'https://discord.com/channels/1/2/' + mo.length, x: '' })
const PROOF = 'https://discord.com/channels/1/3/7' // a post entered on the card by hand
const synced = (h) => ({ _dm: { h }, ...medalCounts(h) })
const medals = (r) => Object.fromEntries(Object.keys(medalCounts([])).map((k) => [k, [r[k]?.n || 0, r[k]?.cl_n ?? {}]]))
const points = (r) => Object.fromEntries((r._dm?.h ?? []).map((x) => [x.mo, x.p]))

let stored, lose, named
// named: what the page said was changed in both, on the medal cards their count (n), in the history a month
const restore = (d) => {
  for (const [k, f, at] of d.clashes) if (k in medals({}) || f === 'h') named.add(f === 'h' ? at.slice(1).split(' ')[0] : f)
  d.restoreDraft()
}
beforeEach(() => {
  vi.useFakeTimers()
  setActivePinia(createPinia())
  lose = false
  named = new Set()
  getDocketRecord.mockImplementation(async () => copy({ ...stored, held: [], tracked: [], me: { name: 'Test Brother' } }))
  putDocketRecord.mockImplementation(async (_t, record, version) => {
    if (version !== stored.version) throw refusal(409, copy(stored))
    stored = { record: copy(record), version: version + 1 }
    if (lose) throw refusal(503) // it arrived, its answer did not
    return { version: stored.version }
  })
})
afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals(), vi.clearAllMocks()))

// one month set, or taken out (p null), as the page's history does it
const put = (h, mo, p) => {
  const i = h.findIndex((x) => x.mo === mo)
  if (p === null) return i < 0 ? h : h.filter((_, j) => j !== i)
  return i < 0 ? [...h, row(mo, p)] : h.map((x, j) => (j === i ? { ...x, p } : x))
}
const here = (d, mo, p) =>
  d.mutate((en) => {
    const x = en.DM()
    x.h = put(x.h ?? [], mo, p)
  })
// as the other device's page saves it
const there = (mo, p) => {
  const h = stored.record._dm?.h ?? []
  const record = { ...stored.record, _dm: { ...stored.record._dm, h: put(h, mo, p) } }
  bindMedals(record, h)
  stored = { record, version: stored.version + 1 }
}
// the other device's page itself, on what the server has
const elsewhere = (fn) => {
  const record = copy(stored.record)
  const before = copy(record._dm?.h ?? [])
  fn(createEngine({ record, emoji: {}, links: {}, roles: {} }).DM().h)
  bindMedals(record, before)
  stored = { record, version: stored.version + 1 }
}
const opened = async (h) => {
  stored = { record: synced(h), version: 2 }
  const d = useDocket()
  await d.load()
  return d
}
const settled = async (d) => {
  lose = false
  for (let n = 0; n < 20; n++) {
    await d.flush()
    await vi.advanceTimersByTimeAsync(2000)
    if (!d.draft && d.save === 'saved') return
    restore(d)
    if (d.save === 'error') d.touched()
  }
  throw Error('never settles')
}

describe('the medal cards after conflicts', () => {
  it('follow the history when a month is added by hand after a draft was put back, and that save meets another conflict', async () => {
    const d = await opened([row('January', '100')])
    there('January', '60')
    here(d, 'January', '80')
    await d.flush()
    d.restoreDraft()
    expect([points(d.record), medals(d.record)]).toEqual([{ January: '80' }, medals(synced([row('January', '80')]))])
    here(d, 'February', '25')
    there('April', '30')
    await settled(d)
    expect(points(stored.record)).toEqual({ January: '80', April: '30', February: '25' })
    expect(medals(stored.record)).toEqual(medals(synced(stored.record._dm.h)))
  })

  // Codex 9, 2026-12-30: the page turns the number into text with the first change of the report, whatever that was
  it('leave a month another device corrected, imported here as a number, where only a counter was changed here', async () => {
    const d = await opened([])
    expect(d.replace({ _dm: { h: [{ ...row('January', 100), y: 2026 }] }, dmInfinitus: { n: 1, cl_n: {} } })).toBe(true)
    await d.flush()
    there('January', '60')
    const wn = () => d.mutate((en) => (en.DM().c.wn += 1))
    wn()
    await settled(d)
    expect([points(stored.record), stored.record._dm.c.wn, d.record._dm.c.wn]).toEqual([{ January: '60' }, 1, 1])
    expect(medals(stored.record)).toEqual(medals(synced([{ ...row('January', '60') }])))
  })

  // Codex 11, 2026-12-30: a Cuprum counted by hand here stood beside the Aureum of the other device's January, or not, by who saved first
  it.each(['here first', 'there first'])('follow the history over a medal counted by hand on the other device: %s', async (first) => {
    const d = await opened([])
    d.edit('dmCuprum', (x) => (x.n = 1))
    if (first === 'here first') {
      await d.flush()
      there('January', '80') // that device had read the record before
    } else there('January', '80')
    await settled(d)
    expect(medals(stored.record)).toEqual(medals(synced([row('January', '80')])))
  })

  // Codex 12, 2026-12-30: the counters of before become waves with the first change of the report, whatever that was
  it('leave the wave another device added, where an older backup was imported and only a counter changed here', async () => {
    const d = await opened([])
    d.replace({ _dm: { c: { s25: 1 } } })
    await d.flush()
    const other = copy(stored.record)
    other._dm = { ...other._dm, c: { wn: 0 }, w: [25, 32], t: [1, 1, 1] } // as that device's page files them
    stored = { record: other, version: stored.version + 1 }
    d.mutate((en) => (en.DM().c.wn += 1))
    await d.flush()
    expect(d.clashes).toEqual([]) // nor is the wording it rolled for a report without one a change
    await settled(d)
    const { w, c } = stored.record._dm
    expect([w, c.wn, 's25' in c, d.engine.dmCalc(d.engine.DM()).total]).toEqual([[25, 32], 1, false, 11 + d.engine.DSTATS.find(([k]) => k === 'wn')[2]])
  })

  it('are counted with an import whose history they do not follow, as the card offers no count by hand then', async () => {
    const d = await opened([])
    d.replace({ _dm: { h: [row('January', '80')] }, dmCuprum: { n: 2 } })
    expect(medals(d.record)).toEqual(medals(synced([row('January', '80')])))
    d.replace({ dmCuprum: { n: 2 } })
    expect(d.record).toMatchObject({ dmCuprum: { n: 2 } }) // no history: counted by hand
  })

  // Codex 13, 2026-12-30: two medals counted by hand and their post were gone with a note at a month without points
  it('stay as counted by hand, their posts too, while months without a medal are added, noted and taken out', async () => {
    const d = await opened([])
    d.edit('dmCuprum', (x) => Object.assign(x, { n: 2, cl_n: { 0: PROOF } }))
    const by = medals(d.record)
    const h = (fn) => d.mutate((en) => fn((en.DM().h ||= [])))
    for (const fn of [(x) => x.push(row('January', '')), (x) => (x[0].x = 'a note'), (x) => (x[0].p = '15'), (x) => x.pop()]) {
      h(fn)
      expect(medals(d.record)).toEqual(by)
    }
    await d.flush()
    expect(medals(stored.record)).toEqual(by)
  })

  it('take back a count by hand undone since a save whose answer was lost, beside a month without a medal', async () => {
    const d = await opened([])
    d.edit('dmCuprum', (x) => Object.assign(x, { n: 1, cl_n: { 0: PROOF } }))
    d.mutate((en) => (en.DM().h ||= []).push(row('January', '')))
    lose = true
    await d.flush() // it arrived
    d.undoLast()
    d.undoLast()
    stored = { record: { ...stored.record, irae: { on: true } }, version: stored.version + 1 }
    await settled(d)
    expect([medals(stored.record), points(stored.record), stored.record.irae]).toEqual([medals({}), {}, { on: true }])
  })

  it('count the history from its first medal to its last, and keep a post entered by hand that no month has', async () => {
    const d = await opened([])
    d.edit('dmCuprum', (x) => Object.assign(x, { n: 2, cl_n: { 0: PROOF } }))
    here(d, 'January', '80')
    expect([medals(d.record).dmCuprum, medals(d.record).dmAureum]).toEqual([[0, { 0: PROOF }], [1, { 0: row('January').u }]])
    here(d, 'February', '25') // the month's own post first, the one by hand after it
    expect(medals(d.record).dmCuprum).toEqual([1, { 0: row('February').u, 1: PROOF }])
    d.mutate((en) => (en.DM().h[1].u = PROOF)) // entered at its month: the card has it from there, once
    expect(medals(d.record).dmCuprum).toEqual([1, { 0: PROOF }])
    here(d, 'January', null)
    here(d, 'February', null) // the last medal
    expect(medals(d.record)).toEqual(medals({}))
  })

  // Codex 14, 2026-12-30: a record saved with counts its history does not give kept them, in the honours list and the next save too
  it('count the history of a record as the server has it: loaded, after a conflict without the roles, and after Undo', async () => {
    const old = { _dm: { h: [{ ...row('January', '80'), u: '' }] }, dmCuprum: { n: 2, cl_n: { 0: PROOF } }, dmAureum: { n: 0, cl_n: { 0: PROOF + '1' } } }
    const right = { ...medals({}), dmCuprum: [0, { 0: PROOF }], dmAureum: [1, { 0: PROOF + '1' }] } // the posts by hand stay
    stored = { record: copy(old), version: 2 }
    const d = useDocket()
    await d.load()
    expect(medals(d.record)).toEqual(right)
    expect([d.unsaved, d.undo]).toEqual([null, []]) // no change of the member's, nothing to undo
    expect(d.engine.honours()).toContain('Aureum')
    expect(d.engine.honours()).not.toContain('Cuprum')
    stored = { record: { ...copy(old), irae: { on: true } }, version: 9 }
    getDocketRecord.mockRejectedValue(refusal(503)) // the roles stay unread
    d.edit('mors', (x) => (x.pin = true))
    await d.flush()
    expect([d.stale, d.record.irae, medals(d.record)]).toEqual([true, { on: true }, right])
    d.edit('numquam', (x) => (x.pin = true))
    d.undoLast()
    expect(medals(d.record)).toEqual(right)
    await settled(d)
    expect(medals(stored.record)).toEqual(right)
  })

  // Codex 15, 2026-12-30: null is no value but a field left out (an import may bring it), for the waves as for any card's
  it.each(['imported', 'stored'])('leave what another device added where a field was null: %s', async (how) => {
    const old = { _dm: { c: { s25: 1, wn: null }, w: null, h: null }, irae: { m: null }, mors: null }
    const d = await opened([])
    if (how === 'imported') d.replace(copy(old))
    else {
      stored = { record: { ...copy(old) }, version: 5 }
      await d.load()
      d.edit('numquam', (x) => (x.pin = true))
    }
    await d.flush()
    const [w, link] = [[25, 32], 'https://discord.com/channels/1/2/9']
    stored = { record: { ...stored.record, _dm: { c: { wn: 3 }, w, h: [row('March', '25')] }, irae: { m: { 1: true } }, mors: { note: 'theirs' } }, version: stored.version + 1 }
    d.mutate((en) => (en.DM().c.ops += 1))
    d.edit('irae', (x) => ((x.m ||= {})[0] = true))
    d.edit('mors', (x) => (x.u = link))
    await d.flush()
    expect(d.clashes).toEqual([])
    await settled(d)
    const { _dm, irae, mors } = stored.record
    expect([_dm.w, _dm.c.wn, _dm.h.length, irae.m, mors]).toEqual([w, 3, 1, { 0: true, 1: true }, { note: 'theirs', u: link }])
  })

  // Codex 16, 2026-12-30: counted by hand once the history held no medal any more, and gone after a conflict without a word
  it.each(['changed', 'imported', 'undone', 'undone after a lost answer'])('keep a count by hand made after the last medal went: %s', async (how) => {
    const d = await opened([row('January', '80')])
    const two = { n: 2, cl_n: { 0: PROOF } }
    const star = () => (stored = { record: { ...stored.record, irae: { pin: true } }, version: stored.version + 1 })
    if (how === 'imported') d.replace({ dmCuprum: copy(two) })
    else {
      here(d, 'January', '15')
      d.edit('dmCuprum', (x) => Object.assign(x, copy(two)))
    }
    if (how.startsWith('undone')) {
      await d.flush()
      here(d, 'January', '60') // the history counts again, and that is taken back
      lose = how !== 'undone'
      if (lose) await d.flush()
      d.undoLast()
    }
    star()
    await settled(d)
    expect([medals(stored.record).dmCuprum, medals(stored.record).dmAureum, medals(stored.record).dmArgentum]).toEqual([[2, { 0: PROOF }], [0, {}], [0, {}]])
    expect([stored.record.irae, named.size]).toEqual([{ pin: true }, 0])
  })

  // Codex 17, 2026-12-30: a post taken out or corrected here came back with the other device's month, which had moved it to another place
  it.each([
    ['taken out', 'here first', undefined],
    ['taken out', 'there first', undefined],
    ['corrected', 'here first', PROOF + '9'],
    ['corrected', 'there first', PROOF + '9'],
  ])('let no post entered by hand come back: %s, %s', async (_, first, to) => {
    const start = { ...synced([row('January', '80')]), dmCuprum: { n: 0, cl_n: { 0: PROOF } } }
    stored = { record: copy(start), version: 2 }
    const d = useDocket()
    await d.load()
    const february = (r) => {
      const h = r._dm.h
      r._dm = { ...r._dm, h: put(h, 'February', '25') }
      bindMedals(r, h)
      return r
    }
    const mend = (x) => (to ? (x.cl_n[0] = to) : delete x.cl_n[0])
    if (first === 'there first') {
      stored = { record: february(copy(stored.record)), version: 3 }
      d.edit('dmCuprum', mend)
    } else {
      const record = copy(stored.record)
      mend(record.dmCuprum)
      stored = { record, version: 3 }
      here(d, 'February', '25')
    }
    await settled(d)
    expect(medals(stored.record).dmCuprum).toEqual([1, { 0: row('February').u, ...(to && { 1: to }) }])
  })

  it('keep both posts where each device counted one by hand, and name the count, which may be short', async () => {
    const d = await opened([])
    stored = { record: { dmCuprum: { n: 1, cl_n: { 0: PROOF + '2' } } }, version: 3 }
    d.edit('dmCuprum', (x) => Object.assign(x, { n: 1, cl_n: { 0: PROOF + '1' } }))
    await d.flush()
    expect(d.clashes).toEqual([['dmCuprum', 'n']])
    expect(placesOf(d.draft.changes).map((x) => placeOf(...x).join(': '))).toEqual(['Cuprum Draconis: count', 'Cuprum Draconis: granted posts'])
    d.restoreDraft()
    expect(medals(d.record).dmCuprum).toEqual([1, { 0: PROOF + '2', 1: PROOF + '1' }])
  })

  // Codex 19, 2026-12-31: the count is named by what both did to it, not by how many posts there are in the end
  const [L, A, B] = ['7', '8', '9'].map((x) => PROOF + x)
  it.each([
    ['one more on each, the old post taken out on one', [1, [L]], [2, [A]], [2, [L, B]], true],
    ['one more on each, only one with its post', [1, [L]], [2, [L, A]], [2, [L]], true],
    ['one less on each, another one', [2, [A, B]], [1, [B]], [1, [A]], true],
    ['only a missing post on each', [2, []], [2, [A]], [2, [B]], false],
    ['one more on one, a missing post on the other', [1, []], [2, [A]], [1, [B]], false],
    ['the very same on both', [1, [L]], [2, [L, A]], [2, [L, A]], false],
  ])('name a count both devices changed, and no other: %s', async (_, start, one, other, asks) => {
    const card = ([n, posts]) => ({ n, cl_n: { ...posts } })
    for (const [mine, theirs] of [[one, other], [other, one]]) {
      setActivePinia(createPinia())
      stored = { record: { dmCuprum: card(start) }, version: 2 }
      const d = useDocket()
      await d.load()
      stored = { record: { dmCuprum: card(theirs), irae: { pin: true } }, version: 3 }
      d.edit('dmCuprum', (x) => Object.assign(x, card(mine)))
      await d.flush()
      expect(d.clashes).toEqual(asks ? [['dmCuprum', 'n']] : [])
      d.reset()
    }
  })

  // Codex 21, 2026-12-31: a month corrected on both devices went as one taken out and two entered: two medals and the proof twice, unsaid
  it.each([
    ['February', 'March'],
    ['March', 'February'],
  ])('count a medal once whose month both devices corrected: here %s, there %s', async (mine, theirs) => {
    const d = await opened([row('January', '80')])
    elsewhere((h) => (h[0].mo = theirs))
    d.mutate((en) => (en.DM().h[0].mo = mine))
    await d.flush()
    expect(d.clashes.map((x) => placeOf(...x).join(': '))).toEqual(['Draconis Medals: history'])
    await settled(d)
    expect([points(stored.record), stored.record._dm.h.length]).toEqual([{ [mine]: '80' }, 1])
    expect(medals(stored.record)).toEqual({ ...medals({}), dmAureum: [1, { 0: row('January').u }] })
  })

  // Codex 22, 2026-12-31: of two entries of one month the first was taken out there, and its proof entered here went to the other's medal
  it.each(['here', 'there'])('keep a proof at its own medal, or lose it with that, and say so: entered %s', async (where) => {
    const d = await opened([{ ...row('January', '25'), u: '' }, { ...row('January', '80'), u: '' }])
    const [prove, take] = [(h) => (h[0].u = PROOF), (h) => h.splice(0, 1)]
    elsewhere(where === 'here' ? take : prove)
    d.mutate((en) => (where === 'here' ? prove : take)(en.DM().h))
    await d.flush()
    expect(d.clashes.map((x) => placeOf(...x).join(': '))).toEqual(['Draconis Medals: history'])
    await settled(d)
    const { dmCuprum, dmAureum } = medals(stored.record)
    expect([dmCuprum, dmAureum]).toEqual([where === 'here' ? [1, { 0: PROOF }] : [0, {}], [1, {}]])
  })

  it('stay as counted by hand where no history holds a medal', async () => {
    const d = await opened([])
    d.edit('dmCuprum', (x) => (x.n = 3))
    d.mutate((en) => (en.DM().h ||= []).push(row('January', ''))) // a month added, its points still to come
    stored = { record: { ...stored.record, irae: { on: true } }, version: 3 }
    await settled(d)
    expect([stored.record.dmCuprum.n, stored.record.irae.on, points(stored.record)]).toEqual([3, true, { January: '' }])
  })

  // Codex 24, 2026-12-31: a month entered on both devices went back under the id it has there, but its draft kept its own: when the save's
  // answer was lost and the other device corrected the month, the next conflict made two medals of it, with no word
  it.each(['stays open', 'is read again', 'takes it back first'])('keep one medal of a month put back whose save lost its answer, where the page %s', async (then) => {
    const tab = new Map() // no browser here: the tab's storage
    vi.stubGlobal('sessionStorage', { getItem: (k) => tab.get(k) ?? null, setItem: (k, v) => tab.set(k, v), removeItem: (k) => tab.delete(k) })
    const jan = (p) => ({ ...row('January', p), id: 'x' + p })
    let d = await opened([])
    d.mutate((en) => (en.DM().h = [jan('80')]))
    stored = { record: synced([jan('25')]), version: 3 } // the other device entered it too, with the same proof
    await d.flush()
    expect(d.clashes).toContainEqual(['_dm', 'h', '#x25'])
    d.restoreDraft()
    lose = true
    await d.flush() // it arrives, its answer does not
    lose = false
    expect(points(stored.record)).toEqual({ January: '80' })
    elsewhere((h) => (h[0].mo = 'February'))
    if (then === 'takes it back first') d.undoLast()
    if (then === 'is read again') {
      setActivePinia(createPinia())
      d = useDocket()
      await d.load()
    } else {
      d.touched()
      await d.flush()
    }
    expect(points(d.record)).toEqual({ February: '80' })
    expect(d.clashes).toContainEqual(['_dm', 'h', '#x25']) // said again, before anything goes over the correction
    while (d.draft) d.restoreDraft()
    await settled(d)
    expect(stored.record._dm.h.map((x) => [x.id, x.mo])).toEqual([['x25', 'January']])
    expect(Object.values(medals(stored.record)).reduce((n, [x]) => n + x, 0)).toBe(1)
  })

  // Codex 26, 2026-12-31: the same post written another way was another proof, and the same unfinished text one proof
  const POST = 'https://discord.com/channels/111111111111111111/222222222222222222/333333333333333333'
  it.each([
    ['the same proof', POST, true],
    ['the same proof with a slash after it', POST + '/', true],
    ['the same proof on Discord.com', POST.replace('discord', 'Discord'), true],
    ['the same proof with an anchor', POST + '#note', true],
    ['another proof', POST.replace(/3$/, '4'), false],
    ['an unfinished proof', 'pending', false, 'pending'],
    ['no proof', '', false, ''],
  ])('know a month waiting in a draft, with %s, once the other device corrects it', async (_, theirs, one, mine = POST) => {
    const jan = (p, u) => ({ ...row('January', p), id: 'x' + p, u })
    const d = await opened([])
    d.mutate((en) => (en.DM().h = [jan('80', mine)]))
    stored = { record: synced([jan('25', theirs)]), version: 3 }
    await d.flush() // the draft waits
    elsewhere((h) => (h[0].mo = 'February'))
    d.edit('mors', (x) => (x.pin = true))
    await d.flush()
    expect(d.clashes.some(([, f]) => f === 'h')).toBe(one)
    while (d.draft) d.restoreDraft()
    await settled(d)
    expect(points(stored.record)).toEqual(one ? { January: '80' } : { January: '80', February: '25' }) // two proofs: two medals
  })

  // the rule said once more, plainly: month by month, post by post and for the count by hand, what was changed here goes over the other
  // device's; what was only taken back here since a save without an answer goes where that device left it (Codex 16 and 17, 2026-12-30)
  it('hold after a conflict what both devices entered, took out and corrected by hand', async () => {
    const pick = (start, sent, here, there) => (here !== start || there === sent ? here : there)
    const says = (r) => {
      const [h, { n = 0, cl_n = {} } = {}] = [r._dm?.h ?? [], r.dmCuprum]
      const own = Object.values(cl_n).filter((u) => u.startsWith(PROOF))
      return { ...Object.fromEntries(h.map((x) => [x.mo, x.p])), n: hasMedal(h) ? 0 : n, ...Object.fromEntries(own.map((u) => [u, true])) }
    }
    const mo = fc.constantFrom('January', 'February')
    const act = fc.oneof(
      { weight: 3, arbitrary: fc.tuple(fc.constant('month'), mo, fc.constantFrom(null, '15', '25', '80')) },
      { weight: 2, arbitrary: fc.tuple(fc.constant('count'), fc.nat(4)) },
      { weight: 4, arbitrary: fc.tuple(fc.constantFrom('add', 'take out', 'correct'), fc.nat(3), fc.nat(3)) },
    )
    // as the page does it, on any record: a month in the history, the count and a new post only while the card is counted by hand
    const doing = (r, [what, a, b]) => {
      const h = r._dm?.h ?? []
      if (what === 'month') {
        r._dm = { ...r._dm, h: put(h, a, b) }
        return bindMedals(r, h)
      }
      const x = (r.dmCuprum ||= {})
      const links = (x.cl_n ||= {})
      const at = Object.keys(links).filter((i) => links[i].startsWith(PROOF))
      if (what === 'count') hasMedal(h) || (x.n = a)
      else if (what === 'add') hasMedal(h) || Object.values(links).includes(PROOF + a) || (links[Object.keys(links).length + b] = PROOF + a)
      else if (at.length && what === 'take out') delete links[at[a % at.length]]
      else if (at.length && !Object.values(links).includes(PROOF + b)) links[at[a % at.length]] = PROOF + b
      bindMedals(r)
    }
    const acts = fc.array(act, { maxLength: 4 })
    await fc.assert(
      fc.asyncProperty(acts, acts, fc.option(acts), fc.nat(2), acts, async (before, first, more, undone, theirs) => {
        setActivePinia(createPinia())
        lose = false
        named = new Set()
        stored = { record: {}, version: 2 }
        before.forEach((x) => doing(stored.record, x))
        const d = useDocket()
        await d.load()
        await d.flush()
        const by = (list) => list.forEach((x) => d.change(() => doing(d.record, x)))
        const start = says(stored.record)
        by(first)
        if (more) {
          lose = true
          await d.flush() // it arrives, its answer does not
          lose = false
          for (let i = 0; i < undone; i++) d.undoLast()
          by(more)
        }
        const [sent, here] = [says(stored.record), says(d.record)]
        const record = copy(stored.record)
        theirs.forEach((x) => doing(record, x))
        record.irae = { pin: true }
        stored = { record, version: stored.version + 1 }
        const there = says(record)
        await settled(d)
        const want = {}
        for (const k of new Set([start, sent, here, there].flatMap(Object.keys))) want[k] = pick(start[k], sent[k], here[k], there[k])
        const got = says(stored.record)
        if (hasMedal(stored.record._dm?.h)) want.n = 0
        // a month taken back here and changed there goes, and the page says so
        for (const k of named) if (k !== 'n' && here[k] === undefined && start[k] === undefined) want[k] = got[k]
        // the count is named where both changed it, unless they did the very same: not where only one did, or neither
        if (!hasMedal(stored.record._dm?.h)) {
          const posts = (x) => Object.keys(x).filter((u) => u.startsWith(PROOF)).sort().join()
          const both = here.n !== start.n && there.n !== start.n
          expect(named.has('n')).toBe(both && (here.n !== there.n || posts(here) !== posts(there)))
        }
        expect(got).toEqual(Object.fromEntries(Object.entries(want).filter(([, v]) => v !== undefined)))
        const [n, posts] = medals(synced(stored.record._dm?.h ?? [])).dmCuprum
        if (hasMedal(stored.record._dm?.h)) expect(medals(stored.record).dmCuprum).toEqual([n, expect.objectContaining(posts)])
        d.reset()
      }),
      { numRuns: 300 },
    )
  })

  it('follow it in any order of changes, saves, conflicts, lost answers and Undo', async () => {
    const mo = fc.constantFrom('January', 'February', 'March')
    const p = fc.constantFrom(null, '15', '25', '30', '60', '80', '100')
    const act = fc.oneof(
      { weight: 4, arbitrary: fc.tuple(fc.constant('here'), mo, p) },
      { weight: 3, arbitrary: fc.tuple(fc.constant('there'), mo, p) },
      { weight: 3, arbitrary: fc.tuple(fc.constantFrom('save', 'lost', 'undo', 'restore', 'drop', 'note')) },
      { weight: 2, arbitrary: fc.tuple(fc.constantFrom('count', 'their count')) },
    )
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(mo, p), { maxLength: 2 }), fc.array(act, { maxLength: 9 }), async (from, acts) => {
        setActivePinia(createPinia())
        lose = false
        named = new Set()
        const d = await opened(from.reduce((h, [m, x]) => put(h, m, x), []))
        const byHand = []
        const count = (e) => {
          Object.assign(e, { n: (e.n || 0) + 1, cl_n: { ...e.cl_n, [Object.keys(e.cl_n ?? {}).length]: PROOF + byHand.length } })
          byHand.push(PROOF + byHand.length)
        }
        let held = false // a history had a medal at some time
        for (const [what, m, x] of acts) {
          held ||= [d.record, stored.record].some((r) => hasMedal(r._dm?.h))
          if (what === 'here') here(d, m, x)
          else if (what === 'there') there(m, x)
          else if (what === 'undo') d.undoLast()
          else if (what === 'restore') restore(d)
          else if (what === 'drop') d.draft && d.dropDraft()
          else if (what === 'note') d.mutate((en) => (en.DM().h ||= []).forEach((r) => (r.x += '!')))
          else if (what === 'count' && !hasMedal(d.record._dm?.h)) // the card offers it only then
            d.edit('dmCuprum', count)
          else if (what === 'their count' && !hasMedal(stored.record._dm?.h)) {
            const record = copy(stored.record)
            count((record.dmCuprum ||= {}))
            stored = { record, version: stored.version + 1 }
          }
          else {
            lose = what === 'lost'
            await d.flush()
            lose = false
          }
        }
        held ||= [d.record, stored.record].some((r) => hasMedal(r._dm?.h))
        await settled(d)
        const h = stored.record._dm?.h ?? []
        const got = medals(stored.record)
        const taken = acts.some(([what]) => ['undo', 'drop'].includes(what)) // else what was entered by hand is all there, once
        const posts = Object.values(got).flatMap(([, u]) => Object.values(u))
        const own = posts.filter((u) => u.startsWith(PROOF))
        expect([new Set(posts).size, own.every((u) => byHand.includes(u))]).toEqual([posts.length, true])
        if (!taken) expect(own.sort()).toEqual([...byHand].sort())
        if (!taken && !held && !named.has('n')) expect(got.dmCuprum[0]).toBe(byHand.length)
        for (const [, u] of Object.values(got)) for (const i of Object.keys(u)) if (u[i].startsWith(PROOF)) delete u[i]
        if (hasMedal(h) || !byHand.length) expect(got).toEqual(medals(synced(h)))
        d.reset()
      }),
      {
        numRuns: 300,
        examples: [ // found by it, each a cause of its own
          [[], [['there', 'January', '100'], ['here', 'January', '15'], ['save'], ['restore'], ['here', 'January', null], ['there', 'January', '100']]],
          [[], [['here', 'March', '60'], ['there', 'January', '60'], ['save'], ['there', 'March', null], ['restore'], ['here', 'February', '25']]],
          [[['January', '100']], [['here', 'January', null], ['lost'], ['undo'], ['there', 'January', '60']]],
          [[], [['count'], ['lost'], ['there', 'January', '25']]],
        ],
      },
    )
  })
})
