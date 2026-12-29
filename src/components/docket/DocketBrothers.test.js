// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import DocketBrothers from './DocketBrothers.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
  getRoster: vi.fn(),
}))

let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})
const button = (w, text, n = 0) => w.findAll('button').filter((b) => b.text() === text)[n]
const U = 'https://discord.com/channels/9/9/9'

describe('DocketBrothers', () => {
  it('adds brothers in their group and stops at the group’s limit', async () => {
    const w = mount(DocketBrothers, { props: { k: 'domMinister' } })
    for (let i = 0; i < 4; i++) await button(w, '+ Add brother', 0).trigger('click')
    expect(w.findAll('.dk-bros-group')[0].text()).toContain('4 / 4')
    expect(w.findAll('.dk-bros-group')[0].text()).not.toContain('Add brother')
    expect(docket.record.domMinister.mb.filter((b) => b.home)).toHaveLength(4)
  })

  it('four operations, each a mission, a class and its report, make a full set', async () => {
    docket.record = { domMinister: { mb: [{ w: 'A', home: true }] } }
    const w = mount(DocketBrothers, { props: { k: 'domMinister' } })
    const ops = w.findAll('.dk-bro-op')
    expect(ops).toHaveLength(4)
    for (const [j, op] of ops.entries()) {
      const [mission, cls] = op.findAll('select')
      await mission.setValue(String([0, 1, 8, 9][j]))
      await cls.setValue(j < 2 ? 'Principii' : 'Legionarii')
      const link = op.find('input')
      await link.setValue(U + j)
      await link.trigger('change')
      if (j === 2) expect(w.find('.dk-bro-n').text()).toBe('3 / 4 operations')
    }
    expect(docket.record.domMinister.mb[0].ops[3]).toStrictEqual({ m: 9, c: 'Legionarii', u: U + 3 })
    expect(w.findAll('.dk-bros-group')[0].text()).toContain('1 / 1 full set')
    // Vox Liberatis is offered nowhere: it has no enemy
    expect(ops[0].findAll('option').map((o) => o.text())).not.toContain('Vox Liberatis')
    // emptying a field keeps the place of the others
    await ops[1].findAll('select')[1].setValue('')
    expect(docket.record.domMinister.mb[0].ops[1]).toStrictEqual({ m: 1, u: U + 1 })
    expect(w.findAll('.dk-bros-group')[0].text()).toContain('0 / 1 full set')
  })
})
