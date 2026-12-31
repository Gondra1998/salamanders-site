// @vitest-environment jsdom
// Phase 10.2, Ready to submit: which cards have all the Docket asks for before their post is written. The next step alone says so,
// for Tracked, the Overview and the filter, and never stored. On the real page, with the real router, stores and cards.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(async () => ({})),
  putDocketRecord: vi.fn(async (_t, _r, v) => ({ version: v + 1 })),
  getDocketEarned: vi.fn(),
}))
vi.mock('../lib/rosterApi', () => ({ getRoster: vi.fn(), getInfirmary: vi.fn() }))
vi.mock('../lib/discordAuth', async (real) => ({ ...(await real()), getAccessToken: () => 'invented' }))
import { getDocketRecord, putDocketRecord } from '../lib/buildsApi'
import { getRoster } from '../lib/rosterApi'
import { CATS, FOE, MISSIONS } from '../lib/docket/catalogue'
import { createEngine } from '../lib/docket/engine'
import { nextStep, readyToSubmit, stepsOf } from '../lib/docket/next'
import { ALL, BY, createRules, familyOf, linkTicks } from '../lib/docket/rules'
import { memberFinder } from '../lib/docket/team'
import { useArchive } from '../stores/archive'
import { useAuth } from '../stores/auth'
import { useDocket } from '../stores/docket'
import Docket from './Docket.vue'

// Invented ids, names and records only.
const ID = '111111111111111111'
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000'
const ALPHA = { id: '400000000000000001', name: 'Brother Alpha, 4th Co.', company: 4 }
const BETA = { id: '400000000000000002', name: 'Brother Beta', company: 4 }
const LEX = { id: '400000000000000003', name: 'Brother Lex', company: 4 }
const APO = { id: '400000000000000004', name: 'Brother Apo', company: 4 }
const TECH = { id: '400000000000000005', name: 'Brother Tech', company: 4 }
const ROSTER = { branches: [{ rows: [{ members: [ALPHA, BETA] }] }, { key: 'librarius', rows: [{ members: [LEX] }] }, { key: 'apothecarion', rows: [{ members: [APO] }] }, { key: 'forge', rows: [{ members: [TECH] }] }] } // Warp Harvester's operations name one of each
const TWO = `${ALPHA.name}, ${BETA.name}` // two members, three parts between commas
const TAB = Object.fromEntries(CATS.flatMap(([id, , secs]) => secs.flatMap((s) => s[2].map((a) => [a.k, id]))))
// the tabs with a filter bar: seven cards or more, not ranks (Docket.vue); a class or tracker by the tab of the card that holds it
const itemsOf = (secs) => secs.flatMap((s) => s[2])
const BAR = new Set(CATS.filter(([, , secs]) => itemsOf(secs).length >= 7 && !itemsOf(secs).every((a) => a.track === 3)).map(([id]) => id))
const barred = (k) => BAR.has(TAB[k] ?? TAB[BY[k].in] ?? TAB[familyOf(k)?.[0].k])
const A = 'aeternum'
const WHO = BY.rkSergeant.req.findIndex((x) => x.who)
const opsOf = (foe) => MISSIONS.flatMap(([n], i) => (FOE[n] === foe ? [i] : []))

const docketOf = (record, more = {}) => {
  const rules = createRules(record)
  return { rules, engine: createEngine({ record: structuredClone(record) }), drafts: [], stale: false, me: {}, held: [], confirmed: rules.rOn, ...more }
}
const step = (k, record, more) => nextStep(BY[k], docketOf(record, more))
const readyOf = (record, more) => readyToSubmit(stepsOf(docketOf(record, more))).map((x) => x.a.k)
const helped = (home, n) => Array.from({ length: n }, (_, i) => ({ w: `Test Brother ${i}`, home, ops: [0, 1, 6, 9].map((m) => ({ m, c: 'Sagittarii', u: LINK + i })) }))
// what one step asks for, put into the card's entry x
function take(k, x, at) {
  const [bag, i, j] = at.split('-')
  if (bag === 'c') x[i] = 99
  else if (bag === 'team') x.team = 'Test Brother Two, Test Brother Three' // a tracker's pair
  else if (bag === 'earned') x.on = true
  else if (bag === 'post') x.post = LINK + 'post'
  else if (bag === 'cls') x.cls = 'Heavy'
  else if (bag === 'mb') x.mb = [...helped(true, 1), ...helped(false, 2)]
  else if (bag === 'll') {
    const list = [...(x.ll?.[i] || [])]
    while (list.length < j) list.push('')
    list[j] = LINK + j // each report its own post: one posted twice counts once (Codex 17)
    x.ll = { ...x.ll, [i]: list }
  } else {
    // each operation its own report: one on two is not ready (Phase 10.5)
    const value = { l: LINK + 1 + i, rl: LINK + 1, rn: 'One, Two, Three, Four, Five', rs: BY[k].req?.[i]?.sc === 'Time' ? '20' : '3–2' }[bag] ?? true
    x[bag] = { ...x[bag], [i]: value }
    if (bag === 'l' && linkTicks(BY[k])) x.m = { ...x.m, [i]: true } // its report ticks it there, as its field does (user, 2026-12-24)
  }
}
// card k filled in as its own steps ask for it, up to the application (or as far as it has steps)
function fill(k, record = {}) {
  const x = (record[k] ||= {})
  for (let n = 0; n < 200; n++) {
    const { at } = step(k, record)
    if (!at || at === 'write') return record
    const inner = /^in:(\w+):(.+)$/.exec(at) // a field in a tracker inside the card
    if (inner) take(inner[1], (record[inner[1]] ||= {}), inner[2])
    else take(k, x, at)
  }
  throw Error(k + ' never ends')
}
const changed = (record, fn) => {
  const out = structuredClone(record)
  fn(out)
  return out
}

let docket, w, router
async function page(record, at = '', more = {}) {
  const own = { _me: { applicant: `<@${ID}>`, dw: false }, ...record }
  getDocketRecord.mockResolvedValue({ record: structuredClone(own), version: 2, held: [], tracked: [], me: { name: 'Test Brother One', deathwatch: false }, ...more })
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/docket/:tab?', name: 'docket', component: Docket }, { path: '/:rest(.*)', component: { template: '<i/>' } }] })
  await router.push('/docket' + at)
  w = mount(Docket, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  docket = useDocket()
}
const go = async (at) => (await router.push('/docket' + at), await flushPromises())
const panel = (title) => w.findAll('.ov-panel').find((p) => p.find('h3').text().startsWith(title))
const names = (title) => (panel(title)?.findAll('.ov-item b') ?? []).map((b) => b.text().replace(/^Yours\s*/, ''))
const doing = (k) => panel('Tracked').findAll('.ov-item').find((b) => b.find('b').text() === BY[k].n)?.find('.ov-do')
const card = (k) => w.find('#card-' + k)
const cards = () => (w.find('.dk-results').exists() ? w.findAll('.dk-hit').map((b) => b.attributes('data-row')) : w.findAll('.dk-main .dk-card').map((c) => c.attributes('id').slice(5))) // rows while searching
const button = (label) => w.findAll('.dk-filters button').find((b) => b.text().startsWith(label))
const show = async (label) => (await button(label).trigger('click'), cards())
const search = async (text) => (await w.find('.dk-search').setValue(text), cards())
const here = () => [document.activeElement.closest('.dk-card')?.id.slice(5), document.activeElement.closest('[data-at]')?.dataset.at]
const untouched = async (before) => {
  await docket.flush()
  expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
  expect(putDocketRecord).not.toHaveBeenCalled()
}

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  useAuth().member = { id: ID, username: 'Test Brother One' }
  useArchive().status = 'unavailable'
  putDocketRecord.mockClear()
  getRoster.mockReset().mockResolvedValue(ROSTER)
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
})
afterEach(() => {
  w?.unmount()
  w = null
  // a mock keeps the elements it was called on (scrollIntoView, showModal): cleared, so no page outlives its test
  vi.clearAllMocks()
  docket?.reset()
  delete Element.prototype.scrollIntoView
  delete HTMLDialogElement.prototype.showModal
})

describe('what is ready', () => {
  const full = fill(A)
  const { ms } = BY[A]
  const ops = ms === true ? Object.keys(full[A].m).map(Number) : ms

  it('Aeternum Scutum Hominis, with every operation, report and the team', () => {
    expect([Object.keys(full[A].m).length, Object.keys(full[A].l).length, !!full[A].team]).toEqual([13, 13, true])
    expect(readyOf(full)).toEqual([A])
    expect(readyOf({})).toEqual([])
  })

  it.each([
    ['no team', (r) => delete r[A].team],
    ['a team of spaces', (r) => (r[A].team = '  ')],
    ['one report missing', (r) => delete r[A].l[ops[4]]],
    ['one report unfinished', (r) => (r[A].l[ops[4]] = 'https://')],
    ['one operation open', (r) => (delete r[A].m[ops[4]], delete r[A].l[ops[4]])],
    ['one operation to confirm', (r) => delete r[A].m[ops[4]]],
    ['earned', (r) => (r[A].on = true)],
    ['covered by a higher one', (r) => (r.irae = { on: true })],
  ])('not Aeternum: %s', (_, fn) => expect(readyOf(changed(full, fn))).toEqual([]))

  it('not with a draft of the card waiting, only with one of another card', () => {
    const waiting = (k) => ({ drafts: [{ changes: { [k]: {} } }] })
    expect(readyOf(full, waiting(A))).toEqual([])
    expect(readyOf(full, waiting('mors'))).toEqual([A])
  })

  it('not what Discord holds already, or what that covers, though the box is not ticked', () => {
    expect(readyOf(full, { held: [A] })).toEqual([])
    expect(readyOf(full, { held: ['irae'] })).toEqual([])
    expect(readyOf(full, { held: ['obluctor'] })).toEqual([A])
  })

  it('goes by what is asked, not by the share: the rest of a hundred percent is not enough', () => {
    const r = changed(full, (x) => delete x[A].l[ops[0]])
    expect([createRules(r).prog(BY[A]), readyOf(r)]).toEqual([1, []])
  })

  it.each([
    ['dracoPrimus', 'no With proctor', (x) => delete x.pr],
    ['rkCompanyAncient', 'a time not confirmed', (x, req) => delete x.r[req.findIndex((q) => q.sc)]],
    ['rkCompanyAncient', 'a confirmed time without its value', (x, req) => delete x.rs[req.findIndex((q) => q.sc)]],
    ['rkBattleBrother', 'one of eight reports missing', (x, req) => x.ll[req.findIndex((q) => q.links)].pop()],
    ['perComperio', 'no Build class', (x) => (delete x.cls, delete x.r[2])],
    ['domLegionarii', 'a requirement open', (x) => delete x.r[0]],
  ])('not %s: %s', (k, _, fn) => {
    const r = fill(k)
    if (k === 'perComperio') Object.assign(r, { perPrincipii: { on: true } })
    expect(readyOf(r)).toEqual([k])
    const without = changed(r, (x) => fn(x[k], BY[k].req))
    expect(readyOf(without)).toEqual([])
  })

  it('not while a waiting draft disputes a confirmed time', () => {
    const r = fill('rkCompanyAncient')
    const i = BY.rkCompanyAncient.req.findIndex((q) => q.sc)
    expect(readyOf(r, { confirmed: (_, j) => j !== i })).toEqual([])
  })

  it.each([['stale roles', { stale: true }], ['no member list', { me: null }]])('not what only the roles can tell, with %s', (_, unread) => {
    const held = { rkFiredrakesstCompany: { on: true, date: '2020-01-01' } }
    const dom = fill('domLegionarii', structuredClone(held))
    expect(dom.domLegionarii.r?.[0]).toBeUndefined() // the rank alone meets it
    expect(readyOf(dom)).toEqual(['domLegionarii'])
    expect(readyOf(dom, unread)).toEqual([])
    // ticked by hand, the member says so; and a card that asks for no role does not wait for any
    expect(readyOf(changed(dom, (r) => (r.domLegionarii.r = { ...r.domLegionarii.r, 0: true })), unread)).toEqual(['domLegionarii'])
    expect(readyOf(full, unread)).toEqual([A])
    expect(readyOf(fill('rkSergeant'), unread)).toEqual([]) // the rank may be held by now
  })

  it('keeps the rules for a Totalum and granted posts, and asks for no report where the rules meet a row', () => {
    const seven = Object.fromEntries(ALL.filter((a) => /^pro(?!Totalum)/.test(a.k)).map((a) => [a.k, { on: true }]))
    expect(readyOf(seven)).toContain('proTotalum') // nothing typed on it: the seven it asks for are held
    const per = { proTotalum: { on: true }, ...fill('perPrincipii', { proTotalum: { on: true } }) }
    expect(readyOf(per)).toEqual(['perPrincipii'])
    // the Totalum's row takes no report (user, 2026-12-18): one stored there from before changes nothing
    expect(readyOf(changed(per, (r) => (r.perPrincipii.rl = { ...r.perPrincipii.rl, 0: 'pending' })))).toEqual(['perPrincipii'])
    expect(readyOf(changed(per, (r) => (r.perPrincipii.rl = { ...r.perPrincipii.rl, 0: LINK + 1 })))).toEqual(['perPrincipii'])
  })
})

// Every card filled in: what is ready is what the next step says, stands under the filter, and leads to its Write button.
describe('all 213 cards', () => {
  const record = {}
  for (const a of ALL) if (!a.legacy) fill(a.k, record)
  const asked = (a) => nextStep(a, docketOf(record)).at === 'write'
  const all = ALL.filter(asked).map((a) => a.k)

  it('agree with the next step, filled in and empty', () => {
    expect([ALL.length, all.length]).toEqual([213, 164]) // the 22 trackers inside four cards are earned there, written already; a rank only command gives writes nothing (2026-12-25)
    expect(readyOf(record)).toEqual(all)
    expect(ALL.filter((a) => (a.nocheck || a.info || a.legacy) && all.includes(a.k))).toEqual([]) // no Write button there
    expect(readyOf(Object.fromEntries(ALL.map((a) => [a.k, { ...record[a.k], on: true, n: 1 }])))).toEqual([])
  })

  it('stand under the filter once each, and their row in the Overview leads to their own Write button', async () => {
    await page(record)
    const before = JSON.stringify(docket.record)
    expect(panel('Ready to submit').find('h3').text()).toBe(`Ready to submit (${all.length})`)
    await panel('Ready to submit').find('.ov-head button').trigger('click')
    const rows = panel('Ready to submit').findAll('.ov-item')
    expect(rows).toHaveLength(all.length)
    const overview = w.findComponent({ name: 'DocketOverview' })
    await rows[0].trigger('click')
    await flushPromises()
    expect(here()).toEqual([overview.emitted('goto')[0][0], 'write'])
    for (const k of all) {
      await go('')
      w.findComponent({ name: 'DocketOverview' }).vm.$emit('goto', k, 'write')
      await flushPromises()
      expect([k, ...here(), document.activeElement.textContent.trim().split(' ')[0]]).toEqual([k, k, 'write', 'Write'])
    }
    expect(w.findComponent({ name: 'DocketPost' }).props('texts')).toEqual([]) // looked at, not written
    const under = []
    await go('/survivalist')
    await show('Ready')
    for (const [id] of CATS) {
      await go('/' + id)
      if (w.find('.dk-filters').exists()) under.push(...cards())
    }
    // a tracker stands inside its card, ready too; a tab of six cards or fewer has no filter (its cards: the Overview above)
    expect(under.sort()).toEqual(all.filter((k) => !all.includes(BY[k].in) && barred(k)).sort())
    await untouched(before)
  }, 120_000)
})

describe('the filter', () => {
  it('has no bar on the Draconis medals, which show whatever was picked elsewhere; the pick stays for the other tabs', async () => {
    await page(fill('iraeTechnicus', {}), '/survivalist')
    expect(await show('Ready')).toEqual(['iraeTechnicus'])
    await go('/draconis')
    expect(w.find('.dk-filters').exists()).toBe(false)
    expect(cards()).toEqual([]) // the medal cards stand under Medals earned
    await w.findAll('[role="tab"]').find((t) => t.text().startsWith('Medals earned')).trigger('click')
    expect(cards()).toEqual(['dmCuprum', 'dmAes', 'dmArgentum', 'dmAureum', 'dmInfinitus'])
    await go('/survivalist')
    expect(cards()).toEqual(['iraeTechnicus'])
  })

  it('shows a class and a tracker as a card of their own, with the Write button, and nothing that is only begun', async () => {
    const record = fill('dgTeam1', fill('iraeSignifer', fill('iraeTechnicus', { mors: { pin: true }, numquam: { m: { 0: true } } })))
    await page(record, '/survivalist')
    const before = JSON.stringify(docket.record)
    expect(await show('Ready')).toEqual(['iraeSignifer', 'iraeTechnicus'])
    for (const k of ['iraeTechnicus', 'iraeSignifer']) {
      await card(k).find('.dk-open').trigger('click')
      expect([cards(), card(k).find('[data-at="write"]').exists()]).toEqual([['iraeSignifer', 'iraeTechnicus'], true])
    }
    await go('/' + TAB.dgTeam1)
    expect(w.find('.dk-filters').exists()).toBe(false) // five cards: no filter, all of them shown
    expect(cards()).toContain('dragonguard')
    await w.find('.dk-search').setValue('dragonguard team 1') // the search keeps the filter: the tracker alone
    expect(cards()).toEqual(['dgTeam1'])
    await w.find('.dk-search').setValue('irae')
    expect(cards()).toEqual(['iraeSignifer', 'iraeTechnicus'])
    await w.find('.dk-search').setValue('signifer')
    expect(cards()).toEqual(['iraeSignifer'])
    await w.find('.dk-search').setValue('numquam')
    expect(cards()).toEqual([])
    await w.find('.dk-search').setValue('')
    await go('/survivalist')
    expect(button('Ready').attributes('aria-pressed')).toBe('true') // picked, it stays for a tab with the bar
    // the other filters as before: a class in the place of the card that holds it
    await go('/survivalist')
    expect(await show('In progress')).toEqual(['iraeSignifer', 'numquam'])
    await card('iraeSignifer').find('.dk-open').trigger('click')
    expect(cards()).toEqual(['irae', 'numquam'])
    await untouched(before)
  })

  it('leads from a class row to the class asked for, among all cards', async () => {
    await page(fill('iraeSignifer'), '/survivalist')
    await show('Ready')
    await card('iraeSignifer').find('.dk-open').trigger('click')
    await card('iraeSignifer').findAll('.dk-cls button').find((b) => b.text().startsWith('Heavy')).trigger('click')
    await flushPromises()
    expect([card('iraePrincipii').classes().includes('is-unfolded'), here()[0], button('All').attributes('aria-pressed')]).toEqual([true, 'iraePrincipii', 'true'])
  })

  // a class Reliquii stands in Reliquii Totalum's card, as the class Iraes do; ready, it stands by itself
  it('shows a ready class Reliquii by itself', async () => {
    const k = 'reliquiiSignifer'
    await page(fill(k), '/' + TAB[k])
    expect([w.find('#card-' + k).exists(), w.find('#card-reliquii').exists()]).toEqual([false, true])
    expect(await show('Ready')).toEqual([k])
    expect(card(k).isVisible()).toBe(true)
  })

  it('follows each change at once: the last report, taken out, Undo, earned', async () => {
    const record = fill(A)
    const last = Object.keys(record[A].l).at(-1)
    delete record[A].l[last]
    await page(record, '/' + TAB[A])
    expect(await show('Ready')).toEqual([])
    const put = async (value) => (docket.edit(A, (x) => (value ? (x.l[last] = value) : delete x.l[last])), await flushPromises())
    await put(LINK + 1)
    expect(cards()).toEqual([A])
    docket.undoLast()
    await flushPromises()
    expect(cards()).toEqual([])
    await put(LINK + 1)
    await card(A).find('.dk-open').trigger('click')
    await put('')
    expect(cards()).toEqual([])
    await put(LINK + 1)
    await card(A).find('.dk-earn input').setValue(true)
    await flushPromises()
    expect([docket.record[A].on, cards()]).toEqual([true, []])
    await go('')
    expect(panel('Ready to submit')).toBeUndefined()
  })

  it('takes the focus to the filter when a change by key takes the card out', async () => {
    const record = fill(A)
    await page(record, '/' + TAB[A])
    await show('Ready')
    await card(A).find('.dk-open').trigger('click')
    // an operation takes no key in the new design (its report ticks it): marked earned by key
    const box = card(A).find('.dk-earn input')
    box.element.focus()
    await box.trigger('keydown', { key: ' ' })
    await box.setValue(true)
    await flushPromises()
    expect([cards(), document.activeElement === button('Ready').element]).toEqual([[], true])
  })
})

describe('in the Overview', () => {
  const FOUR = ['aeternum', 'punctum', 'iraeSignifer', 'dgTeam1']
  const order = (keys) => ALL.filter((a) => keys.includes(a.k)).map((a) => a.n)

  it('is not there while nothing is ready', async () => {
    await page({ numquam: { m: { 0: true } } })
    expect(panel('Ready to submit')).toBeUndefined()
  })

  it('counts all, shows three, and the rest on request; a star makes no difference', async () => {
    const record = FOUR.reduce((r, k) => fill(k, r), { numquam: { m: { 0: true } } })
    await page(record)
    const before = JSON.stringify(docket.record)
    const more = () => panel('Ready to submit').find('.ov-head button')
    expect(panel('Ready to submit').find('h3').text()).toBe('Ready to submit (4)')
    expect(panel('Ready to submit').find('.ov-hint').text()).toBe('All tracked requirements are met. Remember to attach any additional evidence, such as screenshots, when submitting.')
    expect(names('Ready to submit')).toEqual(order(FOUR).slice(0, 3))
    expect([more().text(), more().attributes('aria-expanded')]).toEqual(['Show all (4)', 'false'])
    await more().trigger('click')
    expect([names('Ready to submit'), more().text()]).toEqual([order(FOUR), 'Show less'])
    // the place among Closest to done goes to what is not done
    expect(names('Closest to done · Accolades')).toEqual([BY.numquam.n])
    expect(panel('Tracked').text()).toContain('Press ☆')
    await untouched(before)
    docket.record.punctum.pin = true
    await flushPromises()
    expect([names('Ready to submit'), names('Tracked')]).toEqual([order(FOUR), [BY.punctum.n]])
    // Phase 10.4: Tracked, then Ready to submit, open the Overview; the DOM holds that order, so Tab does too
    const heads = w.findAll('.ov-panel h3').map((h) => h.text())
    expect(heads.slice(0, 3)).toEqual(['Tracked', 'Ready to submit (4)', 'Current rank & company'])
  })

  it('says so where nothing else is in progress', async () => {
    await page(fill(A))
    expect(panel('Closest to done · Accolades').find('.ov-empty').text()).toMatch(/^Nothing else in progress/)
    expect(panel('Closest to done · Ranks').find('.ov-empty').text()).toMatch(/^Nothing in progress\. .* any rank /)
  })

  it('keeps the focus in the panel when its row goes, and in Tracked when the panel goes', async () => {
    await page(fill('punctum', fill(A)))
    const row = (k) => panel('Ready to submit').findAll('.ov-item').find((b) => b.find('b').text() === BY[k].n)
    row(A).element.focus()
    docket.edit(A, (x) => delete x.team)
    await flushPromises()
    expect(document.activeElement).toBe(panel('Ready to submit').element)
    row('punctum').element.focus()
    docket.edit('punctum', (x) => delete x.team)
    await flushPromises()
    expect([panel('Ready to submit'), document.activeElement]).toEqual([undefined, panel('Tracked').element])
  })

  it('leaves out a card whose draft waits, until it is decided', async () => {
    await page(fill(A))
    docket.drafts = [{ conflict: true, changes: { [A]: { mine: { note: 'x' } } } }]
    await flushPromises()
    expect(panel('Ready to submit')).toBeUndefined()
    docket.dropDraft()
    await flushPromises()
    expect(names('Ready to submit')).toEqual([BY[A].n])
  })
})

const tickRows = (kind) => (x, req) => req.forEach((q, i) => q[kind] && (x.r = { ...x.r, [i]: true }))
const FOUR = opsOf('Tyranid').slice(0, 4)
const onlyTyranid = (x, req) => {
  Object.assign(x, { m: Object.fromEntries(FOUR.map((i) => [i, true])), l: Object.fromEntries(FOUR.map((i) => [i, LINK + 1 + i])) })
  tickRows('foe')(x, req)
}

describe('a tick without what proves it', () => {
  // [card, what, what changes, the step]
  const CASES = [
    ['rkSergeant', 'no names', (x) => delete x.rn, { at: 'rn-' + WHO, text: 'Add a recommendation · 0 of 3' }],
    ['rkSergeant', 'two names', (x) => (x.rn[WHO] = 'One, Two'), { at: 'rn-' + WHO, text: 'Add a recommendation · 2 of 3' }],
    ['rkSergeant', 'only commas for names', (x) => (x.rn[WHO] = ', , ,'), { at: 'rn-' + WHO, text: 'Add a recommendation · 0 of 3' }],
    ...['obluctor', 'dracoPrimus', 'art3'].map((k) => [k, 'no With proctor', (x, req) => (delete x.pr, tickRows('proctor')(x, req)), { at: 'pr-' + opsOf('Chaos')[0], text: expect.stringMatching(/^Mark With proctor: /) }]),
    ['domMinister', 'no brothers', (x, req) => (delete x.mb, tickRows('mb')(x, req)), { at: 'mb', text: expect.stringMatching(/^Still needed: /) }],
    ['domMinister', 'one set short', (x, req) => (x.mb.pop(), tickRows('mb')(x, req)), { at: 'mb', text: expect.stringMatching(/^Still needed: /) }],
    ['domMinister', 'a full set without its brother', (x) => delete x.mb[0].w, { at: 'mb', text: 'Name the brothers you helped' }],
    ['domLegionarii', 'four operations of one enemy', onlyTyranid, { at: 'l-' + FOUR[3], text: expect.stringMatching(/^Remove the report of an operation to make room for 2 full Chaos operations$/) }],
  ]
  it.each(CASES)('%s, %s: asks for it, and the place is on the card', async (k, _, fn, want) => {
    const full = fill(k)
    expect(step(k, full).at).toBe('write')
    const record = changed(full, (r) => (fn(r[k], BY[k].req), (r[k].pin = true)))
    const now = step(k, record)
    expect(now).toEqual({ rank: 1, ...want }) // no op: nothing new to play
    await page(record)
    const before = JSON.stringify(docket.record)
    expect([names('Ready to submit'), doing(k).text()]).toEqual([[], now.text])
    await panel('Tracked').findAll('.ov-item')[0].trigger('click')
    await flushPromises()
    expect(here()).toEqual([k, now.at])
    expect([JSON.stringify(docket.record), docket.undo, putDocketRecord.mock.calls]).toEqual([before, [], []])
  })

  it('follows the steps from there to the application, and keeps the older ticks', () => {
    for (const [k, , fn] of CASES) {
      const record = changed(fill(k), (r) => fn(r[k], BY[k].req))
      const ticks = { ...record[k].r }
      const out = /^(Untick|Remove the report)/.test(step(k, record).text) ? changed(record, (r) => [2, 3].forEach((i) => (delete r[k].m[FOUR[i]], delete r[k].l[FOUR[i]]))) : record
      fill(k, out)
      expect([k, step(k, out).at, out[k].r]).toEqual([k, 'write', expect.objectContaining(ticks)])
    }
  })

  it('asks for a new operation, not for the tick, where the enemy’s quota still has room', () => {
    const record = changed(fill('domLegionarii'), (r) => {
      const gone = Object.keys(r.domLegionarii.m).find((i) => FOE[MISSIONS[i][0]] === 'Chaos')
      delete r.domLegionarii.m[gone]
      delete r.domLegionarii.l[gone]
      tickRows('foe')(r.domLegionarii, BY.domLegionarii.req)
    })
    const { op, at } = step('domLegionarii', record)
    expect([FOE[MISSIONS[op][0]], at]).toEqual(['Chaos', 'l-' + op]) // its report: every card is in the new design
  })

  it('a draft that waits comes first', () => {
    for (const [k, , fn] of CASES) {
      const record = changed(fill(k), (r) => fn(r[k], BY[k].req))
      expect(step(k, record, { drafts: [{ changes: { [k]: {} } }], held: [k], stale: true })).toMatchObject({ rank: 0, at: 'conflict' })
    }
  })
})

describe('what Discord says', () => {
  it('asks for no application of an honour the roles hold, but to mark it as earned', async () => {
    const record = fill('aeternum', { aeternum: { pin: true } })
    await page(record, '', { held: ['aeternum'] })
    const before = JSON.stringify(docket.record)
    expect([names('Ready to submit'), doing('aeternum').text()]).toEqual([[], 'Mark as earned: your Discord roles hold it'])
    await panel('Tracked').find('.ov-item').trigger('click')
    await flushPromises()
    expect([...here(), document.activeElement.type, document.activeElement.checked]).toEqual(['aeternum', 'earned', 'checkbox', false])
    expect([JSON.stringify(docket.record), docket.record.aeternum.on]).toEqual([before, undefined]) // marked by the member alone
  })

  it('has nothing left to do on what a higher role or a Totalum covers', async () => {
    const record = fill('aeternum', { aeternum: { pin: true } })
    expect(step('aeternum', record, { held: ['irae'] })).toEqual({ rank: 3, text: '' })
    expect(step('aeternum', record, { held: ['obluctor'] }).at).toBe('write')
    expect(step('perPrincipii', {}, { held: ['perTotalum'] }).at).toBe('earned') // Verified on its card
    expect(step('aeternum', {}, { held: ['aeternum'] })).toMatchObject({ rank: 2, at: 'earned' }) // also with nothing begun
    expect(step('aeternum', { aeternum: { on: true } }, { held: ['aeternum'] })).toEqual({ rank: 3, text: '' })
    await page(record, '', { held: ['irae'] })
    await panel('Tracked').find('.ov-head button').trigger('click')
    expect(panel('Tracked').find('.ov-item').text()).toContain('Nothing left to do')
  })

  it.each([['stale', { stale: true }], ['missing', { me: null }]])('waits for roles that are %s, where they decide', (_, unread) => {
    const held = { rkFiredrakesstCompany: { on: true, date: '2020-01-01' } }
    const dom = fill('domLegionarii', structuredClone(held))
    expect(step('domLegionarii', dom).at).toBe('write')
    expect(step('domLegionarii', dom, unread)).toEqual({ rank: 1, text: expect.stringMatching(/^Waiting for your Discord roles: /), at: 'r-0' })
    expect(step('domLegionarii', changed(dom, (r) => (r.domLegionarii.r = { ...r.domLegionarii.r, 0: true })), unread).at).toBe('write')
    expect(step('aeternum', fill('aeternum'), unread).at).toBe('write') // asks for no role
    const rank = fill('rkSergeant')
    expect(step('rkSergeant', rank, unread)).toEqual({ rank: 1, text: 'Waiting for your Discord roles', at: undefined })
    // what the member can still do comes before the waiting
    expect(step('rkSergeant', changed(rank, (r) => (r.rkSergeant.rn[WHO] = 'One')), unread).at).toBe('rn-' + WHO)
  })
})

describe('names', () => {
  const sergeant = (rn, pin = true) => changed(fill('rkSergeant'), (r) => Object.assign(r.rkSergeant, { rn: { [WHO]: rn }, pin }))
  const counted = () => card('rkSergeant').find(`[data-at="rn-${WHO}"] .dk-sec-n`).text()

  it('counts a member whose name holds a comma once, as the card and the application do', async () => {
    await page(sergeant(TWO))
    expect(getRoster).toHaveBeenCalledTimes(1) // before any card is open
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[], 'Add a recommendation · 2 of 3'])
    await panel('Tracked').find('.ov-item').trigger('click')
    await flushPromises()
    expect([counted(), here()]).toEqual(['Recommended by 2 / 3', ['rkSergeant', 'rn-' + WHO]])
    const app = docket.engine.app(BY.rkSergeant, memberFinder(ROSTER))
    expect([ALPHA, BETA].map((m) => app.includes(`<@${m.id}>`))).toEqual([true, true])
    expect(app.split('\n').filter((l) => l.startsWith('>   - '))).toHaveLength(2)
    expect(getRoster).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a guest as the third', `${TWO}, A Guest`],
    ['mentions', `<@${ALPHA.id}>, <@${BETA.id}>, <@400000000000000009>`],
    ['a mention with a note', `<@${ALPHA.id}> (4th), @guest, ${BETA.name}`],
    ['three guests', 'One, Two, Three'],
  ])('is ready with %s', async (_, rn) => {
    await page(sergeant(rn))
    expect(names('Ready to submit')).toEqual([BY.rkSergeant.n])
  })

  it('follows the roster when it comes later, and does without one that never comes', async () => {
    let answer
    getRoster.mockReturnValue(new Promise((ok) => (answer = ok)))
    await page(sergeant(TWO))
    answer(ROSTER)
    await flushPromises()
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[], 'Add a recommendation · 2 of 3'])
    w.unmount()
    docket.reset()
    setActivePinia(createPinia())
    useAuth().member = { id: ID, username: 'Test Brother One' }
    getRoster.mockReset().mockRejectedValue(new Error('no roster'))
    await page(sergeant('A Guest, Another Guest, A Third'))
    expect([names('Ready to submit'), getRoster.mock.calls.length]).toEqual([[BY.rkSergeant.n], 1]) // nobody has to be a member
  })

  // Codex, fourth round: a tracker's pair may be one name with a comma too
  it('asks for the roster where a tracker’s team holds a typed name before a comma', async () => {
    await page({ sgtCo5: { team: 'Test Brother A, Test Brother B' } })
    expect(getRoster).toHaveBeenCalledTimes(1)
  })

  it('asks for no roster where no name needs it', async () => {
    await page(sergeant(`<@${ALPHA.id}>, <@${BETA.id}>, <@400000000000000009>`))
    expect(getRoster).not.toHaveBeenCalled()
  })

  it('is not ready any more once one of three is taken out on the card, though the row keeps its tick', async () => {
    await page(sergeant(`<@${ALPHA.id}>, <@${BETA.id}>, A Guest`))
    expect(names('Ready to submit')).toEqual([BY.rkSergeant.n])
    await go('/' + TAB.rkSergeant)
    expect(w.find('.dk-filters').exists()).toBe(false) // no filter bar on a tab of ranks
    await card('rkSergeant').find('.dk-open').trigger('click')
    await flushPromises()
    expect(counted()).toBe('Recommended by 3 / 3')
    await card('rkSergeant').find(`[data-at="rn-${WHO}"] [aria-label="Remove ${ALPHA.name}"]`).trigger('click')
    await flushPromises()
    expect([counted(), docket.record.rkSergeant.r[WHO]]).toEqual(['Recommended by 2 / 3', true])
    await go('')
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[], 'Add a recommendation · 2 of 3'])
    docket.undoLast()
    await flushPromises()
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[BY.rkSergeant.n], 'Ready: write the aspiration'])
  })

  it.each([', ,', ',', ' ,\t, '])('a team of %j is no team', async (team) => {
    const record = changed(fill('aeternum'), (r) => (r.aeternum.team = team))
    expect(step('aeternum', record)).toEqual({ rank: 1, text: 'Name your team members', at: 'team' })
    const only = docketOf({ aeternum: { team } })
    expect([only.rules.status(BY.aeternum), nextStep(BY.aeternum, only).rank]).toEqual(['open', 2])
    await page(record, '/' + TAB.aeternum)
    await card('aeternum').find('.dk-earn input').setValue(true)
    expect(card('aeternum').find('.dk-ask').text()).toContain('Team members') // "Did you forget something?"
    expect(docket.record.aeternum.team).toBe(team) // what is stored stays
  })
})

describe('the search under Ready to submit', () => {
  const P = 'dragonguard'
  // a card its trackers make ready is ready only once they are earned (Codex review 2026-12-19): both ready, the card not
  const both = () => fill('dgEternal', fill('dgTeam1'))
  const at = '/' + TAB[P]

  // Company Dragonguard's tab has five cards and no filter bar: Ready is picked where there is one, and the search keeps it
  const ready = async (record) => (await page(record, '/survivalist'), await show('Ready'), await go(at))

  it('finds a tracker by its name, whole or in part', async () => {
    await ready(both())
    for (const [text, found] of [
      ['Dragonguard Team 1', ['dgTeam1']],
      ['team 1', ['dgTeam1']],
      ['Dragonguard Eternal War', ['dgEternal']],
      ['onguard etern', ['dgEternal']],
      ['dragonguard', ['dgTeam1', 'dgEternal']],
    ]) {
      expect([text, await search(text)]).toEqual([text, found])
      const ids = [...document.querySelectorAll('[id]')].map((e) => e.id)
      expect(ids.length).toBe(new Set(ids).size)
    }
    await search('team 1')
    await w.find('.dk-hit[data-row="dgTeam1"]').trigger('click') // its row opens it, under the row
    await flushPromises()
    expect([cards(), card('dgTeam1').find('[data-at="write"]').exists()]).toEqual([['dgTeam1'], true])
  })

  it.each(['dgTeam1', 'dgEternal'])('finds %s alone where its card is not ready, and not where it is not ready itself', async (k) => {
    await ready(fill(k))
    const other = k === 'dgTeam1' ? 'dgEternal' : 'dgTeam1'
    for (const text of [BY[k].n, 'dragonguard']) expect([text, await search(text)]).toEqual([text, [k]])
    expect(await search(BY[other].n)).toEqual([])
    docket.edit(k, (x) => (x.on = true)) // earned: written, nothing to write any more
    await flushPromises()
    expect(await search(BY[k].n)).toEqual([])
  })

  // Codex review of 10.6, finding 2: a tracker open from the search stands in another card under the other filter; its row and
  // what is shown agree, either way
  it.each([
    ['All', 'Ready'],
    ['Ready', 'All'],
  ])('keeps the row of an open tracker true to what is shown, from %s to %s', async (from, to) => {
    await page(fill('dgTeam1'), at)
    await search('Dragonguard Team 1') // the bar stands while searching
    await show(from)
    await w.find('.dk-hit[data-row="dgTeam1"]').trigger('click')
    await flushPromises()
    expect(w.find('.dk-hit[data-row="dgTeam1"]').attributes('aria-expanded')).toBe('true')
    expect(w.find('.dk-hit-card #card-dgTeam1 .dk-body').exists()).toBe(true) // open, as its tab
    await show(to)
    await flushPromises()
    const rowOpen = w.find('.dk-hit[data-row="dgTeam1"]').attributes('aria-expanded')
    const body = w.find('.dk-hit-card #card-dgTeam1 .dk-body')
    expect([rowOpen, body.exists() ? 'open' : 'none']).toEqual(['false', 'none'])
  })

  // Phase 10.6: under All too a tracker found by its own name stands by itself; found as well as its card, inside that one
  it('finds a tracker under the other filters by its name, and inside its card where both are found by name', async () => {
    await page(both(), at)
    const ours = (list) => list.filter((k) => [P, 'dgTeam1', 'dgEternal'].includes(k)) // other cards name teams too
    expect([ours(await search('team 1')), ours(await search('dragonguard'))]).toEqual([['dgTeam1', P], [P]])
  })
})

// Every card, filled in and then changed in each way that takes something away: one answer everywhere.
describe('all 213 cards say the same in the next step, Tracked, the Overview and the filter', () => {
  const full = {}
  for (const a of ALL) if (!a.legacy) fill(a.k, full)
  for (const a of ALL) (full[a.k] ||= {}).pin = true
  const bare = changed(full, (r) => {
    for (const a of ALL) {
      const x = r[a.k]
      ;['rn', 'pr', 'mb'].forEach((f) => delete x[f])
      a.req?.forEach((_, i) => (x.r = { ...x.r, [i]: true }))
    }
  })
  it.each([
    ['filled in', full, {}, 164],
    ['every row ticked by hand, no names, marks or brothers', bare, {}],
    ['teams of commas', changed(full, (r) => ALL.forEach((a) => r[a.k].team && (r[a.k].team = ', ,'))), {}],
    ['roles not read', full, { me: null }],
    ['some honours held in Discord', full, { held: ['irae', 'proTotalum', 'obluctor', 'dragonguard', 'rkSergeant'], tracked: ['rkSergeant'] }],
  ])('%s', async (_, record, more, count) => {
    await page(record, '', more)
    const next = ALL.map((a) => ({ a, ...nextStep(a, docket) }))
    const keys = next.filter((x) => x.at === 'write').map((x) => x.a.k)
    if (count) expect(keys).toHaveLength(count)
    const all = async (title) => {
      const more = panel(title)?.find('.ov-head button')
      if (more?.exists()) await more.trigger('click')
      return panel(title)
    }
    expect((await all('Ready to submit')) && names('Ready to submit')).toEqual(keys.length ? keys.map((k) => BY[k].n) : undefined)
    const tracked = (await all('Tracked')).findAll('.ov-item').filter((b) => b.find('.ov-do').exists() && b.find('.ov-do').text().startsWith('Ready:'))
    expect(tracked.map((b) => b.find('b').text()).sort()).toEqual(keys.map((k) => BY[k].n).sort())
    // each step that names a place names one that its open card has
    const wrong = []
    for (const { a, at, rank } of next) {
      if (!at || rank === 3) continue
      w.findComponent({ name: 'DocketOverview' }).vm.$emit('goto', a.k, at)
      await flushPromises()
      const [, t, f] = /^in:(\w+):(.+)$/.exec(at) || [] // a field in a tracker inside the card
      if (card(a.k).findAll(t ? `#card-${t} [data-at="${f}"]` : `[data-at="${at}"]`).length < 1 || !card(a.k).element.contains(document.activeElement)) wrong.push([a.k, at])
      await go('')
    }
    expect(wrong).toEqual([])
    await go('/survivalist')
    await show('Ready')
    const under = []
    for (const [id] of CATS) {
      await go('/' + id)
      if (w.find('.dk-filters').exists()) under.push(...cards())
    }
    expect(under.sort()).toEqual(keys.filter((k) => !keys.includes(BY[k].in) && barred(k)).sort())
  }, 120_000)
})

// Final review of 10.2: what the roles said before a conflict, or before an answer without the member, is not what they say now.
describe('roles that may be out of date', () => {
  const record = () => fill('aeternum', { aeternum: { pin: true }, mors: { pin: true } })
  const ROLES = { held: ['aeternum'], tracked: [], me: { name: 'Test Brother One', deathwatch: false } }
  const says = () => [names('Ready to submit'), doing('aeternum').text()]
  const MARK = 'Mark as earned: your Discord roles hold it'
  const WAIT = 'Waiting for your Discord roles: they may hold it already'
  // the server's answer to a save: another device saved first (a change to another card)
  const conflict = async (fails) => {
    const server = { ...JSON.parse(JSON.stringify(docket.record)), mors: { pin: true, note: 'from another device' } }
    putDocketRecord.mockRejectedValueOnce(Object.assign(new Error('conflict'), { status: 409, body: { record: server, version: 3 } }))
    getDocketRecord.mockImplementationOnce(fails)
    docket.edit('punctum', (x) => (x.note = 'mine'))
    await docket.flush()
    await flushPromises()
  }

  it('asks to mark it as earned only while the roles are read; after a conflict it waits, and asks again once they are', async () => {
    await page(record(), '', ROLES)
    expect(says()).toEqual([[], MARK])
    await conflict(async () => Promise.reject(new Error('offline')))
    expect([docket.stale, docket.held, docket.drafts.length]).toEqual([true, ['aeternum'], 1])
    expect(says()).toEqual([[], WAIT])
    await go('/' + TAB.aeternum)
    expect(await show('Ready')).toEqual([])
    const before = [JSON.stringify(docket.record), docket.undo.length, putDocketRecord.mock.calls.length]
    await show('All')
    // they are read again: the same honour, or none
    getDocketRecord.mockResolvedValueOnce({ record: {}, version: 3, ...ROLES })
    await docket.readRoles()
    await go('')
    expect([docket.stale, says()]).toEqual([false, [[], MARK]])
    getDocketRecord.mockResolvedValueOnce({ record: {}, version: 3, ...ROLES, held: [] })
    await docket.readRoles()
    await flushPromises()
    expect(says()).toEqual([[BY.aeternum.n], 'Ready: write the application'])
    expect([JSON.stringify(docket.record), docket.undo.length, putDocketRecord.mock.calls.length]).toEqual(before)
  })

  it('waits after a reload whose answer does not name the member, and says what is left to do first', async () => {
    const r = record()
    await page(r, '', ROLES)
    getDocketRecord.mockResolvedValueOnce({ record: structuredClone({ ...r, aeternum: { ...r.aeternum, team: '' } }), version: 2, held: [], tracked: [], me: null })
    await docket.load()
    await flushPromises()
    expect([docket.stale, docket.held]).toEqual([true, ['aeternum']])
    expect(says()).toEqual([[], 'Name your team members']) // what the member can do
    docket.edit('aeternum', (x) => (x.team = 'Test Brother Two'))
    await flushPromises()
    expect(says()).toEqual([[], WAIT])
    expect(step('aeternum', JSON.parse(JSON.stringify(docket.record)), { held: [], me: {} }).at).toBe('write') // read and empty: nothing held
  })

  it('keeps a waiting draft of the card first, and keeps one account’s roles from the next', async () => {
    await page(record(), '', ROLES)
    expect(step('aeternum', JSON.parse(JSON.stringify(docket.record)), { held: ['aeternum'], stale: true, drafts: [{ changes: { aeternum: {} } }] }).at).toBe('conflict')
    getDocketRecord.mockResolvedValueOnce({ record: record(), version: 1, held: [], tracked: [], me: null })
    useAuth().member = { id: '222222222222222222', username: 'Test Brother Two' }
    await flushPromises()
    expect([docket.owner, docket.stale, docket.held]).toEqual(['222222222222222222', true, []])
    expect(doing('aeternum').text()).toBe('Ready: write the application')
  })
})

// Final review of 10.2: while the roster is on its way a name with a comma may still be one member, not two.
describe('a roster on its way', () => {
  const sergeant = () => fill('aeternum', changed(fill('rkSergeant'), (r) => Object.assign(r.rkSergeant, { rn: { [WHO]: TWO }, pin: true })))
  const counted = () => card('rkSergeant').find(`[data-at="rn-${WHO}"] .dk-sec-n`).text()
  const later = () => {
    let answer, fail
    getRoster.mockReturnValueOnce(new Promise((ok, no) => ((answer = ok), (fail = no))))
    return { answer: async (x) => (answer(x), await flushPromises()), fail: async () => (fail(new Error('no roster')), await flushPromises()) }
  }

  it('is not ready while it comes, other cards are, and Write waits for the same request', async () => {
    HTMLDialogElement.prototype.showModal = vi.fn() // jsdom has no dialogs
    const roster = later()
    await page(sergeant())
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[BY.aeternum.n], 'Waiting for the member list: ' + docket.engine.plain(BY.rkSergeant.req[WHO].t)])
    await panel('Tracked').findAll('.ov-item').find((b) => b.find('b').text() === BY.rkSergeant.n).trigger('click')
    await flushPromises()
    expect(here()).toEqual(['rkSergeant', 'rn-' + WHO])
    await card('rkSergeant').find('[data-at="write"]').trigger('click') // writing what is not ready yet stays possible
    await flushPromises()
    expect([getRoster.mock.calls.length, w.findComponent({ name: 'DocketPost' }).props('texts')]).toEqual([1, []])
    await roster.answer(ROSTER)
    const [text] = w.findComponent({ name: 'DocketPost' }).props('texts')
    expect([counted(), text.split('\n').filter((l) => l.startsWith('>   - ')).length, getRoster.mock.calls.length]).toEqual(['Recommended by 2 / 3', 2, 1])
    await go('')
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[BY.aeternum.n], 'Add a recommendation · 2 of 3'])
  })

  it('does not wait for a roster that does not come, and counts again with a later one', async () => {
    const roster = later()
    await page(sergeant())
    await roster.fail()
    expect(names('Ready to submit')).toEqual([BY.aeternum.n, BY.rkSergeant.n]) // the names as typed
    getRoster.mockResolvedValueOnce(ROSTER)
    await panel('Ready to submit').findAll('.ov-item').find((b) => b.find('b').text() === BY.rkSergeant.n).trigger('click')
    await flushPromises() // the open card asks again
    expect([getRoster.mock.calls.length, counted()]).toEqual([2, 'Recommended by 2 / 3'])
    await go('')
    expect([names('Ready to submit'), doing('rkSergeant').text()]).toEqual([[BY.aeternum.n], 'Add a recommendation · 2 of 3'])
  })
})

// Final review of 10.2: a post asked for while the roster is on its way belongs to the card it was asked on, as long as that card
// stays open; anything else drops it. A post that names nobody does not wait.
describe('Write while the roster is on its way', () => {
  const K = 'iraeSignifer'
  const later = () => {
    let answer, fail
    getRoster.mockReturnValueOnce(new Promise((ok, no) => ((answer = ok), (fail = no))))
    return { answer: async () => (answer(ROSTER), await flushPromises()), fail: async () => (fail(new Error('no roster')), await flushPromises()) }
  }
  const cardOf = (k) => w.findAllComponents({ name: 'DocketCard' }).find((c) => c.props('item').k === k)
  const posts = () => w.findAllComponents({ name: 'DocketCard' }).flatMap((c) => c.emitted('post') ?? [])
  const dialog = () => w.findComponent({ name: 'DocketPost' })
  // Irae Signifer open, Write pressed, the roster still to come
  async function asked(record = fill(K)) {
    const roster = later()
    await page(record, '/' + TAB.irae)
    const before = JSON.stringify(docket.record)
    await card('irae').find('.dk-open').trigger('click')
    await card('irae').findAll('.dk-family button')[1].trigger('click') // Class Iraes: the one under way
    await flushPromises()
    await card(K).find('[data-at="write"]').trigger('click')
    await flushPromises()
    expect([posts(), getRoster.mock.calls.length]).toEqual([[], 1])
    return { roster, before }
  }
  const nothing = async (before) => {
    expect([posts(), dialog().props('title'), getRoster.mock.calls.length]).toEqual([[], '', 1])
    expect([JSON.stringify(docket.record), docket.undo, putDocketRecord.mock.calls]).toEqual([before, [], []])
  }
  beforeEach(() => (HTMLDialogElement.prototype.showModal = vi.fn()))

  it('writes the post of the card it was asked on, once the roster is there', async () => {
    const { roster, before } = await asked()
    await roster.answer()
    expect([dialog().props('title'), dialog().props('texts')]).toEqual([`Post · ${BY[K].n}`, [docket.engine.app(BY[K], docket.find)]])
    expect(dialog().props('texts')[0]).toContain('Signifer')
    expect([JSON.stringify(docket.record), docket.undo, putDocketRecord.mock.calls, getRoster.mock.calls.length]).toEqual([before, [], [], 1])
  })

  it.each([
    ['another class picked', async () => card(K).findAll('.dk-cls button').find((b) => b.text().startsWith('Heavy')).trigger('click')],
    ['the card closed', async () => card(K).find('.dk-open').trigger('click')],
    ['the card closed and opened again', async () => {
      await card(K).find('.dk-open').trigger('click')
      await card('irae').find('.dk-open').trigger('click')
      await card('irae').findAll('.dk-family button')[1].trigger('click')
    }],
    ['another card opened', async () => card('numquam').find('.dk-open').trigger('click')],
    ['the page left', async () => go('')],
  ])('drops it with %s', async (_, act) => {
    const { roster, before } = await asked()
    await act()
    await flushPromises()
    await roster.answer()
    await nothing(before)
  })

  it('drops it when another account signs in', async () => {
    const { roster } = await asked()
    getDocketRecord.mockResolvedValueOnce({ record: {}, version: 1, held: [], tracked: [], me: { name: 'Test Brother Two' } })
    useAuth().member = { id: '222222222222222222', username: 'Test Brother Two' }
    await flushPromises()
    await roster.answer()
    expect([posts(), dialog().props('title')]).toEqual([[], ''])
  })

  // Codex, 2026-12-30: the window stands beside the gate, and showed one member's text on after the page had shut
  it.each([
    ['the sign-out', () => useAuth().signOut(), 'signin'],
    ['another account', () => {
      getDocketRecord.mockResolvedValueOnce({ record: {}, version: 1, held: [], tracked: [], me: { name: 'Test Brother Two' } })
      useAuth().member = { id: '222222222222222222', username: 'Test Brother Two' }
    }, 'ready'],
    ['a save refused', async () => {
      putDocketRecord.mockRejectedValueOnce(Object.assign(new Error('no'), { status: 403 }))
      docket.edit('mors', (x) => (x.pin = true))
      await docket.flush()
    }, 'denied'],
  ])('shuts the post window and drops its text with %s', async (_, act, status) => {
    HTMLDialogElement.prototype.close = vi.fn()
    const { roster } = await asked()
    await roster.answer()
    expect(dialog().props('texts')).toHaveLength(1)
    docket.edit('mors', (x) => (x.note = 'a'))
    await flushPromises()
    expect(dialog().props('texts')).toHaveLength(1) // an ordinary change leaves it open
    await act()
    await flushPromises()
    expect([docket.status, dialog().props('title'), dialog().props('texts'), dialog().text()]).toEqual([status, '', [], expect.not.stringContaining(BY[K].n)])
  })

  it('opens one dialog for several presses', async () => {
    const { roster } = await asked()
    await card(K).find('[data-at="write"]').trigger('click')
    await card(K).find('[data-at="write"]').trigger('click')
    await roster.answer()
    expect([posts().length, dialog().props('title'), getRoster.mock.calls.length]).toEqual([1, `Post · ${BY[K].n}`, 1])
  })

  it('writes it with the names as typed when the roster fails', async () => {
    const { roster } = await asked()
    await roster.fail()
    expect([posts().length, dialog().props('title'), dialog().props('texts')]).toEqual([1, `Post · ${BY[K].n}`, [docket.engine.app(BY[K], docket.find)]])
  })

  // the same card, another Build class: the post would be another's (Peritus Comperio)
  const PICKS = {
    perComperio: {
      record: () => ({ ...fill('perComperio', { perPrincipii: { on: true } }), perPrincipii: { on: true } }),
      open: () => card('perComperio').find('.dk-open').trigger('click'),
      pick: (c) => card('perComperio').find('[data-at="cls"]').setValue(c),
      first: 'Heavy',
      other: 'Sniper',
    },
  }
  it.each([
    ['perComperio', []],
    ['perComperio', ['other']],
    ['perComperio', ['other', 'first']],
  ])('%s, picked meanwhile: %j', async (k, picks) => {
    const { record, open, pick, ...names } = PICKS[k]
    const roster = later()
    await page(record(), '/' + TAB[k])
    await open()
    await flushPromises()
    expect(docket.record[k].cls ?? names.first).toBe(names.first)
    const want = docket.engine.app(BY[k], docket.find)
    const undo = docket.undo.length
    await card(k).find('[data-at="write"]').trigger('click')
    await flushPromises()
    for (const p of picks) await pick(names[p])
    await flushPromises()
    await roster.answer()
    if (picks.length) expect([posts(), dialog().props('title')]).toEqual([[], ''])
    else expect([cardOf(k).emitted('post').length, dialog().props('texts')]).toEqual([1, [want]]) // an inner card's goes on through its outer one
    // the picks themselves stay as they were made, each one Undo
    expect([docket.record[k].cls ?? names.first, docket.undo.length - undo, getRoster.mock.calls.length]).toEqual([names[picks.at(-1) ?? 'first'], picks.length, 1])
  })

  it('does not wait with a post that names nobody: Promethean Totalum', async () => {
    const seven = Object.fromEntries(ALL.filter((a) => /^pro(?!Totalum)/.test(a.k)).map((a) => [a.k, { on: true }]))
    const roster = later() // asked for by the Sergeant's names, a comma in them
    await page({ ...seven, ...changed(fill('rkSergeant'), (r) => (r.rkSergeant.rn = { [WHO]: TWO })) }, '/' + TAB.proTotalum)
    expect(docket.rosterLoading).toBe(true)
    await card('proTotalum').find('.dk-open').trigger('click')
    await card('proTotalum').find('[data-at="write"]').trigger('click')
    await flushPromises()
    expect([dialog().props('title'), getRoster.mock.calls.length]).toEqual([`Application · ${BY.proTotalum.n}`, 1])
    await roster.answer()
    expect(posts()).toHaveLength(1)
    expect(cardOf('proTotalum').emitted('post')).toHaveLength(1)
  })
})
