// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useRoster } from '../../stores/roster'
import DocketTeam from './DocketTeam.vue'

vi.mock('../../lib/buildsApi', () => ({}))

// Invented names and ids only.
const A = { id: '400000000000000001', name: 'Firedrake Alpha', company: 1 }
const B = { id: '400000000000000002', name: 'Firedrake Beta, 1st Co.', company: 1 }
const field = (value = '') => {
  const w = mount(DocketTeam, { props: { value } })
  const input = w.find('input')
  return { w, input, type: (t) => input.setValue(t), press: (key) => input.trigger('keydown', { key }) }
}
const last = (w) => w.emitted('change')?.at(-1)[0]

beforeEach(() => {
  setActivePinia(createPinia())
  Object.assign(useRoster(), { status: 'ready', roster: { branches: [{ rows: [{ members: [A, B] }] }] } })
})

describe('DocketTeam', () => {
  it('turns a typed name into the member’s mention: by click, or with the arrows and Enter', async () => {
    const { w, type, press } = field('@guest')
    await type('fire')
    expect(w.findAll('[role=option]').map((x) => x.text())).toEqual([A.name, B.name])
    await w.findAll('[role=option]')[0].trigger('click')
    expect(last(w)).toBe(`@guest, <@${A.id}>`)
    await type('fire')
    await press('ArrowDown')
    await press('Enter')
    expect(last(w)).toBe(`@guest, <@${B.id}>`)
  })

  it('shows members by name, does not offer them again, and takes them out', async () => {
    const { w, type, press } = field(`<@${A.id}>, <@${B.id}>`)
    expect(w.findAll('.dk-team-list span').map((x) => x.text())).toEqual([A.name, B.name])
    await type('fire')
    expect(w.findAll('[role=option]')).toHaveLength(0)
    await type('')
    await w.find(`[aria-label="Remove ${A.name}"]`).trigger('click')
    expect(last(w)).toBe(`<@${B.id}>`)
    await press('Backspace')
    expect(last(w)).toBe(`<@${A.id}>`)
  })

  it('takes no more names than max, and the field goes once they are named', async () => {
    const w = mount(DocketTeam, { props: { value: '@guest', max: 2 } })
    await w.find('input').setValue('@one, @two')
    await w.find('input').trigger('keydown', { key: 'Enter' })
    expect(last(w)).toBe('@guest, @one')
    await w.setProps({ value: last(w) })
    expect(w.find('input').exists()).toBe(false)
    await w.find('[aria-label="Remove @one"]').trigger('click')
    await w.setProps({ value: last(w) })
    expect(w.find('input').exists()).toBe(true)
  })

  it('keeps what is typed when the field is left: the one member it means, else the text', async () => {
    const { w, input, type } = field()
    await type('beta')
    await input.trigger('blur')
    expect(last(w)).toBe(`<@${B.id}>`)
    await type('A Guest')
    await input.trigger('blur')
    expect(last(w)).toBe('A Guest')
  })

  it('is a plain text field without the roster', async () => {
    useRoster().roster = null
    useRoster().load = vi.fn()
    const { w, type, press } = field()
    await type('@one, @two')
    await press('Enter')
    expect(last(w)).toBe('@one, @two')
  })
})
