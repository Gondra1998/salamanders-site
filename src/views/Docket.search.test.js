// @vitest-environment jsdom
// Phase 10.6, the search: rows with the reason they were found, under the filter; a row opens its card under it at the field
// found. On the real page, with the real router, stores and cards. Looking changes nothing.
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
import { BY, opFull } from '../lib/docket/rules'
import { search as find } from '../lib/docket/search'
import { useArchive } from '../stores/archive'
import { useAuth } from '../stores/auth'
import { useDocket } from '../stores/docket'
import Docket from './Docket.vue'

// Invented ids and records only.
const ID = '111111111111111111'
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000'
let docket, w, router
async function page(record = {}, at = '') {
  getDocketRecord.mockResolvedValue({ record: { _me: { applicant: `<@${ID}>`, dw: false }, ...structuredClone(record) }, version: 2, held: [], tracked: [], me: { name: 'Test Brother One', deathwatch: false } })
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/docket/:tab?', name: 'docket', component: Docket }, { path: '/:rest(.*)', component: { template: '<i/>' } }] })
  await router.push('/docket' + at)
  w = mount(Docket, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  docket = useDocket()
}
const field = () => w.find('.dk-search')
const type = async (text) => (await field().setValue(text), await flushPromises())
const rows = () => w.findAll('.dk-hit').map((b) => b.attributes('data-row'))
const row = (k) => w.find(`.dk-hit[data-row="${k}"]`)
const press = async (k) => (await row(k).trigger('click'), await flushPromises())
const filter = async (label) => (await w.findAll('.dk-filters button').find((b) => b.text().startsWith(label)).trigger('click'), await flushPromises())
const at = () => document.activeElement.dataset.at ?? document.activeElement.closest('[data-at]')?.dataset.at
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
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
})
afterEach(() => {
  w?.unmount()
  w = null
  docket?.reset()
  delete Element.prototype.scrollIntoView
})

describe('the search', () => {
  it('shows rows with their reason in place of the tab, says how many, and gives the tab back when emptied', async () => {
    await page({}, '/survivalist')
    const before = JSON.stringify(docket.record)
    await type('proctor')
    expect(rows()).toEqual(['obluctor', 'dracoPrimus', 'art3'])
    expect(w.findAll('.dk-main .dk-card')).toHaveLength(0) // no card drawn until a row opens it
    expect(row('obluctor').text()).toContain('Requirement: Proctor witnessed a full Chaos operation')
    expect(row('obluctor').find('mark').text()).toBe('Proctor')
    expect(w.find('.dk-found').text()).toBe('3 matches for “proctor”')
    expect(field().attributes('aria-describedby')).toBe('dk-found')
    expect(w.find('.dk-layout').classes()).toContain('is-search') // the side list gives its room on a phone (CSS)
    // said once the typing rests
    expect(w.find('.dk-find [role="status"]').text()).toBe('')
    await new Promise((r) => setTimeout(r, 450))
    expect(w.find('.dk-find [role="status"]').text()).toBe('3 matches for “proctor”')
    await type('no such thing at all')
    expect([rows(), w.find('.dk-found').text()]).toEqual([[], 'Nothing matches “no such thing at all”'])
    await type('')
    expect([w.find('.dk-found').exists(), w.find('.dk-results').exists(), w.findAll('.dk-main .dk-card').length > 0]).toEqual([false, false, true])
    await untouched(before)
  })

  it('counts every row after the filter, shows forty, and the rest on request with the focus on the first new one', async () => {
    await page({ numquam: { m: { 0: true } }, irae: { m: { 1: true } } })
    await type('a')
    const all = find('a').count
    expect([rows().length, w.find('.dk-found').text()]).toEqual([40, `${all} matches for “a”`])
    const more = w.find('.dk-hits-all')
    expect(more.text()).toBe(`Show all (${all})`)
    await more.trigger('click')
    await flushPromises()
    expect([rows().length, w.find('.dk-hits-all').exists()]).toEqual([all, false])
    expect(document.activeElement).toBe(w.findAll('.dk-hit')[40].element)
    await filter('In progress')
    expect([rows(), w.find('.dk-found').text()]).toEqual([['irae', 'numquam'], '2 matches for “a”'])
    await type('ab') // a new search starts at forty again
    await filter('All')
    expect(rows().length).toBe(Math.min(40, find('ab').count))
  })

  it('goes to the first row with Enter, and empties with Escape', async () => {
    await page({}, '/survivalist')
    await type('vox liberatis')
    field().element.focus()
    await field().trigger('keydown', { key: 'Enter' })
    expect(document.activeElement).toBe(w.find('.dk-hit').element)
    field().element.focus()
    await field().trigger('keydown', { key: 'Escape' })
    await flushPromises()
    expect([field().element.value, w.find('.dk-results').exists(), document.activeElement]).toEqual(['', false, field().element])
    await field().trigger('keydown', { key: 'Enter' }) // nothing to go to: nothing happens
    expect(document.activeElement).toBe(field().element)
  })

  it('opens a card under its row at the field found, and shuts it from the row or the card, the focus back on the row', async () => {
    await page({}, '/survivalist')
    const before = JSON.stringify(docket.record)
    await type('proctor')
    await press('obluctor')
    expect(row('obluctor').attributes('aria-expanded')).toBe('true')
    expect(w.find('.dk-hit-card #card-obluctor').exists()).toBe(true)
    expect([document.activeElement.closest('.dk-card')?.id, at()]).toEqual(['card-obluctor', 'r-0'])
    await press('obluctor')
    expect([w.find('#card-obluctor').exists(), document.activeElement]).toEqual([false, row('obluctor').element])
    await press('dracoPrimus')
    await w.find('#card-dracoPrimus .dk-open').trigger('click')
    await flushPromises()
    expect([w.find('#card-dracoPrimus').exists(), document.activeElement]).toEqual([false, row('dracoPrimus').element])
    // one at a time
    await press('obluctor')
    await press('art3')
    expect(w.findAll('.dk-hit-card .dk-card').map((c) => c.attributes('id'))).toEqual(['card-art3'])
    // an operation found: its report, which ticks it in the new design
    await type('vox liberatis')
    await press('irae')
    expect([document.activeElement.closest('.dk-card')?.id, at()]).toEqual(['card-irae', 'l-2'])
    await untouched(before)
  })

  it('leads past a tick that takes no more to the next control in its row', async () => {
    const K = 'domLegionarii'
    const ticked = BY[K].ms.slice(0, 4)
    const record = { [K]: { m: Object.fromEntries(ticked.map((i) => [i, true])) } }
    const free = BY[K].ms.find((i) => !ticked.includes(i) && opFull(BY[K], record[K], i))
    expect(free).toBeDefined()
    await page(record)
    await type(['Inferno', 'Decapitation', 'Vox Liberatis', 'Reliquary', 'Fall of Atreus', 'Ballistic Engine', 'Termination', 'Obelisk', 'Exfiltration', 'Vortex', 'Reclamation'][free])
    await press(K)
    const tick = w.find(`#card-${K} [data-at="m-${free}"]`)
    expect(tick.element.disabled).toBe(true)
    // in the new design its report is greyed as well: the foe row heading its operations takes the focus, and says why
    expect(document.activeElement.disabled).toBeFalsy()
    expect(document.activeElement.matches('.dk-op-grp')).toBe(true)
    expect(document.activeElement.nextElementSibling.contains(tick.element)).toBe(true)
  })

  it('opens a class in its accolade’s card under All, and by itself under Ready to submit', async () => {
    await page({}, '/survivalist')
    await type('irae legionarii')
    expect(rows()[0]).toBe('irae')
    expect(row('irae').text()).toContain('Class: Irae Legionarii')
    await press('irae')
    expect([w.find('.dk-hit-card .dk-card').attributes('id'), document.activeElement.closest('.dk-card')?.id]).toEqual(['card-iraeLegionarii', 'card-iraeLegionarii'])
    w.unmount()
    // Ready: the class filled in up to its post
    const full = { iraeSignifer: { m: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i, true])), l: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i, LINK + i])), team: 'Test Brother Two' } }
    await page(full, '/survivalist')
    await filter('Ready')
    expect(w.find('#card-iraeSignifer').exists()).toBe(true) // ready in this record
    await type('signifer')
    expect(rows()).toEqual(['iraeSignifer'])
    await press('iraeSignifer')
    expect(w.find('#card-iraeSignifer [data-at="write"]').exists()).toBe(true)
  })

  it('opens a tracker inside its card, found by its own name under All and under Ready', async () => {
    await page({}, '/survivalist')
    await type('dragonguard team 1')
    expect(rows()).toEqual(['dgTeam1'])
    expect(row('dgTeam1').text()).toContain('Inside Company Dragonguard')
    await press('dgTeam1')
    expect(w.find('.dk-hit-card #card-dragonguard #card-dgTeam1').exists()).toBe(true)
    expect(document.activeElement.dataset.tabBtn).toBe('dgTeam1') // its head row: the tracker has no head of its own
    expect(w.find('#card-dgTeam1 .dk-body').exists()).toBe(true) // open, as its tab
    await type('dragonguard')
    expect(rows().filter((k) => k.startsWith('dg') || k === 'dragonguard')).toEqual(['dragonguard'])
  })

  // Codex review, finding 1: a class's hit goes by that class, for the filter, the progress shown and the field opened
  it('shows the progress of the class found, and finds no class the filter leaves out', async () => {
    await page({ iraeLegionarii: { m: { 0: true } } }, '/survivalist')
    await filter('In progress')
    await type('irae legionarii')
    const pct = `${Math.round(docket.rules.prog(BY.iraeLegionarii) * 100)}%`
    expect([rows(), row('irae').find('.dk-hit-stand').text()]).toEqual([['irae'], pct])
    await type('irae signifer')
    expect(rows()).toEqual([])
  })

  // Codex, 2026-12-19: Undo leads the open row to another class; the card that row no longer names shuts
  it('shuts a class card whose row now leads to another class, the focus back on the row', async () => {
    await page({ reliquiiSignifer: { r: { 0: true } } }, '/survivalist')
    docket.edit('reliquiiLegionarii', (x) => (x.r = { 0: true }))
    await filter('In progress')
    await type('secondary weapons')
    await press('reliquii')
    expect(document.activeElement.closest('.dk-card')?.id).toBe('card-reliquiiLegionarii')
    docket.undoLast()
    await flushPromises()
    expect(row('reliquii').find('.dk-hit-stand').text()).toBe(`${Math.round(docket.rules.prog(BY.reliquiiSignifer) * 100)}%`)
    expect([w.find('.dk-hit-card').exists(), document.activeElement]).toEqual([false, row('reliquii').element])
    await press('reliquii') // opened again: the class it names now
    expect(document.activeElement.closest('.dk-card')?.id).toBe('card-reliquiiSignifer')
  })

  // finding 3: an operation the card shows comes before its summary
  it('leads Vox Liberatis on Flameborne to the operation', async () => {
    await page({}, '/survivalist')
    await type('vox liberatis')
    expect(row('flameborne').text()).toContain('Operation: Vox Liberatis')
    await press('flameborne')
    expect([document.activeElement.closest('.dk-card')?.id, at()]).toEqual(['card-flameborne', 'l-2'])
  })

  // Codex review 2026-12-25: a row that is its tracker's head shows only that head; its tick is hidden
  it('leads a row that heads its tracker to the tracker\'s head', async () => {
    await page({})
    await type('participate in five')
    await press('apoVault')
    expect([document.activeElement.closest('.dk-card')?.id, document.activeElement.matches('.dk-trk-head'), document.activeElement.dataset.tabBtn]).toEqual(['card-apoVault', true, 'vaultEvents'])
  })

  // the head of a card, where no field is named, is marked as any field is, and unmarked once left
  describe('the focus on a card head', () => {
    const marked = () => [document.activeElement.matches('.dk-open, .dk-trk-head'), document.activeElement.classList.contains('dk-here')]
    it.each([
      ['a class', 'irae legionarii', 'irae', 'card-iraeLegionarii'],
      ['a tracker inside its card', 'dragonguard team 1', 'dgTeam1', 'card-dragonguard'], // on its head row there
    ])('is marked for %s opened from the search', async (_, text, k, id) => {
      await page({}, '/survivalist')
      const before = JSON.stringify(docket.record)
      await type(text)
      await press(k)
      expect([document.activeElement.closest('.dk-card')?.id, ...marked()]).toEqual([id, true, true])
      document.activeElement.blur()
      expect(w.findAll('.dk-here')).toHaveLength(0)
      await untouched(before)
    })
    it('is marked for a card opened from the Overview without a field', async () => {
      await page({ numquam: { m: { 0: true } } })
      const before = JSON.stringify(docket.record)
      w.findComponent({ name: 'DocketOverview' }).vm.$emit('goto', 'numquam')
      await flushPromises()
      expect([document.activeElement.closest('.dk-card')?.id, ...marked()]).toEqual(['card-numquam', true, true])
      expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ block: 'start' }) // a tall card from its top, as before
      document.activeElement.blur()
      expect(w.findAll('.dk-here')).toHaveLength(0)
      await untouched(before)
    })
  })

  // a change by key on an open card that takes it out goes to the filter, as without a search (Docket.goto.test.js)
  it('takes the focus to the count where a change elsewhere takes its row away', async () => {
    await page({ numquam: { m: { 0: true } } }, '/survivalist')
    await filter('In progress')
    await type('numquam')
    row('numquam').element.focus()
    docket.edit('numquam', (x) => delete x.m) // Undo, another device: nothing pressed on the card
    await flushPromises()
    expect([rows(), document.activeElement]).toEqual([[], w.find('.dk-found').element])
    expect(w.find('.dk-found').text()).toBe('Nothing matches “numquam”')
  })
})
