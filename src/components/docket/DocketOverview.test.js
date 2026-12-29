// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import { ALL, BY } from '../../lib/docket/rules'
import DocketOverview from './DocketOverview.vue'

vi.mock('../../lib/buildsApi', () => ({}))

// Invented ids and records only.
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})
const overview = (record = {}) => {
  docket.record = record
  return mount(DocketOverview)
}
// one panel, by the start of its heading
const panel = (w, title) => w.findAll('.ov-panel').find((p) => p.find('h3').text().startsWith(title))
const names = (p) => p.findAll('.ov-item b').map((b) => b.text().replace(/^Yours\s*/, ''))
// a local date, as the page counts days: toISOString (UTC) is a day off around midnight
const daysAgo = (n) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

describe('DocketOverview', () => {
  it('says what to do in every panel of an empty record', () => {
    const w = overview()
    expect(panel(w, 'Tracked').find('.ov-empty').text()).toContain('Press ☆')
    expect(panel(w, 'Recently earned').find('.ov-empty').exists()).toBe(true)
    expect(panel(w, 'Missing links').find('.ov-empty').text()).toBe('Every ticked item has its link.')
    expect(panel(w, 'Expiring').find('.ov-empty').exists()).toBe(true)
    for (const p of w.findAll('.ov-panel').filter((p) => p.find('h3').text().startsWith('Closest to done')))
      expect(p.find('.ov-empty').exists()).toBe(true)
  })

  it.each(['rkCompanyAncient', 'rkCompanyChampion'])('shows the contest of %s as begun with its first time', (k) => {
    const line = (rs, r) => panel(overview({ [k]: { rs, r } }), 'Closest to done · Ranks').find('.ov-item')
    expect(line({ 6: '25' }).text()).toContain(BY[k].n)
    expect(line({ 6: '25' }).find('.ov-sub').text()).toBe('0% · Stage 1: 1 of 4 times · 25:00 so far')
    const won = { 6: '20', 7: '20', 8: '20', 9: '20', 10: '3–2' }
    expect(line(won).find('.ov-sub').text()).toBe('0% · Stage 2: Rounds +1 · total 3 points · provisional')
    docket.drafts = [{ conflict: true, changes: { [k]: { was: { rs: { 6: '20' } }, mine: { rs: { 6: '2' } } } } }]
    expect(line({ 6: '20', 7: '20', 8: '20', 9: '20' }, { 6: true, 7: true, 8: true, 9: true }).find('.ov-sub').text()).toContain('provisional')
    docket.dropDraft()
    expect(line({ 6: '20', 7: '20', 8: '20', 9: '20' }, { 6: true, 7: true, 8: true, 9: true }).find('.ov-sub').text()).not.toContain('provisional')
    const all = { 6: '30', 7: '30', 8: '30', 9: '30:01', 10: '3–2' }
    expect(line(all).find('.ov-sub').text()).toBe('0% · Stage 1: 2:00:01 · over 2 h: out')
  })

  it('lists what the member starred, and opens its card', async () => {
    const w = overview({ numquam: { pin: true } })
    const tracked = panel(w, 'Tracked')
    expect(names(tracked)).toEqual([BY.numquam.n])
    await tracked.find('.ov-item').trigger('click')
    expect(w.emitted('goto')).toEqual([['numquam', 'l-0']]) // with the place of its next step: the report, in the new design
  })

  describe('Tracked', () => {
    const pins = (...keys) => Object.fromEntries(keys.map((k) => [k, { pin: true }]))
    const rows = (w) => names(panel(w, 'Tracked'))
    const more = (w) => panel(w, 'Tracked').find('.ov-head button')
    const name = (...keys) => keys.map((k) => BY[k].n)

    it('shows one to three without a button', () => {
      expect(more(overview(pins('irae'))).exists()).toBe(false)
      expect(more(overview(pins('irae', 'numquam', 'libWarp'))).exists()).toBe(false)
    })

    it('shows three of many, what is begun first, and all of them on request', async () => {
      const w = overview({ ...pins('irae', 'numquam', 'libWarp', 'dgTeam1', 'obsidio') })
      docket.record.dgTeam1.m = { 0: true }
      docket.record.obsidio.on = true
      await w.vm.$nextTick()
      expect(rows(w)).toEqual(name('dgTeam1', 'irae', 'numquam'))
      expect([more(w).text(), more(w).attributes('aria-expanded')]).toEqual(['Show all tracked (5)', 'false'])
      await more(w).trigger('click')
      expect(rows(w)).toEqual(name('dgTeam1', 'irae', 'numquam', 'libWarp', 'obsidio'))
      const last = panel(w, 'Tracked').findAll('.ov-item').at(-1)
      expect(last.find('.ov-sub').text()).toMatch(/^Earned/)
      expect(last.find('.ov-do').exists()).toBe(false)
      await more(w).trigger('click')
      expect(rows(w)).toHaveLength(3)
    })

    it('keeps earned cards within reach when nothing else is tracked', async () => {
      const w = overview({ obsidio: { pin: true, on: true } })
      expect(panel(w, 'Tracked').find('.ov-empty').text()).toBe('Nothing left to do on what you track.')
      await more(w).trigger('click')
      expect(rows(w)).toEqual(name('obsidio'))
    })

    it('puts a card with waiting changes first, and leads to the decision', async () => {
      const w = overview(pins('irae', 'numquam', 'libWarp', 'rkCompanyAncient'))
      docket.drafts = [{ conflict: true, changes: { rkCompanyAncient: { mine: { rs: { 6: '2' } } } } }]
      await w.vm.$nextTick()
      const first = panel(w, 'Tracked').find('.ov-item')
      expect(first.text()).toContain('Decide on your waiting changes first')
      await first.trigger('click')
      expect(w.emitted('goto')).toEqual([['rkCompanyAncient', 'conflict']])
    })

    it('offers one mission for several, the folded ones included, and leads to each card', async () => {
      const keys = ['irae', 'aeternum', 'punctum', 'domLegionarii', 'art3']
      const w = overview(pins(...keys))
      const bar = () => panel(w, 'Tracked').find('.ov-plan-head')
      const before = JSON.stringify(docket.$state)
      expect(rows(w)).toHaveLength(3) // the three next steps stay as they are
      expect([bar().find('b').text(), bar().find('.ov-do').text(), bar().attributes('aria-expanded')]).toEqual([
        'Inferno',
        'Review 5 tracked cards',
        'false',
      ])
      expect(bar().find('.ov-sub').text()).toBe('Check solo and team requirements before you start.')
      await more(w).trigger('click')
      expect(bar().text()).toContain('Review 5 tracked cards') // none counted twice
      await more(w).trigger('click')
      await bar().trigger('click')
      expect(bar().attributes('aria-expanded')).toBe('true')
      const cards = panel(w, 'Tracked').findAll('.ov-plan-body .ov-item')
      expect(cards.map((c) => c.find('b').text()).sort()).toEqual(name(...keys).sort())
      // what is missing unfolds from a button of its own, named by its card; opening it opens no card
      const needs = panel(w, 'Tracked').findAll('.ov-needs button')
      expect(needs.map((b) => b.text())).toEqual(['3 requirements left for Dominus Legionarii', '2 requirements left for The Spear of Vulkan'])
      await needs[0].trigger('click')
      expect(needs.map((b) => b.attributes('aria-expanded'))).toEqual(['true', 'false'])
      expect(panel(w, 'Tracked').findAll('.ov-needs li')).toHaveLength(3)
      await needs[0].trigger('click')
      expect(panel(w, 'Tracked').find('.ov-needs li').exists()).toBe(false)
      expect(w.emitted('goto')).toBeUndefined()
      for (const c of cards) await c.trigger('click')
      // the plan's own way, so that Back comes to it again (Phase 10.1)
      expect(w.emitted('goto')).toBeUndefined()
      expect(w.emitted('plan').map(([{ k, at }]) => [k, at]).sort()).toEqual(keys.map((k) => [k, 'l-0']).sort()) // the report: the new design
      await bar().trigger('click')
      expect(panel(w, 'Tracked').find('.ov-plan-body').exists()).toBe(false)
      expect(JSON.stringify(docket.$state)).toBe(before)
    })

    it('offers one still open on several when each asks for another, and leads there from the bar only', async () => {
      // a report of its own on each: one on two operations proves only the first (Codex 01)
      const done = (...at) => ({ pin: true, m: Object.fromEntries(at.map((i) => [i, true])), l: Object.fromEntries(at.map((i) => [i, LINK + i])) })
      const all = BY.domLegionarii.ms.concat(2, 11, 12)
      const w = overview({ irae: done(...all.filter((i) => ![1, 3].includes(i))), domLegionarii: done(1), art3: done(0, 1) })
      const bar = panel(w, 'Tracked').find('.ov-plan-head')
      expect([bar.find('b').text(), bar.find('.ov-do').text()]).toEqual(['Reliquary', 'Also open on 3 tracked cards'])
      await bar.trigger('click')
      for (const row of panel(w, 'Tracked').findAll('.ov-item')) await row.trigger('click')
      expect(w.emitted('goto')).toEqual([['irae', 'l-1'], ['domLegionarii', 'l-0'], ['art3', 'l-2']])
      expect(w.emitted('plan').map(([{ k, at }]) => [k, at])).toEqual([['irae', 'l-3'], ['domLegionarii', 'l-3'], ['art3', 'l-3']])
    })

    it('says in the closed bar that different classes are no one run, and has no bar for a single card', async () => {
      const w = overview(pins('domLegionarii', 'domPrincipii'))
      expect(panel(w, 'Tracked').find('.ov-plan-head .ov-split').text()).toBe('Tactical and Heavy require separate runs.')
      expect(panel(w, 'Tracked').find('.ov-plan-head .ov-sub').exists()).toBe(false)
      docket.record.domPrincipii.on = true
      await w.vm.$nextTick()
      expect(panel(w, 'Tracked').find('.ov-plan').exists()).toBe(false)
    })

    it('keeps the focus in the panel when the mission in focus goes', async () => {
      docket.record = pins('irae', 'art3')
      const w = mount(DocketOverview, { attachTo: document.body })
      await panel(w, 'Tracked').find('.ov-plan-head').trigger('click')
      panel(w, 'Tracked').find('.ov-plan-body .ov-item').element.focus()
      docket.record.irae.on = true
      await w.vm.$nextTick()
      await w.vm.$nextTick()
      expect(document.activeElement).toBe(panel(w, 'Tracked').element)
      w.unmount()
    })

    it('keeps the focus on a row that moves, and in the panel when the row goes', async () => {
      docket.record = pins('irae', 'numquam', 'libWarp', 'dgTeam1')
      const w = mount(DocketOverview, { attachTo: document.body })
      const row = (k) => panel(w, 'Tracked').findAll('.ov-item').find((b) => b.find('b').text() === BY[k].n)
      const el = row('libWarp').element
      el.focus()
      docket.record.libWarp.cm = 3
      await w.vm.$nextTick()
      await w.vm.$nextTick()
      expect(rows(w)[0]).toBe(BY.libWarp.n)
      expect(document.activeElement).toBe(el)
      docket.record.libWarp.on = true
      await w.vm.$nextTick()
      await w.vm.$nextTick()
      expect(document.activeElement).toBe(panel(w, 'Tracked').element)
      w.unmount()
    })
  })

  it('leads from Missing links to the first field without one', async () => {
    const w = overview({ numquam: { m: { 0: true, 1: true }, l: { 0: LINK, 1: 'pending' } } })
    await panel(w, 'Missing links').find('.ov-item').trigger('click')
    // the way to go on through the others from there (Phase 10.3)
    expect([w.emitted('goto'), w.emitted('links')]).toEqual([undefined, [['numquam', 'l-1']]])
  })

  // Phase 10.3
  it('shows eight in Missing links, and every one on request', async () => {
    const keys = ['irae', 'numquam', 'aeternum', 'punctum', 'iraeLegionarii', 'mors', 'obsidio', 'ultrix', 'crux', 'libWarp', 'dgTeam1', 'rkScout']
    const w = overview(Object.fromEntries(keys.map((k) => [k, { on: true }]))) // each without its granted post
    const box = () => panel(w, 'Missing links')
    const more = () => box().find('.ov-head button')
    expect([box().findAll('.ov-item').length, more().text(), more().attributes('aria-expanded')]).toEqual([8, 'Show all (12)', 'false'])
    await more().trigger('click')
    expect([names(box()).sort(), more().text(), more().attributes('aria-expanded')]).toEqual([keys.map((k) => BY[k].n).sort(), 'Show less', 'true'])
    await box().findAll('.ov-item')[10].trigger('click') // one of the four folded before
    expect(w.emitted('links')).toEqual([[keys[10], 'post']])
    await more().trigger('click')
    expect(box().findAll('.ov-item')).toHaveLength(8)
    expect(panel(overview({ numquam: { on: true } }), 'Missing links').find('.ov-head button').exists()).toBe(false)
  })

  it('keeps accolades and ranks apart in closest to done', () => {
    const w = overview({ numquam: { m: { 0: true } }, rkBattleBrother: { r: { 0: true } } })
    expect(names(panel(w, 'Closest to done · Accolades'))).toEqual([BY.numquam.n])
    expect(names(panel(w, 'Closest to done · Ranks'))).toEqual([BY.rkBattleBrother.n])
    // the Reliquii by class a held Totalum covers are not work left
    expect(panel(overview({ reliquii: { on: true } }), 'Closest to done · Accolades').text()).not.toContain('Reliquii ')
  })

  // Codex 2026-12-19, third round: your own company's Sergeant-at-Arms tracker counts nowhere, so the Overview leads nowhere to it
  it('lists no tracker of your own company, tracked or begun', async () => {
    const begun = { pin: true, ll: { 0: [LINK] } }
    const w = overview({ _me: { co: 'co4' }, sgtCo4: begun, sgtCo5: begun })
    expect([names(panel(w, 'Tracked')), panel(w, 'Tracked').find('.ov-head button').exists()]).toEqual([[BY.sgtCo5.n], false]) // nor under Show all
    expect(names(panel(w, 'Closest to done · Accolades'))).toEqual([BY.sgtCo5.n])
    // fourth round, 3: nor under Recently earned, though its record stays
    const earned = { on: true, date: '2026-12-01' }
    const v = overview({ _me: { co: 'co4' }, sgtCo4: earned, sgtCo5: earned })
    expect(names(panel(v, 'Recently earned'))).toEqual([BY.sgtCo5.n])
  })

  it('names what still stands between a card at 100 % and its application, and leads there', async () => {
    const all = (list) => Object.fromEntries(list.map((i) => [i, true]))
    const a = BY.domLegionarii
    const w = overview({ domLegionarii: { team: 'Brother A, Brother B, Brother C', m: all(a.ms.map((_, i) => i)), r: all(a.req.map((_, i) => i)) } })
    const row = panel(w, 'Closest to done · Accolades').findAll('.ov-item').find((x) => x.find('b').text().includes(a.n))
    expect(row.text()).toContain('100%')
    expect(row.find('.ov-do').text()).toMatch(/^Add the report link: /)
    await row.trigger('click')
    expect(w.emitted('goto')[0]).toEqual(['domLegionarii', expect.stringMatching(/^l-\d+$/)])
    // below 100 % the row stays as it was
    const v = overview({ domLegionarii: { m: { 0: true } } })
    expect(panel(v, 'Closest to done · Accolades').find('.ov-do').exists()).toBe(false)
  })

  it('lists in closest to done only what the member began, and suggests the next rank as before', () => {
    const held = { _me: { co: 'co3', coSince: '2025-01-01' }, rkSergeant: { on: true, date: '2025-01-01' }, proLegionarii: { on: true } }
    const w = overview(held)
    for (const p of w.findAll('.ov-panel').filter((x) => x.find('h3').text().startsWith('Closest to done'))) expect(names(p)).toEqual([])
    const next = w.text().match(/Next on your ladder[^%]*%/)[0] // Sergeant's ladder: Veteran Sergeant (2026-12-28)
    expect(next).toMatch(/^Next on your ladder/)
    expect(w.findAll('.ov-rank b').map((b) => b.text())).toEqual(['Sergeant', 'Veteran Sergeant'])
    // a rank the member tracks (starred) is the one shown, whatever the ladder says
    const pinned = overview({ ...held, rkCompanyChampion: { pin: true } })
    expect(pinned.findAll('.ov-rank').at(1).text()).toMatch(/Company Champion\s*Tracked rank/)
    const own = overview({ ...held, domLegionarii: { m: { 0: true } }, rkCompanyAncient: { rs: { 6: '25' } } })
    expect(names(panel(own, 'Closest to done · Accolades'))).toEqual([BY.domLegionarii.n])
    expect(names(panel(own, 'Closest to done · Ranks'))).toEqual([BY.rkCompanyAncient.n])
    expect(own.text()).toContain(next)
  })

  it('puts a starred card the member began before one that only a rank meets in part, and keeps its share', () => {
    const p = panel(overview({ irae: { on: true }, crux: { pin: true }, rkRecruit: {}, masterArms: { pin: true, ll: { 2: ['pending'] } } }), 'Tracked')
    expect(names(p)).toEqual([BY.masterArms.n, BY.crux.n])
    expect(p.text()).toContain('6% ·')
  })

  it('shows three begun cards before one that an import left only spaces on', () => {
    const begun = { numquam: { pin: true, m: { 0: true } }, mors: { pin: true, team: 'Test Brother Two' }, punctum: { pin: true, l: { 1: 'pending' } } }
    for (const blank of ['', '   ']) {
      const w = overview({ irae: { pin: true, l: { 0: blank } }, ...begun })
      expect(names(panel(w, 'Tracked'))).toEqual(ALL.filter((a) => begun[a.k]).map((a) => a.n))
    }
  })

  it('lists a ticked operation without its report link, until it has one', () => {
    const missing = (record) => panel(overview(record), 'Missing links')
    expect(names(missing({ numquam: { m: { 0: true } } }))).toEqual([BY.numquam.n])
    expect(names(missing({ completur: { r: { 0: true } } }))).toEqual([]) // Ordeals: a screenshot, no link
    expect(
      missing({ numquam: { m: { 0: true }, l: { 0: LINK } } })
        .find('.ov-empty')
        .exists(),
    ).toBe(true)
  })

  it('asks for no link where a screenshot will do', () => {
    const i = BY.rkCompanyChaplain.req.findIndex((x) => x.t?.includes('Veterancy Level 10'))
    const w = overview({ rkCompanyChaplain: { r: { [i]: true } } })
    expect(panel(w, 'Missing links').find('.ov-empty').exists()).toBe(true)
  })

  it('asks for the granted post of an earned accolade', () => {
    expect(panel(overview({ numquam: { on: true } }), 'Missing links').text()).toContain('Granted post')
    expect(panel(overview({ numquam: { on: true, post: LINK } }), 'Missing links').text()).not.toContain('Granted post')
  })

  it('shows the five most recently earned, newest first', () => {
    const keys = ['numquam', 'irae', 'aeternum', 'punctum', 'mors', 'obsidio']
    const record = Object.fromEntries(keys.map((k, i) => [k, { on: true, date: daysAgo(i + 1) }]))
    expect(names(panel(overview(record), 'Recently earned'))).toEqual(keys.slice(0, 5).map((k) => BY[k].n))
  })

  it('counts down the 60 days of a leaderboard accolade', () => {
    const w = overview({ libWarp: { on: true, date: daysAgo(50) } })
    expect(panel(w, 'Expiring').text()).toContain('10 days until the 60 days are up')
    const past = overview({ libWarp: { on: true, date: daysAgo(70) } })
    expect(panel(past, 'Expiring').text()).toContain('Past 60 days')
  })

  it('shows the rank held, and no typed rank line', () => {
    expect(panel(overview({ rkScout: { on: true } }), 'Current rank').text()).toContain(BY.rkScout.n)
    expect(panel(overview({ _me: { rank: '**Battle Brother**' } }), 'Current rank').text()).not.toContain('Battle Brother')
  })

  it('leads a specialist to the next rank of their own specialty, not the Battle Company line', () => {
    const w = overview({ rkApothecary: { on: true }, rkLieutenant: { r: { 0: true } } })
    const next = panel(w, 'Current rank').find('.is-next')
    expect(next.text()).toContain(BY.rkApothecaryBiologis.n)
    expect(next.text()).not.toContain(BY.rkLieutenant.n)
  })

  it('opens the Draconis tab and a group’s tab', async () => {
    const w = overview()
    await w.find('.ov-dm').trigger('click')
    await panel(w, 'By group').find('.ov-g').trigger('click')
    expect(w.emitted('tab')[0]).toEqual(['draconis'])
    expect(w.emitted('tab')[1][0]).toEqual(expect.any(String))
  })
})
