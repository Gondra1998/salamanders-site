// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { getDocketRecord } from '../../lib/buildsApi'
import { useDocket } from '../../stores/docket'
import { BY } from '../../lib/docket/rules'
import DocketSettings from './DocketSettings.vue'
import DocketHold from './DocketHold.vue'
import DocketOverview from './DocketOverview.vue'
import { MAX_SAVE_BYTES } from '../../lib/docket/backup'
import { MAX_RECORD_BYTES } from '../../../server/src/docketHandler.js'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

// Invented ids and records only.
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})
const settings = (record = {}) => {
  docket.record = record
  return mount(DocketSettings)
}
const button = (w, text) => w.findAll('button').find((b) => b.text() === text)

describe('DocketSettings', () => {
  it('has no applicant field: the Discord login signs', () => {
    expect(settings().text()).not.toContain('Applicant')
  })

  it('shows the company of the Discord role, with nothing to choose', () => {
    docket.me = { name: 'Brother Test', company: 3 }
    const w = settings({ _me: { co: 'co3' } })
    expect(w.find('.dk-company').text()).toContain('3rd Pyroclasts')
    expect(w.find('.dk-company select').exists()).toBe(false)
    docket.me = { name: 'Brother Test', company: null }
    expect(settings().find('.dk-company').text()).toContain('No company role')
  })

  it('shows Deathwatch service from the record (set from the roles), with nothing to tick', () => {
    expect(settings({ _me: { dw: true } }).find('.dk-dw').text()).toContain('Currently serving')
    const w = settings({ _me: {} })
    expect(w.find('.dk-dw').text()).toContain('Not serving')
    expect(w.find('.dk-dw input').exists()).toBe(false)
  })

  it('shows Nitro from the Discord account, and lets a said Nitro go back to it', async () => {
    expect(settings({ _me: { nitro: true } }).find('.dk-nitro').text()).toContain('4,000')
    expect(settings({ _me: {} }).find('.dk-nitro').text()).toContain('2,000')
    const w = settings({ _me: { nitro: true, nitroSaid: true } })
    expect(w.find('.dk-nitro input').exists()).toBe(false)
    await w.find('.dk-nitro button').trigger('click')
    expect(docket.record._me.nitroSaid).toBeUndefined()
  })

  it('adds a table, fills it in and removes it again', async () => {
    const w = settings()
    await button(w, 'Add table').trigger('click')
    const row = () => w.find('.dk-table')
    await row().find('input').setValue('Mors Table')
    await row().find('.dk-url input').setValue(LINK)
    await row().find('select').setValue('numquam')
    expect(docket.record._me.tables).toEqual([{ n: 'Mors Table', u: LINK, for: 'numquam' }])
    w.findAllComponents(DocketHold)
      .find((h) => h.attributes('aria-label') === 'Hold to remove Mors Table')
      .vm.$emit('done')
    await w.vm.$nextTick()
    expect(docket.record._me.tables).toBeUndefined()
    expect(w.find('.dk-table').exists()).toBe(false)
  })

  it('folds each table to its name and post, and opens the one just added', async () => {
    const w = settings({ _me: { tables: [{ n: 'Mors Table', u: LINK, for: 'numquam' }, { for: '_dm' }] } })
    const rows = () => w.findAll('.dk-table')
    expect(rows().map((r) => [r.element.open, r.find('summary').text()])).toEqual([
      [false, `Mors Table · ${BY.numquam.n}`],
      [false, 'Table 2 · Draconis Medal application · No link yet'],
    ])
    await button(w, 'Add table').trigger('click')
    expect(rows().map((r) => r.element.open)).toEqual([false, false, true])
    expect(rows()[2].find('summary').text()).toBe('Table 3 · No post chosen · No link yet')
  })

  it('offers every card and the Draconis Medal application as the post a table is for', async () => {
    const w = settings({ _me: { tables: [{}] } })
    const values = w.findAll('.dk-table option').map((o) => o.attributes('value'))
    expect(values).toContain('_dm')
    expect(values).toContain('numquam')
  })

  it('restores a Docket backup whole, and refuses anything else (an old Service Record backup too)', async () => {
    const w = settings({ irae: { on: true } })
    const box = () => w.find('textarea[aria-label="Docket backup"]')
    const bring = () => w.findAll('button').find((b) => b.text() === 'Restore backup')
    for (const bad of ['not json', '[1,2]', 'null', JSON.stringify({ numquam: { on: true } })]) {
      await box().setValue(bad)
      await bring().trigger('click')
      expect(w.findAll('.dk-msg').at(-1).text()).toContain("isn't a Docket backup")
      expect(docket.record).toEqual({ irae: { on: true } })
    }
    await box().setValue(JSON.stringify({ numquam: { on: true }, _docket: 1 }))
    await bring().trigger('click')
    expect(docket.record).toEqual({ numquam: { on: true } })
    expect(w.findAll('.dk-msg').at(-1).text()).toContain('Undo')
  })

  describe('a backup that cannot be used', () => {
    const importText = async (w, text) => {
      await w.find('textarea[aria-label="Docket backup"]').setValue(text)
      await button(w, 'Restore backup').trigger('click')
      return w.findAll('.dk-msg').at(-1).text()
    }
    const bytes = (v) => new TextEncoder().encode(JSON.stringify(v)).length

    it.each([
      ['a history that is no list', { _docket: 1, _sr: { l: {} } }, 'Service Record'],
      ['a history entry that is nothing', { _docket: 1, _sr: { l: [null] } }, 'Service Record'],
      ['a medal history that is no list', { _docket: 1, _dm: { h: {} } }, 'Draconis Medals'],
      ['runs that are no list', { _docket: 1, irae: { runs: { 0: {} } } }, 'Irae Draconis'],
      ['reports that are no list', { _docket: 1, rkBattleBrother: { ll: { 3: 'x' } } }, 'Battle Brother'],
      ['a card that is no object', { _docket: 1, irae: true }, 'Irae Draconis'],
      ['ticks that are no object', { _docket: 1, irae: { m: 'all' } }, 'Irae Draconis'],
      ['a team that is no text', { _docket: 1, irae: { team: 3 } }, 'Irae Draconis'],
      ['a count no list can have', { _docket: 1, irae: { n: 2.5 } }, 'Irae Draconis'],
      ['a date that does not exist', { _docket: 1, irae: { on: true, date: '2026-02-30' } }, 'Irae Draconis'],
      ['a date written another way', { _docket: 1, _me: { coSince: '1.2.2026' } }, 'Settings'],
      ['an appointment without a real date', { _docket: 1, _sr: { l: [{ k: 'rkScout', from: 'May' }] } }, 'Service Record'],
      ['an earned mark that is a word', { _docket: 1, irae: { on: 'false' } }, 'Irae Draconis'],
      ['a star that is a number', { _docket: 1, irae: { pin: 1 } }, 'Irae Draconis'],
      ['a requirement tick that is a word', { _docket: 1, rkCompanyAncient: { r: { 6: 'false' } } }, 'Company Ancient'],
      ['an operation tick that is a word', { _docket: 1, irae: { m: { 0: 'true' } } }, 'Irae Draconis'],
      ['a proctor tick that is an object', { _docket: 1, irae: { pr: { 0: {} } } }, 'Irae Draconis'],
      ['two months with one id', { _docket: 1, _dm: { h: [{ id: 'a', mo: 'May' }, { id: 'a', mo: 'June' }] } }, 'Draconis Medals'],
      ['a run with a tick that is a word', { _docket: 1, irae: { runs: [{ m: { 0: 'false' } }] } }, 'Irae Draconis'],
      ['a class with a tick that is a word', { _docket: 1, irae: { byCls: { Tactical: { m: { 0: 'no' } } } } }, 'Irae Draconis'],
      ['a later version', { _docket: 2, irae: { on: true } }, 'version'],
      ['a version that is no number', { _docket: true, irae: { on: true } }, 'version'],
    ])('refuses %s and leaves everything as it was', async (_, backup, says) => {
      const w = settings({ irae: { on: true } })
      Object.assign(docket, { version: 4, undo: ['{}'], save: 'error' })
      const before = JSON.stringify(docket.$state)
      const flush = vi.spyOn(docket, 'touched')
      const msg = await importText(w, JSON.stringify(backup))
      expect(msg).toContain(says)
      expect(msg).toContain('Nothing changed')
      expect(JSON.stringify(docket.$state)).toBe(before)
      expect(flush).not.toHaveBeenCalled()
    })

    it('takes a record that just fits a save, counted in bytes, and refuses one byte more', async () => {
      const w = settings()
      docket.version = 12
      const record = { irae: { note: '' } }
      const room = MAX_SAVE_BYTES - bytes({ record, version: 12 })
      record.irae.note = 'ü'.repeat(Math.floor(room / 2)) + 'x'.repeat(room % 2)
      expect(bytes({ record, version: 12 })).toBe(MAX_SAVE_BYTES)
      const over = { irae: { note: record.irae.note + 'x' } }
      expect(await importText(w, JSON.stringify({ ...over, _docket: 1 }))).toContain('too large')
      expect(docket.record).toEqual({})
      expect(docket.save).toBe('saved')
      expect(await importText(w, JSON.stringify({ ...record, _docket: 1 }))).toContain('Restored')
      expect(docket.record).toEqual(record)
    })

    it('puts a backup off while the roles are being read again, and says so', async () => {
      const w = settings({ irae: { on: true } })
      Object.assign(docket, { stale: true })
      const answer = { record: {}, version: 0, held: [], tracked: [], me: null } // the server has no member list
      getDocketRecord.mockResolvedValueOnce(answer).mockResolvedValueOnce({ ...answer, me: { name: 'Test Brother', company: null } })
      const msg = await importText(w, JSON.stringify({ _docket: 1, mors: { on: true } }))
      expect(msg).toBe('We couldn’t verify your Discord membership. Try importing again in a moment. Nothing changed.')
      expect(docket.record).toEqual({ irae: { on: true } })
      expect(w.find('textarea[aria-label="Docket backup"]').element.value).toContain('mors') // still there to try again
      await flushPromises()
      await button(w, 'Restore backup').trigger('click')
      expect(docket.record.mors).toBeUndefined() // still no list, and asked for again
      expect(w.text()).toContain('verify your Discord membership')
      await flushPromises()
      await button(w, 'Restore backup').trigger('click')
      expect(docket.record.mors).toEqual({ on: true })
    })

    it('has the limit of the server', () => expect(MAX_SAVE_BYTES).toBe(MAX_RECORD_BYTES))
  })

  it('restores an older backup with fields it does not know, in one Undo', async () => {
    const old = {
      _me: { co: 'co3', coSince: '2025-02-01', roles: [], tables: [{ n: 'Test table', u: LINK, for: 'irae' }] },
      _dm: { h: [{ y: '2025', mo: 'March', p: '40*', u: '', x: '⭐' }], c: { ops: 3 }, t: [0, 1, 2] },
      _sr: { l: [{ k: 'rkScout', from: '2025-01-01' }, { t: 'Quartermaster', from: '' }] },
      _toc: { raw: 'an older field' },
      mors: { on: false, pin: true, m: { 0: true, 1: false }, r: { 0: null }, byCls: { Tactical: { m: { 2: true } } } },
      irae: { on: true, date: '', n: 1, runs: [{ t: 'Test Brother One', d: '2025-03-01', u: '' }], cl_n: {}, ft: 1 },
      crux: { r: {}, rl: { 0: LINK }, later: { any: ['thing'] } },
      somethingNew: 7,
    }
    const w = settings({ numquam: { on: true } })
    await w.find('textarea[aria-label="Docket backup"]').setValue(JSON.stringify({ ...old, _docket: 1 }))
    await button(w, 'Restore backup').trigger('click')
    // whole, without the backup's mark; its March of 40 points is counted on the medal's card, which it left out (Codex 11, 2026-12-30)
    // and a null is a field left out (Codex 15)
    expect(docket.record).toEqual({ ...old, mors: { ...old.mors, r: {} }, dmAes: { n: 1, cl_n: {} } })
    expect(() => mount(DocketOverview)).not.toThrow()
    docket.undoLast()
    expect(docket.record).toEqual({ numquam: { on: true } })
  })

  it('gives nobody a rank or a company through a backup', async () => {
    const w = settings()
    Object.assign(docket, { tracked: ['rkCaptain', 'rkSergeant'], held: ['rkSergeant'], me: { company: 3 } })
    const backup = { _docket: 1, _me: { co: 'co1' }, rkCaptain: { on: true }, rkPyreGuard: { on: true }, irae: { on: true } }
    await w.find('textarea[aria-label="Docket backup"]').setValue(JSON.stringify(backup))
    await button(w, 'Restore backup').trigger('click')
    expect(docket.rules.topRank().k).toBe('rkSergeant')
    expect(docket.record._me.co).toBe('co3')
    expect(docket.verified.has('irae')).toBe(false) // ticked by the member, not proven by a role
  })

  it('writes the honours list', async () => {
    const list = settings({ numquam: { on: true } })
    await button(list, 'Write my honours list').trigger('click')
    expect(list.emitted('post')[0][0].title).toBe('Honours list')
  })
})
