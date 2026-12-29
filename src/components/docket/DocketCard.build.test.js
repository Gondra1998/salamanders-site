// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import { BY } from '../../lib/docket/rules'
import { CLASSES } from '../../lib/docket/catalogue'
import { missingLinks, nextStep } from '../../lib/docket/next'
import { readBackup } from '../../lib/docket/backup'
import { putDocketRecord } from '../../lib/buildsApi'
import DocketCard from './DocketCard.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

// Phase 8.3: Peritus Comperio asks for the Peritus accolade of the class its build is for. Invented records only.
const K = 'perComperio'
const A = BY[K]
const ROW = 2
const MAP = { Tactical: 'perLegionarii', Assault: 'perOppugnatores', Vanguard: 'perSpeculatores', Bulwark: 'perSignifer', Sniper: 'perSagittarii', Heavy: 'perPrincipii', Techmarine: 'perTechnicus' }
const NAMES = Object.keys(MAP)
const PER = Object.values(MAP)
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
const at = (k) => 'https://example.org/' + k

let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  putDocketRecord.mockResolvedValue({ version: 2 })
  start({})
})
afterEach(() => {
  docket.reset()
  vi.clearAllMocks()
})
enableAutoUnmount(afterEach)

function start(record) {
  Object.assign(docket, { status: 'ready', me: { name: 'Test Brother One' }, record: structuredClone(record), undo: [] })
  docket.base = JSON.stringify(docket.record)
}
const held = (...ks) => Object.fromEntries(ks.map((k) => [k, { on: true }]))
const posted = (...ks) => Object.fromEntries(ks.map((k) => [k, { on: true, post: at(k) }]))
const card = () => mount(DocketCard, { props: { item: A, open: true }, global: { stubs: { RouterLink: true } } })
const select = (w) => w.find('[data-at="cls"]')
const rowEl = (w) => w.find(`[data-at="r-${ROW}"]`).element.closest('.dk-row')
const build = (w) => w.find('.dk-build').text().replace(/\s+/g, ' ')
const links = (w) => [...rowEl(w).querySelectorAll('a[target]')].map((x) => x.getAttribute('href'))
// the rules and the card's tick say the same
function met() {
  const on = docket.rules.rOn(A, ROW)
  expect(docket.rules.autoOn(A, ROW) || !!docket.record[K]?.r?.[ROW]).toBe(on)
  expect(docket.rules.refOk(A.req[ROW])).toBe(docket.rules.autoOn(A, ROW))
  return on
}
// the lines of the application under this requirement
const proof = () => {
  const lines = [...docket.engine.app(A).split('\n'), '']
  const i = lines.findIndex((l) => l.startsWith('> -# Peritus accolade for'))
  if (i < 0) return null
  const end = lines.findIndex((l, j) => j > i && !l.startsWith('> - '))
  return lines.slice(i + 1, end).map((l) => l.replace(/^> - (<?a?:\w+:(\d+>)? )?/, '').trim())
}
const named = (k, post) => (post ? `[**${BY[k].n}**](${post})` : `**${BY[k].n}**`)
// everything that could go wrong when a class is picked
const FULL = {
  m: { 0: true, 6: true, 4: true },
  l: { 0: LINK, 9: 'pending' },
  r: { 1: true, 3: true },
  rl: { 1: LINK, 3: 'half' },
  team: 'Test Brother One, Test Brother Two',
  note: 'a note',
  date: '2026-01-02',
  post: LINK,
  runs: [{ t: 'Test Brother Three', d: '2026-01-01', u: LINK, m: { 0: true }, l: { 0: LINK } }],
}

describe('the Peritus accolade for the class of the build', () => {
  it('goes by the classes of the catalogue', () => {
    expect(Object.fromEntries(CLASSES.map(([c, latin]) => [c, 'per' + latin]))).toEqual(MAP)
    expect([...A.req[ROW].a].sort()).toEqual([...PER].sort())
  })

  it('is met by the accolade of that class and by none of the other six', () => {
    const got = NAMES.map((cls) => PER.map((k) => (start({ [K]: { cls }, ...held(k) }), met())))
    expect(got).toEqual(NAMES.map((cls) => PER.map((k) => MAP[cls] === k)))
    expect(got.flat().filter(Boolean)).toHaveLength(7)
    expect(got.flat().filter((x) => !x)).toHaveLength(42)
  })

  it.each(NAMES)('is not met for %s by the six others together, nor without any', (cls) => {
    start({ [K]: { cls }, ...held(...PER.filter((k) => k !== MAP[cls])) })
    expect([met(), proof()]).toEqual([false, null])
    start({ [K]: { cls } })
    expect(met()).toBe(false)
  })

  it.each([undefined, '', '   ', 'Dreadnought', 'heavy', 'Principii', 'constructor'])('is met by no accolade while the class is %j, but by the Totalum', (cls) => {
    const entry = cls === undefined ? {} : { cls }
    for (const others of [{}, held(PER[5]), held(...PER)]) {
      start({ [K]: entry, ...others })
      expect([met(), docket.record[K]]).toEqual([false, entry])
      const w = card()
      expect([select(w).element.value, build(w).includes('Select your build class to check this requirement.')]).toEqual(['', true])
    }
    start({ [K]: entry, ...held('perTotalum') })
    expect(met()).toBe(true)
  })

  it.each(NAMES)('is met by the Totalum for %s, with the accolade or without', (cls) => {
    start({ [K]: { cls }, ...held('perTotalum') })
    expect(met()).toBe(true)
    docket.edit(MAP[cls], (x) => (x.on = true))
    const n = docket.rules.rCnt(A)
    expect(met()).toBe(true)
    docket.edit('perTotalum', (x) => delete x.on)
    expect([met(), docket.rules.rCnt(A)]).toEqual([true, n])
    docket.edit(MAP[cls], (x) => delete x.on)
    expect(met()).toBe(false)
  })

  it('earns nothing, starts nothing, and takes no earned accolade back', () => {
    start({ [K]: { cls: 'Heavy' } })
    expect([docket.rules.status(A), docket.rules.prog(A)]).toEqual(['open', 0])
    start({ [K]: { cls: 'Heavy' }, ...held('perPrincipii') })
    expect([docket.rules.status(A), docket.rules.done(A)]).toEqual(['open', false])
    expect(docket.rules.prog(A)).toBeCloseTo(1 / 10)
    for (const cls of [undefined, 'Heavy', 'Sniper']) {
      start({ [K]: { on: true, ...(cls && { cls }) }, ...held('perPrincipii') })
      expect([docket.rules.status(A), docket.rules.prog(A)]).toEqual(['earned', 1])
    }
  })

  it('changes no other card', () => {
    const all = () => Object.values(BY).filter((a) => a.k !== K).map((a) => [a.k, docket.rules.status(a), docket.rules.prog(a), docket.engine.app(a)])
    start({ ...held(...PER.slice(0, 3)), [K]: {} })
    const before = all()
    docket.edit(K, (x) => (x.cls = 'Sniper'))
    expect(all()).toEqual(before)
  })
})

describe('the Build class on the card', () => {
  it('has a name, no class picked, and says what to do', () => {
    const w = card()
    const field = select(w)
    expect(field.element.tagName).toBe('SELECT')
    expect(field.element.closest('label').textContent).toContain('Build class')
    expect([...field.element.options].map((o) => [o.value, o.text])).toEqual([['', 'Select a class'], ...NAMES.map((c) => [c, c])])
    expect(w.find('#' + field.attributes('aria-describedby')).text()).toBe('Select your build class to check this requirement.')
    expect([docket.record, docket.undo, docket.save]).toEqual([{}, [], 'saved'])
  })

  it.each(NAMES)('names the accolade %s asks for, and leads to its card', async (cls) => {
    const w = card()
    await select(w).setValue(cls)
    expect(docket.record).toEqual({ [K]: { cls } })
    expect(build(w)).toContain('Required accolade: ' + BY[MAP[cls]].n + '.')
    const row = w.findAll('.dk-row').find((r) => r.element === rowEl(w))
    expect(row.findAllComponents({ name: 'RouterLink' }).map((c) => (c.props('to') ?? c.vm.$attrs.to)?.hash)).toEqual(['#' + MAP[cls]]) // in the text or beside it
    expect(w.find(`[data-at="r-${ROW}"]`).text()).toBe('Peritus accolade for the build\'s class.')
  })

  it('says that the Totalum counts for every class', async () => {
    start(posted('perTotalum'))
    const w = card()
    expect(build(w)).toContain('Peritus Totalum covers every class.')
    expect(build(w)).not.toContain('Select your build class')
    await select(w).setValue('Heavy')
    expect(build(w)).toContain('Required accolade: Peritus Principii. Peritus Totalum covers every class.')
    expect(links(w)).toEqual([at('perTotalum')])
  })

  it('is there on no other card', () => {
    for (const k of ['soloOps', 'perSignifer', 'domSignifer', 'perTotalum', 'armOmni'])
      expect(mount(DocketCard, { props: { item: BY[k], open: true }, global: { stubs: { RouterLink: true } } }).find('[data-at="cls"]').exists()).toBe(false)
  })

  it('changes only the class, there, back and away, each one Undo', async () => {
    start({ [K]: { ...FULL, cls: 'Heavy' }, ...held('perPrincipii') })
    const w = card()
    const rest = ({ cls, ...x }) => x
    const seen = []
    for (const c of ['Sniper', 'Heavy', '']) {
      await select(w).setValue(c)
      expect(rest(docket.record[K])).toEqual(FULL)
      seen.push([docket.record[K].cls, met(), docket.undo.length])
    }
    expect(seen).toEqual([['Sniper', false, 1], ['Heavy', true, 2], [undefined, false, 3]])
    for (const cls of ['Heavy', 'Sniper', 'Heavy']) {
      docket.undoLast()
      expect(docket.record[K]).toEqual({ ...FULL, cls })
    }
    await w.vm.$nextTick()
    expect([select(w).element.value, met()]).toEqual(['Heavy', true])
  })

  // Review of phase 8.3: worked out from what the card holds, not from what was changed on this page
  const KEEPS = 'Changing the build class keeps your existing trials and reports. Check that they apply to this build.'
  const says = (w) => build(w).includes(KEEPS)

  it('still asks to check the trials back on the first class, when some came in under another', async () => {
    const [inferno, vox] = [0, 2]
    start({ [K]: { cls: 'Heavy', m: { [inferno]: true } } })
    const w = card()
    await select(w).setValue('Sniper')
    expect(says(w)).toBe(true)
    // its report ticks the operation in the new design (user, 2026-12-24)
    await w.find(`[data-at="l-${vox}"] .dk-rl-btn`).trigger('click')
    const input = w.find(`[data-at="l-${vox}"] input`)
    await input.setValue(LINK)
    await input.trigger('change')
    await select(w).setValue('Heavy')
    expect(says(w)).toBe(true)
    expect(docket.record).toEqual({ [K]: { cls: 'Heavy', m: { [inferno]: true, [vox]: true }, l: { [vox]: LINK } } })
    for (const c of ['Techmarine', '', 'Assault', 'Heavy']) {
      await select(w).setValue(c)
      expect([c, says(w)]).toEqual([c, true])
    }
    for (let n = 0; n < 7; n++) {
      docket.undoLast()
      await w.vm.$nextTick()
      expect([n, says(w)]).toEqual([n, true])
    }
    expect(docket.record).toEqual({ [K]: { cls: 'Heavy', m: { [inferno]: true } } })
    docket.edit(K, (x) => delete x.m[inferno]) // the last one: an older tick takes no click in the new design, so it goes from the record
    await w.vm.$nextTick()
    expect(says(w)).toBe(false)
    docket.undoLast()
    await w.vm.$nextTick()
    expect(says(w)).toBe(true)
  })

  it.each([
    ['an operation', { m: { 0: true } }],
    ['a report', { l: { 0: LINK } }],
    ['an unfinished report', { l: { 4: 'pending' } }],
    ['the report of a requirement', { rl: { 3: LINK } }],
    ['an older tick by hand', { r: { 2: true } }],
  ])('says so on a card opened with %s, with a class or without, and changes nothing', (_, entry) => {
    for (const cls of [undefined, 'Heavy', 'Dreadnought']) {
      const record = { [K]: { ...entry, ...(cls && { cls }) } }
      start(record) // as after a reload, an import or a draft put back
      const w = card()
      expect(says(w)).toBe(true)
      const about = select(w).attributes('aria-describedby')
      expect(w.find('#' + about).text()).toContain(KEEPS)
      expect([docket.record, docket.undo, docket.save]).toEqual([record, [], 'saved'])
      w.unmount()
    }
  })

  it('says nothing of it on a card without trials and reports', async () => {
    const without = [{}, { pin: true, team: 'Test Brother Two', note: 'mine' }, { m: { 0: false }, l: { 0: '   ' }, r: {}, rl: { 1: '' } }]
    for (const entry of without) {
      start({ [K]: entry, ...held('perTotalum') })
      const w = card()
      expect(says(w)).toBe(false)
      await select(w).setValue('Heavy')
      await select(w).setValue('Sniper')
      expect(says(w)).toBe(false)
      w.unmount()
    }
  })

  it('says so for the trials a conflict brought in beside the class picked here', async () => {
    start({ [K]: { m: { 6: true } } }) // the other device's
    docket.drafts = [{ conflict: true, changes: { [K]: { was: {}, mine: { cls: 'Sniper' } } } }]
    const w = card()
    docket.restoreDraft()
    await w.vm.$nextTick()
    expect([docket.record, select(w).element.value, says(w)]).toEqual([{ [K]: { cls: 'Sniper', m: { 6: true } } }, 'Sniper', true])
  })

  it('keeps an older tick by hand whatever the class, and takes none that nobody would see', async () => {
    const tick = (w) => w.find(`[data-at="r-${ROW}"]`)
    for (const cls of [undefined, 'Heavy', 'Sniper']) {
      const entry = { r: { [ROW]: true }, ...(cls && { cls }) }
      start({ [K]: entry, ...held('perPrincipii') })
      const w = card()
      expect(met()).toBe(true)
      await tick(w).trigger('click')
      expect([docket.record[K].r[ROW], met()]).toEqual([undefined, cls === 'Heavy'])
      w.unmount()
    }
    start({ [K]: { cls: 'Heavy' }, ...held('perPrincipii') })
    const w = card()
    await tick(w).trigger('click')
    expect([docket.record[K], docket.undo]).toEqual([{ cls: 'Heavy' }, []])
    expect(tick(w).attributes('title')).toBe('Ticked by your earned accolade')
    await select(w).setValue('Sniper') // open again: only that class's accolade or the Totalum ticks it (user, 2026-12-19)
    await tick(w).trigger('click')
    expect(docket.record[K]).toEqual({ cls: 'Sniper' })
  })
})

describe('the proof for the class of the build', () => {
  const says = (record) => {
    start(record)
    const w = card()
    const out = [proof(), links(w)]
    expect(docket.record).toEqual(record)
    w.unmount()
    return out
  }
  const T = at('perTotalum')

  it.each(NAMES)('names the accolade of %s and never another', (cls) => {
    const k = MAP[cls]
    expect(says({ [K]: { cls }, ...posted(...PER) })).toEqual([[named(k, at(k))], [at(k)]])
    expect(says({ [K]: { cls }, ...held(...PER) })).toEqual([[named(k)], []])
    expect(says({ [K]: { cls }, ...posted(...PER, 'perTotalum') })).toEqual([[named('perTotalum', T)], [T]])
    // the Totalum without its post: that accolade's, where it has one
    expect(says({ [K]: { cls }, ...posted(...PER), ...held('perTotalum') })).toEqual([[named(k, at(k))], [at(k)]])
    expect(says({ [K]: { cls }, ...posted(...PER.filter((x) => x !== k)), ...held('perTotalum') })).toEqual([[named('perTotalum')], []])
  })

  it('names no class accolade while no class is picked, nor for a tick by hand', () => {
    expect(says({ [K]: {}, ...posted(...PER) })).toEqual([null, []])
    expect(says({ [K]: {}, ...posted(...PER), ...held('perTotalum') })).toEqual([[named('perTotalum')], []])
    expect(says({ [K]: { r: { [ROW]: true } }, ...posted(...PER) })).toEqual([['✅'], []])
    expect(says({ [K]: { r: { [ROW]: true }, cls: 'Heavy' }, ...posted('perSignifer') })).toEqual([['✅'], []])
  })

  // user, 2026-12-18: the row is met by the rules, so it takes no report; one stored from before is neither shown nor posted
  // a test per class: 96 cards in one ran past the time limit under coverage (2026-12-28)
  it.each([...NAMES, undefined])('takes no report of the member’s own as %s', (cls) => {
    for (const others of [{}, posted(...PER), posted('perTotalum')]) {
      const none = says({ [K]: { r: { [ROW]: true }, ...(cls && { cls }) }, ...others })
      for (const rl of [LINK, 'pending', '   ']) expect(says({ [K]: { r: { [ROW]: true }, rl: { [ROW]: rl }, ...(cls && { cls }) }, ...others })).toEqual(none)
    }
  })
  it('keeps a report from before stored, and asks for none', async () => {
    start({ [K]: { cls: 'Heavy', rl: { [ROW]: 'pending' } }, ...posted('perPrincipii') })
    expect(nextStep(A, docket).at).not.toBe('rl-' + ROW)
    const w = card()
    expect(w.find(`[data-at="rl-${ROW}"]`).exists()).toBe(false)
    await select(w).setValue('Sniper')
    expect(docket.record[K].rl).toEqual({ [ROW]: 'pending' })
  })

  it('asks for no report, also for a tick by hand', () => {
    start({ [K]: { cls: 'Heavy', r: { [ROW]: true } }, ...held('perSignifer') })
    expect(missingLinks(A, docket)).toEqual([])
    start({ [K]: { cls: 'Bulwark', r: { [ROW]: true } }, ...held('perSignifer') })
    expect(missingLinks(A, docket)).toEqual([])
  })
})

it('comes back from a backup as it was, an unknown class too', () => {
  for (const cls of ['Heavy', 'Dreadnought', undefined]) {
    const record = { [K]: { ...FULL, ...(cls && { cls }) }, ...held('perPrincipii') }
    expect(readBackup(JSON.stringify({ _docket: 1, ...record }))).toEqual({ record })
    start({})
    docket.replace(record)
    expect([docket.record[K], met()]).toEqual([record[K], cls === 'Heavy'])
  }
  expect(readBackup(JSON.stringify({ _docket: 1, [K]: { cls: 7 } })).error).toContain('Peritus Comperio')
})
