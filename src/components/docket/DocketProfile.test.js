// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useAuth } from '../../stores/auth'
import { useDocket } from '../../stores/docket'
import DocketProfile from './DocketProfile.vue'

// Invented ids and records only.
let docket
beforeEach(() => {
  setActivePinia(createPinia())
  vi.stubGlobal('fetch', vi.fn())
  useAuth().member = { id: '300000000000000001', username: 'Brother Test', isMember: true }
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {}, emoji: {} })
})

describe('DocketProfile', () => {
  it('shows the name, rank, company emblem and the honours earned', () => {
    docket.emoji = { Co1stFiredrakes: { id: '400000000000000001', animated: false } }
    docket.record = { _me: { co: 'co1' }, rkScout: { on: true }, numquam: { on: true } }
    docket.me = { name: 'Sergeant Test', company: 1 } // the guild's name wins over the account's
    const w = mount(DocketProfile)
    expect(w.find('.pf-name').text()).toBe('Sergeant Test')
    expect(w.find('.pf-rank').text()).toBe('Scout')
    expect(w.find('.pf-co').text()).toContain('Firedrakes')
    expect(w.find('.pf-emblem img').attributes('src')).toContain('/emojis/400000000000000001.webp')
    expect(w.find('.pf-n').text()).toBe('1')
  })

  it('shows the Discord picture when the member has one', () => {
    docket.emoji = { Co1stFiredrakes: { id: '400000000000000001', animated: false } }
    docket.record = { _me: { co: 'co1' } }
    docket.me = { name: 'Brother Test', avatar: 'https://cdn.test/a.png?size=64', company: 1 }
    const imgs = mount(DocketProfile).findAll('.pf-emblem img')
    expect(imgs.map((i) => i.attributes('src'))).toStrictEqual(['https://cdn.test/a.png?size=256'])
  })

  it('counts as in progress what the member began, not what a rank or an accolade meets in part', () => {
    const ops = (n) => ({ m: Object.fromEntries([...Array(n)].map((_, i) => [i, true])) })
    const held = Object.fromEntries(['rkSergeant', 'proLegionarii', 'proSignifer', 'perLegionarii'].map((k) => [k, { on: true, date: '2025-01-01' }]))
    const tally = (record) => {
      docket.record = { _me: { co: 'co3', coSince: '2025-01-01' }, ...record }
      return mount(DocketProfile).findAll('.pf-n').map((n) => n.text())
    }
    expect(tally(held)).toEqual(['3', '0', '0'])
    expect(tally({ ...held, irae: ops(5), numquam: ops(5), domLegionarii: ops(1), aeternum: ops(13) })).toEqual(['3', '4', '0'])
  })

  it('adds up the Draconis medals', () => {
    docket.record = { dmCuprum: { n: 2 }, dmArgentum: { n: 3 } }
    expect(mount(DocketProfile).find('.is-medals .pf-n').text()).toBe('5')
  })

  it('stands on an empty record: the initial, no rank or company, nothing earned', () => {
    const w = mount(DocketProfile)
    expect(w.find('.pf-emblem').text()).toBe('B')
    expect(w.find('.pf-rank').exists()).toBe(false)
    expect(w.find('.pf-co').exists()).toBe(false)
    expect(w.findAll('.pf-n').map((n) => n.text())).toStrictEqual(['0', '0', '0'])
  })
})
