// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import { ALL, TOTALUM, hasRibbon } from '../../lib/docket/rules'
import DocketRack from './DocketRack.vue'

// none outranked by another (over, or a chain x), so every one ticked wears a ribbon
const outranked = new Set(ALL.flatMap((b) => b.over || []))
const honours = ALL.filter(
  (a) => hasRibbon(a) && !a.track && !a.act && !a.nocheck && !(a.k in TOTALUM) && !outranked.has(a.k) && !a.x,
)
const cols = (n) => {
  setActivePinia(createPinia())
  Object.assign(useDocket(), { status: 'ready', record: {}, held: honours.slice(0, n).map((a) => a.k), emoji: {} })
  const w = mount(DocketRack)
  expect(w.findAll('.rk')).toHaveLength(n)
  return Number(w.find('.ribs').element.style.getPropertyValue('--wide-cols'))
}

// The rack wears everything earned, marked here or held by a role; the Discord banner only what the roles confirm (user,
// 2026-12-21). Invented data only.
describe('DocketRack', () => {
  it('wears what is marked earned and what the roles hold, with the rank and company', () => {
    setActivePinia(createPinia())
    const record = { irae: { on: true }, rkSergeant: { on: true }, _me: { co: 'co4' } }
    Object.assign(useDocket(), { status: 'ready', record, held: ['mors'], emoji: {} })
    const titles = mount(DocketRack).findAll('.rk').map((b) => b.attributes('title'))
    expect(titles).toContain('Mors Draconis') // a role, not marked
    expect(titles).toContain('Irae Draconis') // marked earned, no role
    expect(titles).toContain('Sergeant')
    expect(titles.length).toBe(4) // and the company
    setActivePinia(createPinia())
    Object.assign(useDocket(), { status: 'ready', record: {}, held: [], emoji: {} })
    expect(mount(DocketRack).find('.empty').text()).toContain('No honours earned yet')
  })

  it('hands the Discord banner only what the roles confirm', () => {
    setActivePinia(createPinia())
    const record = { irae: { on: true }, mors: { on: true }, _me: { co: 'co4' } }
    Object.assign(useDocket(), { status: 'ready', record, held: ['mors'], emoji: {} })
    const banner = mount(DocketRack).findComponent({ name: 'DocketBanner' })
    const keys = banner.props('worn').map((a) => a.k)
    expect(keys).toContain('mors')
    expect(keys).not.toContain('irae')
    // and says so (user, 2026-12-22)
    expect(banner.find('.bn-dialog .bn-note').text()).toContain('only what your Discord roles confirm')
  })

  it('wears a Totalum for the accolades it is made of, which stay earned', () => {
    setActivePinia(createPinia())
    const docket = useDocket()
    const record = { proLegionarii: { on: true }, proTechnicus: { on: true }, perLegionarii: { on: true } }
    Object.assign(docket, { status: 'ready', record, held: Object.keys(record), emoji: {} })
    const names = () =>
      mount(DocketRack)
        .findAll('.rk')
        .map((b) => b.attributes('title'))
        .sort()
    expect(names()).toStrictEqual(['Peritus Legionarii', 'Promethean Legionarii', 'Promethean Technicus'])
    docket.record = { ...record, proTotalum: { on: true } }
    docket.held = [...Object.keys(record), 'proTotalum']
    expect(names()).toStrictEqual(['Peritus Legionarii', 'Promethean Totalum'])
    expect(docket.summary.honours).toBe(4)
  })

  it('drops the ribbon of an accolade a higher one supersedes', () => {
    setActivePinia(createPinia())
    Object.assign(useDocket(), { status: 'ready', record: {}, held: ['ardens', 'cineres'], emoji: {} })
    expect(mount(DocketRack).findAll('.rk').map((b) => b.attributes('title'))).toStrictEqual(['Cineres Vigili'])
  })

  it('wears only the highest Draconis Medal held', () => {
    setActivePinia(createPinia())
    Object.assign(useDocket(), { status: 'ready', record: { dmCuprum: { n: 3 }, dmArgentum: { n: 1 } }, held: ['dmCuprum', 'dmArgentum'], emoji: {} })
    expect(mount(DocketRack).findAll('.rk').map((b) => b.attributes('title'))).toStrictEqual(['Argentum Draconis'])
  })

  it('gives Irae Draconis by class the Artefacts and Oaths no ribbon: they are not accolades', () => {
    setActivePinia(createPinia())
    const record = { irae: { on: true }, iraeLegionarii: { on: true }, art1: { on: true }, ruptura: { on: true } }
    Object.assign(useDocket(), { status: 'ready', record, held: Object.keys(record), emoji: {} })
    expect(mount(DocketRack).findAll('.rk')).toHaveLength(1)
  })

  it('keeps at least seven ribbons to a row, then widens with their number', () => {
    expect([1, 49, 50, 72, 82].map(cols)).toStrictEqual([7, 7, 8, 9, 10])
  })
})
