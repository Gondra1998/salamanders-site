// @vitest-environment jsdom
// The page's way from the Overview to a card's field, with the real router and cards.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter, createWebHistory } from 'vue-router'

vi.mock('../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(async () => ({})),
  putDocketRecord: vi.fn(async (_t, _r, v) => ({ version: v + 1 })),
  getDocketEarned: vi.fn(),
  getRoster: vi.fn(async () => null),
}))
vi.mock('../lib/discordAuth', async (real) => ({ ...(await real()), getAccessToken: () => 'invented' }))
import { getDocketRecord, putDocketRecord } from '../lib/buildsApi'
import { CATS, FOE, MISSIONS } from '../lib/docket/catalogue'
import { missingLinks } from '../lib/docket/next'
import { ALL, BY, msOf } from '../lib/docket/rules'
import { useArchive } from '../stores/archive'
import { useAuth } from '../stores/auth'
import { SAVE_DELAY_MS, useDocket } from '../stores/docket'
import Docket from './Docket.vue'

// Invented ids and records only.
const ID = '111111111111111111'
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000'
const reports = BY.rkBattleBrother.req.findIndex((x) => x.links)
let docket, w, router
async function page(record, hash = '', history = createMemoryHistory()) {
  getDocketRecord.mockResolvedValue({ record: { _me: { applicant: `<@${ID}>`, dw: false }, ...record }, version: 2, held: [], tracked: [], me: { name: 'Test Brother One', deathwatch: false } })
  router = createRouter({ history, routes: [{ path: '/docket/:tab?', name: 'docket', component: Docket }, { path: '/:rest(.*)', component: { template: '<i/>' } }] })
  await router.push('/docket' + hash)
  w = mount(Docket, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  docket = useDocket()
}
const follow = async (k) => {
  await w.findAll('.ov-item').find((b) => b.find('b').text() === BY[k].n).trigger('click')
  await flushPromises()
}
const here = () => document.activeElement.dataset.at ?? document.activeElement.closest('[data-at]')?.dataset.at

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  useAuth().member = { id: ID, username: 'Test Brother One' }
  useArchive().status = 'unavailable' // the cards' posts are not asked for here
  putDocketRecord.mockClear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
})
afterEach(() => {
  w.unmount()
  delete Element.prototype.scrollIntoView
})

// Phase 8.1: the filter goes by what the member did, and looking changes nothing.
describe('the filters', () => {
  const me = { _me: { applicant: `<@${ID}>`, dw: false, co: 'co3', coSince: '2025-01-01' } }
  // the search shows rows, one per card
  const names = () => (w.find('.dk-results').exists() ? w.findAll('.dk-hit').map((b) => b.attributes('data-row')) : w.findAll('.dk-main .dk-card').map((c) => c.attributes('id').slice(5)))
  const show = async (label) => {
    const b = w.findAll('.dk-filters button').find((x) => x.text().startsWith(label))
    await b.trigger('click')
    expect(b.attributes('aria-pressed')).toBe('true')
    return names()
  }
  it('shows an untouched card under Open, whatever a rank meets on it, and a begun one under In progress', async () => {
    await page({ ...me, rkSergeant: { on: true, date: '2025-01-01' }, irae: { on: true }, perSignifer: { rl: { 2: 'pending' } }, proSignifer: { on: true }, proLegionarii: { on: true } })
    const before = JSON.stringify(docket.record)
    await router.push('/docket/' + CATS.find((c) => c[2].some((s) => s[2].some((a) => a.k === 'crux')))[0])
    await flushPromises()
    expect(docket.rules.prog(BY.crux)).toBeGreaterThan(0)
    expect(w.find('.dk-filters').exists()).toBe(false) // one card: no filter bar
    await w.find('.dk-search').setValue('crux terminatus')
    expect(await show('Open')).toContain('crux')
    expect(await show('In progress')).not.toContain('crux')
    await w.find('.dk-search').setValue('')
    const all = []
    for (const [id] of CATS) {
      await router.push('/docket/' + id)
      await flushPromises()
      if (w.find('.dk-filters').exists()) all.push(...(await show('In progress')))
    }
    expect(all).toEqual(['perSignifer'])
    await w.find('.dk-search').setValue('signifer')
    expect(names()).toEqual(['perSignifer'])
    expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
  })
  it('finds a begun class and a begun tracker by the card that holds them', async () => {
    await page({ ...me, iraeSignifer: { m: { 0: true } }, dgTeam1: { byCls: { 'Team 2': { m: { 0: true } } } } })
    await w.find('.dk-search').setValue('dra')
    expect(await show('In progress')).toEqual(['irae', 'dragonguard'])
    expect(await show('Open')).toContain('dragonguard') // itself untouched
  })
})

describe('from the Overview to the field', () => {
  it('only reads and moves: no save, no Undo, the record as it was', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await page({
      rkCompanyAncient: { pin: true, rs: { 6: '2' } },
      rkBattleBrother: { pin: true, ll: { [reports]: [1, 2, 3, 4, 5, 6, 7].map((n) => LINK + n).concat('pending') } },
      dgTeam1: { pin: true, m: { 0: true } },
    })
    const before = JSON.stringify(docket.record)
    for (const [k, at] of [['rkCompanyAncient', 'r-6'], ['rkBattleBrother', `ll-${reports}-7`], ['dgTeam1', 'l-1']]) { // a team inside Company Dragonguard: its report ticks (Codex 2026-12-25)
      await follow(k)
      expect([k, here()]).toEqual([k, at])
      expect(document.activeElement.closest('.dk-card').id).toBe('card-' + k)
      expect(document.activeElement.classList.contains('dk-here')).toBe(true)
      await router.push('/docket')
      await flushPromises()
    }
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 3)
    expect(JSON.stringify(docket.record)).toBe(before)
    expect([docket.undo, docket.drafts, docket.save]).toEqual([[], [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  // Codex review 2026-12-19: a report the card lists, missing in a tracker inside it, opens that tracker at its field
  it('leads Company Dragonguard to the post link of the team that lacks one', async () => {
    const all = (f) => Object.fromEntries(MISSIONS.map((_, i) => [i, f(i)]))
    const team = (n) => ({ on: true, m: all(() => true), l: all((i) => LINK + n + '-' + i), r: { 0: true }, rl: { 0: LINK + 's' + n }, post: LINK + n, team: 'Test Brother Two, Test Brother Three' })
    await page({
      irae: { on: true },
      mors: { on: true },
      dragonguard: { pin: true, r: { 8: true, 10: true }, rl: { 8: LINK + 8 } },
      dgTeam1: team(1),
      dgTeam2: { ...team(2), post: '' },
      dgTeam3: team(3),
      dgEternal: { on: true, ll: { 0: Array.from({ length: 10 }, (_, j) => LINK + 'e' + j) }, post: LINK + 'e', team: 'Test Brother Two, Test Brother Three' },
    })
    const before = JSON.stringify(docket.record)
    await follow('dragonguard')
    expect([here(), document.activeElement.closest('.dk-card').id]).toEqual(['post', 'card-dgTeam2'])
    expect(JSON.stringify(docket.record)).toBe(before)
  })

  // Review of phase 7: the mark taken back, the report still there
  it.each(['obluctor', 'dracoPrimus', 'art3'].flatMap((k) => [[k, 0, 'Chaos'], [k, 1, 'Tyranid']]))('leads %s #%i to With proctor on the operation, and saves nothing', async (k, i, foe) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const op = MISSIONS.findIndex(([n]) => FOE[n] === foe)
    const entry = { pin: true, m: { [op]: true }, rl: { [i]: LINK } }
    await page({ [k]: structuredClone(entry) })
    expect(BY[k].req[i].proctor).toBe(foe)
    await follow(k)
    const el = document.activeElement
    expect([el.dataset.at, el.tagName, el.disabled, el.ariaDisabled ?? null]).toEqual(['pr-' + op, 'BUTTON', false, null])
    expect(el.getAttribute('aria-label')).toBe(`${MISSIONS[op][0]}: witnessed by a proctor`)
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 3)
    expect([docket.record[k], docket.undo, docket.save]).toEqual([entry, [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
    // it is the one thing the row waited for; Undo brings the step back
    el.click()
    expect(docket.rules.rOn(BY[k], i)).toBe(true)
    expect(docket.record[k]).toEqual({ ...entry, pr: { [op]: true } })
    docket.undoLast()
    expect(docket.record[k]).toEqual(entry)
    vi.useRealTimers()
  })

  it('offers the shared mission over a report of spaces, and leaves the spaces where they are', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await page({ irae: { pin: true, l: { 0: '   ' } }, numquam: { pin: true } })
    const before = JSON.stringify(docket.record)
    expect(w.find('.ov-plan-head').text()).toContain('Inferno')
    await follow('irae')
    expect(here()).toBe('l-0') // its report: every card is in the new design
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 3)
    expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  // Phase 8.3
  it('leads to the Build class of Peritus Comperio, and saves nothing', async () => {
    const { ms } = BY.perComperio
    const entry = { pin: true, m: Object.fromEntries(ms.map((i) => [i, true])), l: Object.fromEntries(ms.map((i) => [i, LINK + (30 + i)])), r: { 0: true } } // a report each (Codex 01)
    await page({ perComperio: entry, perPrincipii: { on: true } })
    const before = JSON.stringify(docket.record)
    await follow('perComperio')
    expect([document.activeElement.tagName, here()]).toEqual(['SELECT', 'cls'])
    await docket.flush()
    expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
  })

  it('goes on from an unfinished report of a proctor to With proctor', async () => {
    await page({ dracoPrimus: { pin: true, m: { 3: true }, rl: { 0: 'https://' } } })
    await follow('dracoPrimus')
    expect([here(), document.activeElement.tagName, document.activeElement.value]).toEqual(['rl-0', 'INPUT', 'https://'])
    document.activeElement.value = LINK
    document.activeElement.dispatchEvent(new Event('change'))
    await router.push('/docket')
    await flushPromises()
    await follow('dracoPrimus')
    expect(here()).toBe('pr-3')
    expect(docket.record.dracoPrimus).toEqual({ pin: true, m: { 3: true }, rl: { 0: LINK } })
  })

  it('opens the folded list of reports, and the field of a link behind its button', async () => {
    await page({ rkBattleBrother: { pin: true, ll: { [reports]: ['pending'] } }, numquam: { pin: true, l: { 2: 'pending' } } })
    await follow('rkBattleBrother')
    expect(document.activeElement.value).toBe('pending')
    expect(document.activeElement.closest('details').open).toBe(true)
    await router.push('/docket')
    await flushPromises()
    await follow('numquam')
    expect([here(), document.activeElement.tagName, document.activeElement.value]).toEqual(['l-2', 'INPUT', 'pending'])
  })

  // Codex 15 (2026-12-29): a report in doubt links to its field (#card.field)
  it('opens the field a link names after its card', async () => {
    const i = msOf(BY.irae)[1]
    await page({ irae: { l: { [i]: LINK + '1' } } }, '#irae.l-' + i)
    expect(w.find('#card-irae').classes()).toContain('is-unfolded')
    expect(here()).toBe('l-' + i)
  })

  it('opens Company Dragonguard for its trackers, from a link too', async () => {
    await page({}, '#dgEternal')
    expect(w.find('#card-dragonguard').classes()).toContain('is-unfolded')
    expect(w.find('#card-dgEternal').classes()).toContain('is-unfolded')
    expect(document.activeElement.dataset.tabBtn).toBe('dgEternal') // its head row: the tracker has no head of its own
  })

  it('leads to the notice while a draft waits, and to the card when the field is not there', async () => {
    await page({ numquam: { pin: true } })
    docket.drafts = [{ conflict: true, changes: { numquam: { mine: { note: 'x' } } } }]
    await flushPromises()
    await follow('numquam')
    expect(document.activeElement.classList.contains('dk-conflict')).toBe(true)
    expect(router.currentRoute.value.params.tab).toBeFalsy()
    docket.dropDraft()
    await flushPromises()
    w.findComponent({ name: 'DocketOverview' }).vm.$emit('goto', 'numquam', 'r-99')
    await flushPromises()
    expect(document.activeElement.classList.contains('dk-open')).toBe(true)
    expect(document.activeElement.closest('.dk-card').id).toBe('card-numquam')
  })
})

// A jump to a row of a group met in full lands on it: in the new design (user, 2026-12-25) the Requirements panel folds nothing.
it('leads a jump to a row of a group met in full', async () => {
  const i = BY.perComperio.req.findIndex((x) => x.sec && !x.a)
  await page({ perTotalum: { on: true }, perComperio: { r: { [i]: true } } })
  w.findComponent({ name: 'DocketOverview' }).vm.$emit('goto', 'perComperio', 'r-' + i)
  await flushPromises()
  expect(here()).toBe('r-' + i)
})

// Codex review of phase 9: a change can take its card out of the filtered list, and the focus went to the top of the page.
describe('the focus where a change takes its card out of the filtered list', () => {
  const K = 'domLegionarii'
  const TAB = CATS.find((c) => c[2].some((s) => s[2].some((a) => a.k === K)))[0]
  const button = (label) => w.findAll('.dk-filters button').find((x) => x.text().startsWith(label))
  const on = () => w.findAll('.dk-filters button').filter((b) => b.attributes('aria-pressed') === 'true').map((b) => b.text())
  const card = () => w.find('#card-' + K)
  const start = async (record, label, search = '') => {
    await page(JSON.parse(JSON.stringify(record)))
    await router.push('/docket/' + TAB)
    await flushPromises()
    if (search) await w.find('input[type="search"]').setValue(search)
    await button(label).trigger('click')
    // in the search its row opens it, under the row
    await (search ? w.find(`.dk-hit[data-row="${K}"]`) : card().find('.dk-open')).trigger('click')
    await flushPromises()
    putDocketRecord.mockClear()
  }
  // a field opened and left by key: leaving it with another text sends its change, as in a browser
  const field = async (text) => {
    await card().find('[data-at="l-0"] .dk-rl-btn').trigger('click')
    const input = card().find('[data-at="l-0"] input')
    const had = input.element.value
    input.element.value = text
    input.element.addEventListener('blur', () => input.element.value !== had && input.trigger('change'), { once: true })
    return input
  }
  const BEGUN = { [K]: { l: { 0: 'pending' } } }

  it.each([
    ['Open', 'Enter', {}, 'pending', ''],
    ['Open', 'Tab', {}, LINK, ''],
    ['Open', 'Enter', {}, 'pending', 'dominus'],
    ['In progress', 'Enter', BEGUN, '', ''],
    ['In progress', 'Tab', BEGUN, '', 'dominus'],
  ])('goes to the filter %s after %s', async (label, key, record, text, search) => {
    await start(record, label, search)
    const path = router.currentRoute.value.fullPath
    const input = await field(text)
    await input.trigger('keydown', { key })
    await flushPromises()
    expect(card().exists()).toBe(false)
    expect(document.activeElement).toBe(button(label).element)
    expect([on(), w.find('input[type="search"]').element.value, router.currentRoute.value.fullPath]).toEqual([[label], search, path])
    expect(docket.undo).toHaveLength(1)
    await docket.flush()
    expect(putDocketRecord).toHaveBeenCalledTimes(1)
  })

  it('goes there after Shift+Tab as well', async () => {
    await start({}, 'Open')
    const input = await field('pending')
    await input.trigger('keydown', { key: 'Tab', shiftKey: true })
    card().find('[data-at="m-0"]').element.focus() // where Shift+Tab leads
    await flushPromises()
    expect(document.activeElement).toBe(button('Open').element)
  })

  it('goes there after a tick by key as well', async () => {
    await start({}, 'Open')
    // an operation takes no key in the new design (its report ticks it): the Earned box by key
    const tick = card().find('.dk-earn input')
    tick.element.focus()
    await tick.trigger('keydown', { key: ' ' })
    await tick.setValue(true)
    await flushPromises()
    expect([card().exists(), document.activeElement === button('Open').element]).toEqual([false, true])
  })

  // Alt and the left arrow, pressed on a card: the filter goes with its tab
  it('leaves a page without filters alone', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await start({}, 'Open')
    const tick = card().find('[data-at="m-0"]')
    tick.element.focus()
    await tick.trigger('keydown', { key: 'ArrowLeft', altKey: true })
    await router.push('/docket')
    await flushPromises()
    expect([w.find('.dk-filters').exists(), w.find('.ov-panel').exists(), document.activeElement]).toEqual([false, true, document.body])
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('stays on the row while the card stays', async () => {
    await start({}, 'All')
    await (await field('pending')).trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect([here(), document.activeElement.textContent.trim()]).toEqual(['l-0', 'Continue report'])
  })

  it('stays on the row with Escape, which keeps the card in the list', async () => {
    await start({}, 'Open')
    const input = await field('pending')
    await input.trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect([here(), docket.undo.length]).toEqual(['l-0', 0])
  })

  it.each(['.dk-main', '.dk-top', 'body'])('leaves the focus to a click: %s', async (at) => {
    await start({}, 'Open')
    const input = await field('pending')
    await input.trigger('keydown', { key: 'g' })
    document.querySelector(at).dispatchEvent(new Event('pointerdown', { bubbles: true }))
    input.element.blur()
    await flushPromises()
    expect([card().exists(), document.activeElement]).toEqual([false, document.body])
  })
})

// Phase 10.1: a card opened from the mission plan has its own entry in the history; Back shows the plan as it was left.
describe('back to the mission plan', () => {
  const TAB = (k) => CATS.find((c) => c[2].some((s) => s[2].some((a) => a.k === k)))[0]
  const head = () => w.find('.ov-plan-head')
  const plan = (k) => w.find(`.ov-plan-body [data-k="${k}"]`)
  async function open(k) {
    if (head().attributes('aria-expanded') === 'false') await head().trigger('click')
    await plan(k).trigger('click')
    await flushPromises()
  }
  const back = async () => (router.back(), await flushPromises())

  it('goes back to the plan, the focus on the card left, for one card after another, and changes nothing', async () => {
    const keys = ['irae', 'aeternum', 'punctum', 'domLegionarii', 'art3'] // all of them want operation 0
    await page(Object.fromEntries(keys.map((k) => [k, { pin: true }])))
    const before = JSON.stringify(docket.record)
    expect(head().text()).toContain(MISSIONS[0][0]) // operation 0
    await w.findAll('.ov-panel button').find((b) => b.text().startsWith('Show all')).trigger('click')
    await head().trigger('click')
    const needs = w.find('.ov-needs button')
    await needs.trigger('click')
    for (const k of keys) {
      await open(k)
      expect([router.currentRoute.value.params.tab, here()]).toEqual([TAB(k), 'l-0']) // the report: every card is in the new design
      await back()
      expect(router.currentRoute.value.params.tab).toBe(undefined)
      expect(document.activeElement).toBe(plan(k).element)
      expect(document.activeElement.classList.contains('dk-here')).toBe(true)
      expect(head().attributes('aria-expanded')).toBe('true')
      expect(w.findAll('.ov-panel button').some((b) => b.text() === 'Show less')).toBe(true)
      expect(w.find('.ov-needs button').attributes('aria-expanded')).toBe('true')
    }
    await docket.flush()
    expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
    expect(putDocketRecord).not.toHaveBeenCalled()
  })

  it('shows the plan as it is now: the plan where the card left it, Tracked where the plan is gone', async () => {
    await page({ irae: { pin: true }, numquam: { pin: true }, aeternum: { pin: true } })
    await open('irae')
    // the plan leads to the operation's report, open (the new design: the whole report does operation 0)
    const input = w.find('#card-irae [data-at="l-0"] input')
    await input.setValue(LINK)
    await input.trigger('change')
    await back()
    expect(plan('irae').exists()).toBe(false)
    expect(document.activeElement).toBe(head().element)
    expect(w.findAll('.ov-plan-body [data-k]').map((b) => b.attributes('data-k'))).toEqual(['numquam', 'aeternum'])
    w.unmount()
    await page({ irae: { pin: true }, numquam: { pin: true } })
    await open('numquam')
    await w.find('#card-numquam .dk-pin').trigger('click') // not tracked any more
    await back()
    expect(head().exists()).toBe(false)
    expect(document.activeElement).toBe(w.findAll('.ov-panel').find((p) => p.find('h3').text().startsWith('Tracked')).element)
  })

  it('shows the plan again by the Overview tab, once; a way from elsewhere takes no entry of its own', async () => {
    await page({ irae: { pin: true }, numquam: { pin: true } })
    const push = vi.spyOn(router, 'push')
    await open('numquam')
    expect(push).toHaveBeenCalledTimes(1)
    const overview = w.findAll('.dk-top button').find((b) => b.text() === 'Overview')
    await overview.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(plan('numquam').element)
    await router.replace('/docket/guide')
    await router.replace('/docket')
    await flushPromises()
    expect(head().attributes('aria-expanded')).toBe('false') // as any visit
    await w.findAll('.ov-item').find((b) => b.find('b').text() === BY.irae.n).trigger('click') // a row of Tracked
    await flushPromises()
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('gives back the entry by the Overview tab, so that Back leaves the Docket in one step, also after three rounds (browser history)', async () => {
    await page({ irae: { pin: true }, numquam: { pin: true } }, '', createWebHistory())
    await router.push('/before') // the first navigation took no entry of its own
    await router.push('/docket')
    await flushPromises()
    const top = () => w.findAll('.dk-top button').find((b) => b.text() === 'Overview')
    const popped = () => new Promise((r) => addEventListener('popstate', r, { once: true }))
    for (const k of ['irae', 'numquam', 'irae']) {
      await open(k)
      expect(router.currentRoute.value.params.tab).toBe(TAB(k))
      const back = popped()
      await top().trigger('click')
      await back
      await flushPromises()
      expect([router.currentRoute.value.fullPath, document.activeElement]).toEqual(['/docket', plan(k).element])
    }
    // a change of tab only, as before: no entry, and the Overview tab then takes none either
    await w.findAll('.dk-top button').find((b) => b.text() === 'Guide').trigger('click')
    await flushPromises()
    await top().trigger('click')
    await flushPromises()
    const back = popped()
    router.back()
    await back
    await flushPromises()
    expect(router.currentRoute.value.fullPath).toBe('/before')
    expect(putDocketRecord).not.toHaveBeenCalled()
    expect(docket.undo).toEqual([])
  })

  it('takes away a search that would hide the plan it comes back to, and leaves a search alone elsewhere', async () => {
    await page({ irae: { pin: true }, numquam: { pin: true } })
    await open('irae')
    await w.find('.dk-search').setValue('signifer')
    expect(w.find('.ov-plan').exists()).toBe(false)
    await back()
    expect([w.find('.dk-search').element.value, document.activeElement]).toEqual(['', plan('irae').element])
    // no card from the plan: a search stays as it always did
    await router.push('/docket/' + TAB('irae'))
    await w.find('.dk-search').setValue('signifer')
    await back()
    expect([w.find('.dk-search').element.value, w.find('.ov-plan').exists()]).toEqual(['signifer', false])
  })

  it('forgets the plan when the account changes or signs out', async () => {
    await page({ irae: { pin: true }, numquam: { pin: true } })
    const auth = useAuth()
    const me = auth.member
    for (const other of [{ id: '111111111111111112', username: 'Test Brother Two' }, null]) {
      await open('irae')
      auth.member = other
      await flushPromises()
      auth.member = me
      await flushPromises()
      await router.replace('/docket')
      await flushPromises()
      expect(head().attributes('aria-expanded')).toBe('false')
    }
  })
})

// Phase 10.3: the missing links one after another, from the Overview's list, without going back to it.
describe('the missing links one after another', () => {
  const B = BY.rkBattleBrother.req.findIndex((x) => (x.t || x).includes('Completed at least 8'))
  const POSTS = ['irae', 'aeternum', 'punctum', 'iraeLegionarii', 'mors', 'obsidio', 'ultrix', 'crux', 'libWarp', 'dgTeam1']
  // twelve cards: three operations without a report (one begun), a grouped row with two gaps, ten granted posts (Dragonguard, a class)
  const RECORD = {
    numquam: { m: { 0: true, 1: true, 2: true }, l: { 1: 'pending' } },
    rkBattleBrother: { r: { [B]: true }, ll: { [B]: Array.from({ length: 8 }, (_, i) => (i === 2 || i === 5 ? '' : LINK + i)) } },
    ...Object.fromEntries(POSTS.map((k) => [k, { on: true }])),
  }
  const all = () => ALL.flatMap((a) => missingLinks(a, docket, true).map((x) => `${a.k} ${x.at}`))
  const box = () => w.findAll('.ov-panel').find((p) => p.find('h3').text() === 'Missing links')
  const bar = () => w.find('.dk-next')
  // as a click does: the focus leaves the field first
  async function press(label) {
    const b = bar().findAll('button').find((x) => x.text() === label)
    b.element.focus()
    await flushPromises()
    await b.trigger('click')
    await flushPromises()
  }
  const where = () => `${document.activeElement.closest('.dk-card')?.id.slice(5)} ${here()}`
  async function start(n = 0) {
    if (n >= 8) await box().find('.ov-head button').trigger('click')
    await box().findAll('.ov-item')[n].trigger('click')
    await flushPromises()
  }
  async function fill(text = LINK + 'x') {
    expect(document.activeElement.tagName).toBe('INPUT')
    document.activeElement.value = text
    document.activeElement.dispatchEvent(new Event('change'))
    await flushPromises()
  }

  it('goes through twelve cards to the last link without the Overview, then says so; Undo brings the last one back', async () => {
    await page(structuredClone(RECORD))
    const first = all()
    expect([first.length, new Set(first.map((x) => x.split(' ')[0])).size]).toEqual([15, 12])
    await start()
    const seen = []
    for (let n = 0; n < 30 && !bar().text().includes('All links are in.'); n++) {
      expect(router.currentRoute.value.params.tab).not.toBe(undefined) // never the Overview in between
      seen.push(where())
      await fill(LINK + n)
      await press('Next missing link')
    }
    // the grouped row twice, at both its gaps
    expect(seen).toEqual(first)
    expect(first.slice(-2)).toEqual([`rkBattleBrother ll-${B}-2`, `rkBattleBrother ll-${B}-5`])
    expect([all(), document.activeElement.textContent]).toEqual([[], 'Overview'])
    // Undo of the last link: the last missing one, shown again, as often as asked, and never left for itself
    docket.undoLast()
    await flushPromises()
    await press('Next missing link')
    expect([where(), bar().find('[role="status"]').text()]).toEqual([`rkBattleBrother ll-${B}-5`, 'This is the last missing link.'])
    await press('Next missing link')
    expect(where()).toBe(`rkBattleBrother ll-${B}-5`)
    await fill()
    await press('Next missing link')
    expect(bar().text()).toContain('All links are in.')
    await press('Overview')
    expect([router.currentRoute.value.params.tab, bar().exists(), box().text()]).toEqual([undefined, false, expect.stringContaining('Every ticked item has its link.')])
  })

  it('reaches every one from a later card, skips a begun report and keeps it, and changes nothing by going', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await page(structuredClone(RECORD))
    const before = JSON.stringify(docket.record)
    const first = all()
    await start(9) // under Show all
    const seen = [where()]
    for (let n = 1; n < first.length; n++) {
      await press('Next missing link')
      seen.push(where())
    }
    expect(seen.toSorted()).toEqual(first.toSorted())
    expect(seen.indexOf('numquam l-1')).toBeGreaterThan(seen.indexOf('numquam l-0'))
    await press('Next missing link')
    expect(where()).toBe(seen[0]) // round again, from where it began
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 3)
    expect([JSON.stringify(docket.record), docket.undo, docket.save]).toEqual([before, [], 'saved'])
    expect(docket.record.numquam.l[1]).toBe('pending')
    expect(putDocketRecord).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('brings a skipped report back last, and stops at it', async () => {
    await page({ numquam: { m: { 1: true }, l: { 1: 'pending' } }, rkScout: { on: true } })
    await start()
    expect([where(), document.activeElement.value]).toEqual(['numquam l-1', 'pending'])
    await press('Next missing link') // skipped
    expect(where()).toBe('rkScout post')
    await fill()
    await press('Next missing link')
    expect(where()).toBe('numquam l-1')
    await press('Next missing link')
    expect([where(), document.activeElement.value, bar().text()]).toEqual(['numquam l-1', 'pending', expect.stringContaining('This is the last missing link.')])
  })

  // Review of 10.3, 1: every report field a row still misses
  // Phase 10.5: Storm Proven's reports are those of its operations
  // a row of a company's own stands only under its tab: the way there picks that tab, whichever is shown (Codex 20, 2026-12-28)
  it("leads into a company's row under its own tab, after another tab was picked", async () => {
    await page({ _me: { applicant: `<@${ID}>`, dw: false, co: 'co1' }, rkCompanyChampion: { r: { 17: true, 18: true } } })
    await start()
    expect(where()).toBe('rkCompanyChampion rl-17')
    await w.find('#card-rkCompanyChampion [data-co-tab="5"]').trigger('click')
    await flushPromises()
    expect(w.find('#card-rkCompanyChampion [data-at="rl-18"]').exists()).toBe(false)
    await press('Next missing link')
    expect(where()).toBe('rkCompanyChampion rl-18')
    expect(w.find('#card-rkCompanyChampion [data-co-tab="1"]').attributes('aria-pressed')).toBe('true')
  })

  it('goes through the four operations of Storm Proven, and through a begun report and the empty ones after it', async () => {
    await page({ stormProven: { m: { 0: true, 1: true, 4: true, 9: true } } })
    await start()
    const seen = []
    for (let n = 0; n < 8 && !bar().text().includes('All links are in.'); n++) {
      seen.push(where())
      await fill(LINK + n)
      await press('Next missing link')
    }
    expect(seen).toEqual(['stormProven l-0', 'stormProven l-1', 'stormProven l-4', 'stormProven l-9'])
    expect(docket.record.stormProven.l).toEqual({ 0: LINK + 0, 1: LINK + 1, 4: LINK + 2, 9: LINK + 3 })
    w.unmount()
    // Mechadendrite Expert, build 1: four trials ticked (Reliquary, Fall of Atreus; Inferno, Decapitation), the first report begun
    await page({ armMech: { r: { 0: true }, ll: { 0: ['pending'] }, tm: { 0: { 0: 3, 1: 4, 2: 0, 3: 1 } } } })
    await start()
    expect([where(), document.activeElement.value]).toEqual(['armMech ll-0-0', 'pending'])
    await press('Next missing link')
    expect([where(), bar().find('[role="status"]').text()]).toEqual(['armMech ll-0-1', 'Missing links'])
    await fill(LINK + 'w') // a post of its own: the same one twice counts once (Codex 17)
    await press('Next missing link')
    expect(where()).toBe('armMech ll-0-2')
    await fill(LINK + 'x')
    await press('Next missing link')
    expect(where()).toBe('armMech ll-0-3')
    await fill(LINK + 'y')
    await press('Next missing link')
    expect([where(), document.activeElement.value]).toEqual(['armMech ll-0-0', 'pending']) // kept, and reached again
    await press('Next missing link')
    expect(bar().text()).toContain('This is the last missing link.')
  })

  // Review of 10.3, 2
  it('drops its word once the record changes: Undo after the last link', async () => {
    await page({ rkScout: { on: true } })
    await start()
    await fill()
    await press('Next missing link')
    expect(bar().find('[role="status"]').text()).toBe('All links are in.')
    docket.undoLast()
    await flushPromises()
    expect(bar().find('[role="status"]').text()).toBe('Missing links')
    await press('Next missing link')
    expect([where(), bar().find('[role="status"]').text()]).toEqual(['rkScout post', 'This is the last missing link.'])
    await fill()
    expect(bar().find('[role="status"]').text()).toBe('Missing links')
  })

  // Final review of 10.3: with Undo full, its length stays the same, and a change must still drop the word
  it('drops its word on a change while Undo holds all it keeps', async () => {
    const UNDO_DEPTH = 50 // stores/docket.js
    await page({ rkScout: { on: true } })
    for (let i = 0; i < UNDO_DEPTH; i++) docket.edit('numquam', (x) => { x.note = 'Note ' + i })
    await start()
    await fill()
    await press('Next missing link')
    expect([docket.undo.length, bar().find('[role="status"]').text()]).toEqual([UNDO_DEPTH, 'All links are in.'])
    w.find('#card-rkScout [data-at="post"]').element.focus()
    await fill('') // the report taken out again
    expect([docket.undo.length, !!docket.record.rkScout.post, bar().find('[role="status"]').text()]).toEqual([UNDO_DEPTH, false, 'Missing links'])
  })

  // Review of 10.3, 3
  it('ends when the member opens another card or class by hand, not on its own way into a tracker', async () => {
    await page(structuredClone(RECORD))
    const before = JSON.stringify(docket.record)
    const at = async (k) => {
      for (let n = 0; n < 20 && where().split(' ')[0] !== k; n++) await press('Next missing link')
      expect(where().split(' ')[0]).toBe(k)
    }
    await start()
    await at('numquam')
    await w.find('#card-irae .dk-open').trigger('click')
    await flushPromises()
    expect(bar().exists()).toBe(false)
    await router.push('/docket')
    await flushPromises()
    await start()
    await at('dgTeam1') // a tracker inside Dragonguard: opened on the way, which goes on
    expect(bar().exists()).toBe(true)
    await at('irae')
    const other = w.findAll('#card-irae .dk-family button').find((b) => b.attributes('aria-pressed') === 'false')
    await other.trigger('click') // another class
    await flushPromises()
    expect(bar().exists()).toBe(false)
    await docket.flush()
    expect([JSON.stringify(docket.record), docket.undo]).toEqual([before, []])
    expect(putDocketRecord).not.toHaveBeenCalled()
  })

  it('shows its bar only on that way: another tab, another way to a card or another account ends it', async () => {
    await page(structuredClone(RECORD))
    await router.push('/docket/' + CATS.find((c) => c[2].some((s) => s[2].some((a) => a.k === 'numquam')))[0])
    await flushPromises()
    expect(bar().exists()).toBe(false)
    const again = async () => (await router.push('/docket'), await flushPromises(), await start(), expect(bar().exists()).toBe(true))
    await again()
    await w.findAll('.dk-top button').find((b) => b.text() === 'Guide').trigger('click')
    await flushPromises()
    expect(bar().exists()).toBe(false)
    await again()
    await router.push({ hash: '#rkScout' }) // a link in a post
    await flushPromises()
    expect([where().split(' ')[0], bar().exists()]).toEqual(['rkScout', false])
    await again()
    useAuth().member = { id: '111111111111111112', username: 'Test Brother Two' }
    await flushPromises()
    expect(bar().exists()).toBe(false)
  })
})
