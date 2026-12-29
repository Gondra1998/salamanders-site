// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRoute: () => ({ params: {}, hash: '' }), useRouter: () => ({ replace: vi.fn() }) }))
vi.mock('../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(async () => ({})),
  putDocketRecord: vi.fn(async (_t, _r, v) => ({ version: v + 1 })),
  getDocketEarned: vi.fn(),
}))
import { getDocketRecord, putDocketRecord } from '../lib/buildsApi'
import { ALL } from '../lib/docket/rules'
import { useAuth } from '../stores/auth'
import { useDocket } from '../stores/docket'
import Docket from './Docket.vue'

// Invented ids and records only.
const member = (id) => ({ id, username: 'Test Brother One' })
let auth
beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  auth = useAuth()
  auth.member = member('111111111111111111')
  localStorage.clear()
  getDocketRecord.mockReset().mockResolvedValue({ record: { irae: { on: true } }, version: 2 })
})

describe('Docket', () => {
  it('offers the changes another device kept from being saved, to put back or leave out', async () => {
    const w = shallowMount(Docket)
    const docket = useDocket()
    Object.assign(docket, {
      status: 'ready',
      record: { irae: { note: 'there' }, _sr: { l: [] } },
      drafts: [
        {
          conflict: true,
          changes: {
            mors: { mine: { on: true } },
            irae: { mine: { note: 'here', fld: 1 } },
            _sr: { was: { l: [{ t: 'Scout' }] }, mine: { l: [{ t: 'Sergeant' }] } },
          },
        },
        { conflict: false, changes: { obsidio: { mine: { on: true } } } },
      ],
    })
    await flushPromises()
    const notice = () => w.find('.dk-conflict')
    expect(notice().text()).toContain('changed on another device')
    expect(w.find('.dk-clashes').text()).toContain('Irae Draconis (note), Service Record (entries).')
    expect(w.find('.dk-changes').text()).toBe('Your changes, 1 of 2, the oldest first: Mors Draconis (earned), Irae Draconis (note), Irae Draconis, Service Record (entries).')
    await notice().findAll('button')[0].trigger('click')
    expect(docket.record.mors).toEqual({ on: true })
    expect(docket.record.irae).toEqual({ note: 'here', fld: 1 })

    expect(notice().text()).toContain('could not be saved')
    expect(w.find('.dk-clashes').exists()).toBe(false)
    expect(w.find('.dk-changes').text()).toMatch(/^Your changes: \S/)
    await notice().findAll('button')[1].trigger('click')
    expect(docket.record.obsidio).toBeUndefined()
    expect(notice().exists()).toBe(false)
  })

  it('names the contest row to confirm again, and cuts a long list of changes short', async () => {
    const w = shallowMount(Docket)
    const docket = useDocket()
    const many = Object.fromEntries(ALL.slice(0, 12).map((a) => [a.k, { mine: { note: 'x' } }]))
    const rs = (v) => ({ rs: { 6: v } })
    Object.assign(docket, {
      status: 'ready',
      record: { rkCompanyAncient: { ...rs('2') } },
      drafts: [
        { conflict: true, changes: { rkCompanyAncient: { was: rs('20'), mine: { ...rs('20'), r: { 6: true } } } } },
        { conflict: true, changes: many },
      ],
    })
    await flushPromises()
    expect(w.find('.dk-changes').text()).toContain('Company Ancient (Heldrake slain)')
    expect(w.find('.dk-clashes').text()).toContain('Company Ancient (Heldrake slain)')
    expect(w.find('.dk-clashes').text()).toContain('tick')
    docket.dropDraft()
    await flushPromises()
    expect(w.find('.dk-changes').text()).toContain('and 4 more')
  })

  it('keeps a change made just before signing out for that account, and tells a record too large from a failed save', async () => {
    getDocketRecord.mockImplementation(async () => ({ record: { irae: { on: true } }, version: 2 }))
    const signIn = () => {
      const signedIn = { ...member('111111111111111111'), accessToken: 'invented-token', expiresAt: Date.now() + 1e6 }
      localStorage.setItem('salamanders-discord-member', JSON.stringify(signedIn))
      auth.member = signedIn
    }
    signIn()
    const w = shallowMount(Docket)
    const docket = useDocket()
    await flushPromises()
    docket.edit('mors', (e) => (e.on = true))
    auth.signOut() // the real one, as the Sign out button does
    await flushPromises()
    expect(docket.status).toBe('signin')
    expect(w.find('.dk-conflict').exists()).toBe(false)
    expect(putDocketRecord).not.toHaveBeenCalled()
    signIn()
    await flushPromises()
    expect(docket.record.mors).toBeUndefined()
    expect(w.find('.dk-conflict').text()).toContain('could not be saved')
    expect(w.find('.dk-changes').text()).toBe('Your changes: Mors Draconis (earned).')

    putDocketRecord.mockRejectedValueOnce(Object.assign(new Error('no'), { status: 413 }))
    await w.find('.dk-conflict button').trigger('click')
    await docket.flush()
    await flushPromises()
    expect(w.find('.dk-save').text()).toBe('Not saved: your record is too large. Undo the last change, or shorten your notes')
    putDocketRecord.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    docket.undoLast()
    await docket.flush()
    await flushPromises()
    expect(w.find('.dk-save').text()).toContain('it retries with your next change')
  })

  it('loads again when another account takes over or the member signs out', async () => {
    const load = vi.spyOn(useDocket(), 'load').mockResolvedValue()
    shallowMount(Docket)
    expect(load).toHaveBeenCalledTimes(1)
    auth.member = member('222222222222222222')
    await flushPromises()
    expect(load).toHaveBeenCalledTimes(2)
    auth.member = null
    await flushPromises()
    expect(load).toHaveBeenCalledTimes(3)
  })
})
