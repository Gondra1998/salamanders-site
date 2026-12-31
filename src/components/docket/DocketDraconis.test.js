// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { getDocketRecord, putDocketRecord } from '../../lib/buildsApi'
import { useDocket } from '../../stores/docket'
import DocketDraconis from './DocketDraconis.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})

describe('DocketDraconis', () => {
  it('Granted adds the month once; pressing again updates that month', async () => {
    const w = mount(DocketDraconis)
    // enough points for a medal: raise the first count until the Granted button shows
    const k = docket.engine.DSTATS[0][0]
    docket.mutate((en) => (en.DM().c[k] = 50))
    await w.vm.$nextTick()
    const granted = () => w.findAll('button').find((b) => b.text() === 'Record granted medal')
    expect(granted().attributes('disabled')).toBeUndefined()
    await granted().trigger('click')
    await granted().trigger('click')
    expect(docket.record._dm.h).toHaveLength(1)
    expect(w.find('.dm-msg').text()).toContain('Updated')
  })

  // Codex, 2026-12-30: the import takes a year as a number, and the month was then added a second time
  it('knows a month whose year was imported as a number: updated, one year, named as a twin', async () => {
    vi.useFakeTimers({ now: new Date(2026, 6, 15), toFake: ['Date'] })
    const L = 'https://discord.com/channels/1/2/3'
    const row = (y, p) => ({ y, mo: 'July', p, u: L, x: '' })
    docket.record = { _dm: { month: 'July', h: [row(2026, 45)] } }
    docket.mutate((en) => (en.DM().c[docket.engine.DSTATS[0][0]] = 50))
    const w = mount(DocketDraconis)
    await w.findAll('button').find((b) => b.text() === 'Record granted medal').trigger('click')
    expect(w.find('.dm-msg').text()).toContain('Updated')
    expect(docket.record._dm.h).toEqual([{ id: 'July 2026 0', ...row('2026', String(docket.engine.dmCalc(docket.engine.DM()).total)) }])
    docket.record = { _dm: { h: [row('2026', '45'), row(2026, 63)] } }
    expect(docket.engine.dmYears().map(([y, rs]) => [y, rs.length])).toEqual([['2026', 2]])
    vi.useRealTimers()
  })

  it('shows a month as one line, its fields only after Edit; a month added opens at once', async () => {
    docket.record = { _dm: { h: [{ y: '2026', mo: 'January', p: '63', u: 'https://discord.com/channels/1/2/3', x: '' }] } }
    const w = mount(DocketDraconis, { attachTo: document.body, props: { view: 'history' } })
    await w.vm.$nextTick()
    expect(w.find('.dm-line').text()).toMatch(/January 2026.*Argentum Draconis.*63 pts.*Open post/)
    expect(w.find('.dm-edit').exists()).toBe(false)
    const edit = w.find('.dm-editbtn')
    await edit.trigger('click')
    expect([edit.text(), edit.attributes('aria-expanded'), w.findAll('.dm-edit input').length]).toEqual(['Done', 'true', 4])
    await w.findAll('button').find((b) => b.text() === 'Add month').trigger('click')
    await w.vm.$nextTick()
    expect(w.findAll('.dm-edit')).toHaveLength(1) // one at a time: the new month
    expect(document.activeElement.closest('.dm-edit')).not.toBeNull()
    expect(docket.record._dm.h).toHaveLength(2)
    w.unmount()
  })

  it('shows four views as tabs, arrow keys moving between them; the medals and the rules count from the same tiers', async () => {
    docket.adopt({ _dm: { h: [{ y: '2026', mo: 'January', p: '63', u: '', x: '' }, { y: '2026', mo: 'February', p: '105', u: '', x: '' }] } }, 1)
    const w = mount(DocketDraconis, { attachTo: document.body })
    const tabs = () => w.findAll('[role="tab"]')
    expect(tabs().map((t) => [t.text(), t.attributes('aria-selected')])).toEqual([
      ['Monthly reportReport', 'true'],
      ['Medal historyHistory', 'false'],
      ['Medals earnedMedals', 'false'],
      ['Scoring rulesRules', 'false'],
    ])
    // no medal yet: the score says so, and nothing can be recorded
    expect([w.find('.dm-mname').text(), w.find('.dm-next').text()]).toEqual(['No medal yet', '20 points to Cuprum Draconis'])
    expect(w.findAll('button').find((b) => b.text() === 'Record granted medal').attributes('disabled')).toBeDefined()
    // Stratagems as a table: frequency down, difficulty across
    expect(w.findAll('.dm-colhead').map((c) => c.text())).toEqual(['Substantial', 'Absolute'])
    expect(w.findAll('.dm-rowhead').map((c) => c.text())).toEqual(['Daily', 'Weekly', 'Custom'])
    await tabs()[0].trigger('keydown', { key: 'ArrowRight' })
    await tabs()[1].trigger('keydown', { key: 'ArrowRight' })
    expect(w.emitted('update:view').map((x) => x[0])).toEqual(['history', 'medals'])
    await w.setProps({ view: 'medals' })
    expect(w.findAll('.dm-tier').map((t) => t.find('b').text())).toEqual(['Cuprum ×0', 'Aes ×0', 'Argentum ×1', 'Aureum ×0', 'Infinitus ×1'])
    expect(w.find('.dm-earned .dm-sub').text()).toBe('2 medals · 2 of 5 tiers')
    // the latest month first; its pencil opens it in the history
    expect(w.find('.dm-recent .dm-when').text()).toBe('February 2026')
    await w.find('.dm-recent .dm-editbtn').trigger('click')
    expect(w.emitted('update:view').at(-1)).toEqual(['history'])
    await w.setProps({ view: 'rules' })
    expect(w.findAll('.dm-tierlist li').map((l) => l.text())).toEqual([
      'Cuprum Draconis20–39 pts',
      'Aes Draconis40–59 pts',
      'Argentum Draconis60–79 pts',
      'Aureum Draconis80–99 pts',
      'Infinitus Draconis100+ pts',
    ])
    w.unmount()
  })

  // Codex 13, 2026-12-30: a note at a month without points took two medals counted by hand and their post; the overview said 0 medals
  it('leaves medals counted by hand alone while the history holds none, and says how many there are', async () => {
    const byHand = { n: 2, cl_n: { 0: 'https://discord.com/channels/1/3/7' } }
    docket.record = { dmCuprum: { ...byHand } }
    const w = mount(DocketDraconis, { attachTo: document.body, props: { view: 'medals' } })
    const said = () => [w.find('.dm-tier b').text(), w.find('.dm-earned .dm-sub').text()]
    expect(said()).toEqual(['Cuprum ×2', '2 medals · 1 of 5 tiers'])
    await w.setProps({ view: 'history' })
    await w.findAll('button').find((b) => b.text() === 'Add month').trigger('click')
    await w.vm.$nextTick()
    const field = (x) => w.findAll('.dm-edit label').find((l) => l.text().startsWith(x)).find('input')
    await field('Note').setValue('a note')
    expect([docket.record._dm.h[0].x, docket.record.dmCuprum]).toEqual(['a note', byHand])
    await field('Granted points').setValue('45')
    expect([docket.record.dmCuprum, docket.record.dmAes.n]).toEqual([{ ...byHand, n: 0 }, 1]) // the first medal: from here on it counts them
    await w.setProps({ view: 'medals' })
    expect(said()).toEqual(['Cuprum ×0', '1 medal · 1 of 5 tiers'])
    w.unmount()
  })

  // Codex 23, 2026-12-31: the month typed at was gone with the other device's record, the next one took its place under the cursor, and
  // what was typed on was saved there
  it.each(['its own month', 'another month'])('never lets typing go on in another month when a conflict took out %s', async (gone) => {
    const month = (mo) => ({ id: mo, y: '2026', mo, p: '25', u: '', x: '' })
    const h = ['January', 'February', 'March'].map(month)
    docket.adopt({ _dm: { h } }, 1)
    const w = mount(DocketDraconis, { attachTo: document.body, props: { view: 'history' } })
    await w.findAll('.dm-editbtn').find((b) => b.attributes('aria-label') === 'Edit February 2026').trigger('click')
    const note = () => w.findAll('.dm-edit label').find((l) => l.text().startsWith('Note'))?.find('input').element
    let refuse
    putDocketRecord.mockReturnValueOnce(new Promise((_, no) => (refuse = no)))
    getDocketRecord.mockResolvedValue(null)
    docket.edit('mors', (x) => (x.pin = true))
    const saving = docket.flush()
    await w.vm.$nextTick()
    const typed = note()
    typed.focus()
    typed.value = 'Tactical'
    typed.dispatchEvent(new Event('input', { bubbles: true }))
    const left = h.filter((r) => r.mo !== (gone === 'its own month' ? 'February' : 'January'))
    refuse(Object.assign(new Error('no'), { status: 409, body: { record: { _dm: { h: left } }, version: 2 } }))
    await saving
    await w.vm.$nextTick()
    const at = document.activeElement
    if (gone === 'its own month') expect([at, note()]).toEqual([document.body, undefined])
    else expect([at === typed, note() === typed]).toEqual([true, true]) // moved up a place: the same month, the same field
    if (at.matches('input')) {
      at.value += ' on'
      at.dispatchEvent(new Event('change', { bubbles: true }))
    }
    expect(docket.record._dm.h.filter((r) => r.mo !== 'February').every((r) => r.x === '')).toBe(true)
    // what was typed waits in the draft; put back, the month is there again, its fields open
    expect(docket.draft.changes._dm.mine.h.find((r) => r.mo === 'February').x).toBe('Tactical')
    docket.restoreDraft()
    await w.vm.$nextTick()
    expect([docket.record._dm.h.find((r) => r.mo === 'February').x, note().value]).toEqual(['Tactical', 'Tactical'])
    w.unmount()
  })

  it('warns where two months share a month and year', async () => {
    docket.record = { _dm: { h: [{ y: '2026', mo: 'March', p: '40', u: '', x: '' }, { y: '2026', mo: 'March', p: '22', u: '', x: '' }] } }
    const w = mount(DocketDraconis, { props: { view: 'history' } })
    await w.find('.dm-editbtn').trigger('click')
    expect(w.find('.dm-twin').text()).toBe('March 2026 already has a medal: one a month.')
  })

  it('takes a siege run as the wave it reached, a point for every five waves, past 25 too', async () => {
    // the counters before: Wave 15 once and Wave 25 twice become three runs
    docket.record = { _dm: { c: { s15: 1, s25: 2, s5: 0, wn: 1 } } }
    const w = mount(DocketDraconis, { attachTo: document.body })
    expect(docket.engine.DM().w).toEqual([25, 25, 15])
    expect(docket.engine.dmCalc(docket.engine.DM()).total).toBe(3 + 13)
    await w.find('#dm-newwave').setValue('37')
    await w.find('.dm-addwave').trigger('submit')
    expect([docket.record._dm.w, 's15' in docket.record._dm.c]).toEqual([[25, 25, 15, 37], false]) // the first change files them
    expect(w.findAll('.dm-wave .dm-w').map((x) => x.text())).toEqual(['5 pts', '5 pts', '3 pts', '7 pts'])
    expect(docket.engine.dmText(docket.engine.DM())).toContain('> -# Siege Mode Wave 37: **(7 pts)**')
    // emptied or removed, a run goes; nothing typed adds none
    await w.findAll('.dm-wave input')[0].setValue('')
    await w.findAll('.dm-wave input')[0].trigger('change')
    await w.find('[aria-label="Remove run 1"]').trigger('click')
    await w.find('.dm-addwave').trigger('submit')
    expect(docket.record._dm.w).toEqual([15, 37])
    w.unmount()
  })
})
