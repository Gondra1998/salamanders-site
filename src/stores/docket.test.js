import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fc from 'fast-check'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('../lib/buildsApi', () => ({
  getDocketEarned: vi.fn(),
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
}))
vi.mock('./auth', () => ({ useAuth: () => auth }))
import { getDocketRecord, getDocketReference, putDocketRecord } from '../lib/buildsApi'
import { contestOf } from '../lib/docket/contest'
import { MAX_SAVE_BYTES, saveBytes } from '../lib/docket/backup'
import { BY } from '../lib/docket/rules'
import { FOE, MISSIONS } from '../lib/docket/catalogue'
import { SAVE_DELAY_MS, useDocket } from './docket'

// Invented data only.
let auth
const refusal = (status, body = null) => Object.assign(new Error('no'), { status, body })

// The server names the member in every answer, or says null.
const me = { name: 'Brother Test', company: null }
beforeEach(() => {
  setActivePinia(createPinia())
  auth = { token: 'invented-token' }
  vi.useFakeTimers()
  getDocketRecord.mockResolvedValue({ record: { irae: { on: true } }, version: 2, me })
  getDocketReference.mockResolvedValue({ emoji: { Irae: { id: '400000000000000001', animated: false } }, links: {} })
  putDocketRecord.mockImplementation(async (_t, _r, v) => ({ version: v + 1 }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

// Phase 8.1: whether a card is in progress is worked out from the record each time, and never kept in it.
describe('in progress', () => {
  it('follows Undo, a reload and an import', async () => {
    getDocketRecord.mockResolvedValue({ record: {}, version: 2, me })
    const d = useDocket()
    await d.load()
    const status = () => d.rules.status(BY.numquam)
    expect(status()).toBe('open')
    d.edit('numquam', (x) => (x.pin = true))
    expect(status()).toBe('open')
    d.edit('numquam', (x) => (x.m = { 0: true }))
    expect(status()).toBe('prog')
    d.undoLast()
    expect(status()).toBe('open')
    d.edit('numquam', (x) => (x.l = { 0: 'pending' }))
    await d.flush()
    expect(putDocketRecord.mock.lastCall[1].numquam).toEqual({ pin: true, l: { 0: 'pending' } }) // nothing but what was entered
    getDocketRecord.mockResolvedValue({ record: putDocketRecord.mock.lastCall[1], version: 3, me })
    await d.load()
    expect(status()).toBe('prog')
    d.edit('numquam', (x) => delete x.l[0])
    expect([d.record.numquam, status()]).toEqual([{ pin: true, l: {} }, 'open'])
    d.replace({ numquam: { m: {}, r: {}, team: '', runs: [] }, obsidio: { u: 'https://discord.com/channels/1/2/3' } })
    expect([status(), d.rules.status(BY.obsidio)]).toEqual(['open', 'prog'])
  })
})

// Phase 8.3
describe('the Build class of Peritus Comperio', () => {
  const K = 'perComperio'
  const opened = async (record, version = 2) => {
    getDocketRecord.mockResolvedValue({ record, version, me })
    const d = useDocket()
    await d.load()
    return d
  }

  it('is saved alone, read again and undone', async () => {
    const own = { m: { 0: true }, rl: { 2: 'pending' } }
    const d = await opened({ [K]: own, perPrincipii: { on: true } })
    const met = () => d.rules.rOn(BY[K], 2)
    d.edit(K, (x) => (x.cls = 'Heavy'))
    await d.flush()
    expect(putDocketRecord.mock.lastCall[1]).toEqual({ [K]: { ...own, cls: 'Heavy' }, perPrincipii: { on: true } })
    await opened(putDocketRecord.mock.lastCall[1], 3)
    expect([d.record[K].cls, met()]).toEqual(['Heavy', true])
    d.edit(K, (x) => (x.cls = 'Sniper'))
    expect(met()).toBe(false)
    d.undoLast()
    expect([d.record[K], met()]).toEqual([{ ...own, cls: 'Heavy' }, true])
  })

  it('goes back in after a conflict beside the trials another device ticked', async () => {
    const d = await opened({ [K]: { m: { 0: true } } })
    const there = { [K]: { m: { 0: true, 6: true }, team: 'Test Brother Two' } }
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 3 }))
    d.edit(K, (x) => (x.cls = 'Heavy'))
    await d.flush()
    expect([d.record, d.drafts.length, d.clashes]).toEqual([there, 1, []])
    d.restoreDraft()
    expect(d.record).toEqual({ [K]: { ...there[K], cls: 'Heavy' } })
  })
})

describe('load', () => {
  it('takes the stored record, version and reference', async () => {
    const d = useDocket()
    await d.load()
    expect(d.status).toBe('ready')
    expect(d.record).toStrictEqual({ irae: { on: true } })
    expect(d.version).toBe(2)
    expect(d.emoji.Irae.id).toBe('400000000000000001')
    expect(d.summary).toStrictEqual({ rank: '', honours: 1 })
  })

  it('keeps the honours the Discord roles hold, and what they cover', async () => {
    getDocketRecord.mockResolvedValue({ record: {}, version: 1, held: ['irae'], me })
    const d = useDocket()
    await d.load()
    expect(d.held).toStrictEqual(['irae'])
    expect(d.verified.has('irae')).toBe(true)
    expect(d.verified.has('rkScout')).toBe(false)
  })

  it('lets every rank with a Discord role follow it: ticked when held, taken away when not, never by hand', async () => {
    getDocketRecord.mockResolvedValue({
      record: { rkSergeant: { on: true, date: '2025-01-01' }, rkScout: { on: true } },
      version: 1,
      held: ['rkLieutenant'],
      tracked: ['rkSergeant', 'rkLieutenant', 'irae'],
      me,
    })
    const d = useDocket()
    await d.load()
    expect(d.record.rkLieutenant.on).toBe(true) // the role ticks it
    expect(d.record.rkSergeant).toStrictEqual({ date: '2025-01-01' }) // no role: not held, its date kept
    expect(d.record.rkScout.on).toBe(true) // no role for it at all: stays the member's own tick
    expect(d.roleRanks.has('irae')).toBe(false) // an accolade with a role is not bound, only ranks
    d.edit('rkSergeant', (x) => (x.on = true))
    expect(d.record.rkSergeant.on).toBeUndefined() // a bound rank cannot be ticked by hand
  })

  it('takes the company from the Discord role, and no edit moves it', async () => {
    getDocketRecord.mockResolvedValue({ record: {}, version: 1, me: { name: 'Brother Test', company: 3 } })
    const d = useDocket()
    await d.load()
    expect(d.me.name).toBe('Brother Test')
    expect(d.record._me.co).toBe('co3')
    expect(d.save).toBe('pending')
    d.edit('_me', (m) => (m.co = 'co1'))
    expect(d.record._me.co).toBe('co3')
  })

  it('takes no rank away while the server could not read the roles', async () => {
    getDocketRecord.mockResolvedValue({ record: { rkSergeant: { on: true } }, version: 1, held: [], tracked: [] })
    const d = useDocket()
    await d.load()
    expect(d.record.rkSergeant.on).toBe(true)
  })

  it('starts empty before the first save', async () => {
    getDocketRecord.mockResolvedValue({ record: null, version: 0 })
    const d = useDocket()
    await d.load()
    expect(d.record).toStrictEqual({})
    expect(d.version).toBe(0)
  })

  it.each([
    [401, 'signin'],
    [403, 'denied'],
    [503, 'unavailable'],
  ])('says %s as %s', async (status, want) => {
    getDocketRecord.mockRejectedValue(refusal(status))
    const d = useDocket()
    await d.load()
    expect(d.status).toBe(want)
    expect(d.summary).toBeNull()
  })

  it('asks nothing without a token', async () => {
    auth.token = null
    const d = useDocket()
    await d.load()
    expect(d.status).toBe('signin')
    expect(getDocketRecord).not.toHaveBeenCalled()
  })

  it('replaces the last record whole, never merging into it', async () => {
    const d = useDocket()
    await d.load()
    getDocketRecord.mockResolvedValue({ record: { numquam: { on: true } }, version: 5 })
    await d.load()
    expect(d.record).toStrictEqual({ numquam: { on: true } })
  })
})

describe('saving', () => {
  it('waits for a pause in the changes, then saves once with the version it was based on', async () => {
    const d = useDocket()
    await d.load()
    d.edit('numquam', (e) => (e.on = true))
    d.edit('numquam', (e) => (e.note = 'with the 3rd'))
    expect(d.save).toBe('pending')
    await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
    expect(putDocketRecord).toHaveBeenCalledTimes(1)
    expect(putDocketRecord).toHaveBeenCalledWith(
      'invented-token',
      { irae: { on: true }, numquam: { on: true, note: 'with the 3rd' } },
      2,
    )
    expect(d.version).toBe(3)
    expect(d.save).toBe('saved')
  })

  it('sends a change made during a save right after it, with the new version', async () => {
    const d = useDocket()
    await d.load()
    let release
    putDocketRecord.mockImplementationOnce((_t, _r, v) => new Promise((r) => (release = () => r({ version: v + 1 }))))
    d.edit('a', (e) => (e.on = true))
    const first = d.flush()
    d.edit('b', (e) => (e.on = true))
    d.flush()
    release()
    await first
    expect(putDocketRecord).toHaveBeenCalledTimes(2)
    expect(putDocketRecord.mock.calls[1][2]).toBe(3)
    expect(putDocketRecord.mock.calls[1][1].b).toStrictEqual({ on: true })
    expect(d.version).toBe(4)
  })

  it('on a conflict takes the stored record and says so', async () => {
    putDocketRecord.mockRejectedValue(refusal(409, { record: { mors: { on: true } }, version: 9 }))
    const d = useDocket()
    await d.load()
    d.edit('numquam', (e) => (e.on = true))
    await d.flush()
    expect(d.record).toStrictEqual({ mors: { on: true } })
    expect(d.version).toBe(9)
    expect(d.draft).toEqual({ conflict: true, changes: { numquam: { mine: { on: true } } } })
  })

  it('marks a failed save, keeps the change, and retries with the next one', async () => {
    putDocketRecord.mockRejectedValueOnce(refusal(503))
    const d = useDocket()
    await d.load()
    d.edit('numquam', (e) => (e.on = true))
    await d.flush()
    expect(d.save).toBe('error')
    expect(d.record.numquam).toStrictEqual({ on: true })
    d.edit('mors', (e) => (e.on = true))
    await d.flush()
    expect(d.save).toBe('saved')
    expect(putDocketRecord.mock.calls[1][1]).toMatchObject({ numquam: { on: true }, mors: { on: true } })
  })

  it('drops a save that answers after a reset', async () => {
    const d = useDocket()
    await d.load()
    d.edit('numquam', (e) => (e.on = true))
    const pending = d.flush()
    d.reset()
    await pending
    expect(d.status).toBe('idle')
    expect(d.version).toBe(0)
  })

  it('changes nothing while not ready', () => {
    const d = useDocket()
    d.edit('numquam', (e) => (e.on = true))
    expect(d.record).toStrictEqual({})
  })
})

// A server that keeps what it is sent, as docketStore.js does, and an answer that waits until it is let go.
describe('reopening the page while a save is under way', () => {
  let stored
  const server = () => {
    stored = { record: { irae: { on: true } }, version: 2 }
    getDocketRecord.mockImplementation(async () => JSON.parse(JSON.stringify({ ...stored, me })))
    putDocketRecord.mockImplementation(async (_t, record, version) => {
      if (version !== stored.version) throw refusal(409, JSON.parse(JSON.stringify(stored)))
      stored = { record, version: version + 1 }
      return { version: stored.version }
    })
  }
  /** The next save reaches the server only when release() is called. */
  const hold = (put = putDocketRecord.getMockImplementation()) => {
    let release
    const gate = new Promise((r) => (release = r))
    putDocketRecord.mockImplementationOnce(async (...args) => {
      await gate
      return put(...args)
    })
    return release
  }
  const tick = (d, k) => d.edit(k, (e) => (e.on = true))
  const settle = () => vi.advanceTimersByTimeAsync(SAVE_DELAY_MS * 2)

  beforeEach(server)

  it('keeps the change saved on leaving and the one made after coming back', async () => {
    const d = useDocket()
    await d.load()
    tick(d, 'numquam') // A
    const release = hold()
    d.flush() // leaving the page
    const back = d.load() // and coming straight back
    await settle()
    tick(d, 'mors') // B, if the page already takes changes
    await settle()
    release()
    await back
    await settle()
    if (!d.record.mors) tick(d, 'mors') // B, once it does
    await settle()
    expect(d.save).toBe('saved')
    expect(vi.getTimerCount()).toBe(0)
    expect(stored.record).toStrictEqual({ irae: { on: true }, numquam: { on: true }, mors: { on: true } })
    await d.load()
    expect(d.record).toStrictEqual(stored.record)
    expect(d.version).toBe(stored.version)
  })

  it('sends a change still waiting for its 800 ms before it reads the record again', async () => {
    const d = useDocket()
    await d.load()
    tick(d, 'numquam')
    await d.load()
    expect(stored.record.numquam).toStrictEqual({ on: true })
    expect(d.record).toStrictEqual(stored.record)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('leaves and comes back twice in a row without losing anything or reading the record twice', async () => {
    const d = useDocket()
    await d.load()
    getDocketRecord.mockClear()
    tick(d, 'numquam')
    const release = hold()
    d.flush()
    const first = d.load()
    d.flush()
    const second = d.load()
    release()
    await Promise.all([first, second])
    expect(getDocketRecord).toHaveBeenCalledTimes(1)
    expect(d.status).toBe('ready')
    expect(d.record).toStrictEqual(stored.record)
  })

  it("keeps the member's own record while the server cannot take it, and tries again on the next visit", async () => {
    const d = useDocket()
    await d.load()
    tick(d, 'numquam')
    putDocketRecord.mockRejectedValueOnce(refusal(503)).mockRejectedValueOnce(refusal(503))
    await d.flush()
    await d.load()
    expect(d.status).toBe('ready')
    expect(d.save).toBe('error')
    expect(d.record.numquam).toStrictEqual({ on: true })
    await d.load()
    expect(d.save).toBe('saved')
    expect(stored.record.numquam).toStrictEqual({ on: true })
  })

  it('retries a save that failed while another change was made', async () => {
    const d = useDocket()
    await d.load()
    tick(d, 'numquam')
    let fail
    putDocketRecord.mockImplementationOnce(() => new Promise((_, no) => (fail = () => no(refusal(503)))))
    const saving = d.flush()
    tick(d, 'mors')
    await settle() // its timer runs out while the first save still waits
    fail()
    await saving
    await settle()
    expect(d.save).toBe('saved')
    expect(stored.record).toMatchObject({ numquam: { on: true }, mors: { on: true } })
  })

  it('goes on after a save whose answer was lost on the way: that is no other device', async () => {
    const d = useDocket()
    await d.load()
    tick(d, 'numquam')
    const put = putDocketRecord.getMockImplementation()
    putDocketRecord.mockImplementationOnce(async (...args) => {
      await put(...args)
      throw new TypeError('Failed to fetch')
    })
    await d.flush()
    expect(d.save).toBe('error')
    // the database hands the keys back in its own order
    stored.record = { numquam: { on: true }, irae: { on: true } }
    tick(d, 'mors')
    await d.flush()
    expect(d.draft).toBeNull()
    expect(d.save).toBe('saved')
    expect(Object.keys(stored.record).sort()).toStrictEqual(['irae', 'mors', 'numquam'])
  })

  it('keeps a restored backup, and its Undo, after reading the record again', async () => {
    const d = useDocket()
    await d.load()
    expect(d.replace({ mors: { on: true }, later: ['unknown'] })).toBe(true)
    await d.load()
    expect(d.record).toStrictEqual({ mors: { on: true }, later: ['unknown'] })
    d.replace({ obsidio: { on: true } })
    d.undoLast()
    await d.load()
    expect(d.record).toStrictEqual({ mors: { on: true }, later: ['unknown'] })
  })

  describe('another device saved first', () => {
    const conflict = async () => {
      const d = useDocket()
      await d.load()
      stored = { record: { irae: { on: true }, obsidio: { on: true } }, version: 7 }
      tick(d, 'numquam')
      d.edit('irae', (e) => (e.note = 'mine'))
      await d.flush()
      return d
    }

    it("shows that device's record and writes nothing over it", async () => {
      const d = await conflict()
      expect(d.record).toStrictEqual({ irae: { on: true }, obsidio: { on: true } })
      expect(d.save).toBe('saved')
      expect(stored.version).toBe(7)
    })

    it('keeps the draft through a reload and later changes, until it is put back: its cards only, as one Undo', async () => {
      const d = await conflict()
      tick(d, 'mors')
      await d.load()
      d.restoreDraft()
      expect(d.draft).toBeNull()
      await d.flush()
      expect(stored.record).toStrictEqual({
        irae: { on: true, note: 'mine' },
        obsidio: { on: true },
        mors: { on: true },
        numquam: { on: true },
      })
      d.undoLast()
      expect(d.record).toStrictEqual({ irae: { on: true }, obsidio: { on: true }, mors: { on: true } })
      await d.load()
      expect(d.draft).toBeNull()
    })

    it('lets the draft go when the member leaves it out', async () => {
      const d = await conflict()
      d.dropDraft()
      await d.load()
      expect(d.draft).toBeNull()
      expect(stored.version).toBe(7)
    })

    it('puts no rank back that the Discord roles do not give', async () => {
      const d = await conflict()
      await settle()
      d.drafts = [{ conflict: true, changes: { rkCaptain: { mine: { on: true } }, rkPyreGuard: { mine: { on: true } } } }]
      d.tracked = ['rkCaptain']
      d.restoreDraft()
      expect(d.rules.topRank()).toBeNull()
    })
  })

  // Review of b513a24: the roles, an earlier draft and a draft put back must all outlast the next conflict or failure.
  describe('a conflict, its roles and its draft', () => {
    const C1 = { co: 'co1', coSince: '2026-11-01' }
    const A = { token: 'token-a', member: { id: '111111111111111111' } }
    let tab, roles, puts
    beforeEach(() => {
      tab = new Map()
      vi.stubGlobal('sessionStorage', {
        getItem: (k) => tab.get(k) ?? null,
        setItem: (k, v) => tab.set(k, v),
        removeItem: (k) => tab.delete(k),
      })
      auth = A
      puts = []
      roles = { me: { name: 'Test Brother', company: 3 }, held: [], tracked: ['rkCaptain'] }
      stored = { record: { _me: { co: 'co3', applicant: '<@111111111111111111>' }, irae: { on: true } }, version: 2 }
      getDocketRecord.mockImplementation(async () => JSON.parse(JSON.stringify({ ...stored, ...roles })))
      putDocketRecord.mockImplementation(async (_t, record, version) => {
        const ok = version === stored.version
        puts.push([version, ok ? 200 : 409, record._me?.co, record._me?.coSince])
        if (!ok) throw refusal(409, JSON.parse(JSON.stringify(stored)))
        stored = { record, version: version + 1 }
        return { version: stored.version }
      })
    })
    afterEach(() => vi.unstubAllGlobals())
    /** Another device saves: fn changes its copy of the record. */
    const other = (fn) => {
      const record = JSON.parse(JSON.stringify(stored.record))
      fn(record)
      stored = { record, version: stored.version + 1 }
    }
    const opened = async () => {
      const d = useDocket()
      await d.load()
      return d
    }
    /** The page is read again in the same tab: a fresh store, the same tab storage. */
    const reopened = () => {
      vi.clearAllTimers()
      setActivePinia(createPinia())
      return opened()
    }
    const note = (d, text) => d.edit('irae', (e) => (e.note = text))

    describe('the company changed meanwhile', () => {
      const changed = async () => {
        const d = await opened()
        roles.me = { name: 'Test Brother', company: 1 }
        other((r) => (r._me = { ...r._me, ...C1 }))
        tick(d, 'numquam')
        await d.flush()
        return d
      }

      it('saves nothing by itself, and keeps the new company and its date', async () => {
        const d = await changed()
        await settle()
        expect(puts).toStrictEqual([[2, 409, 'co3', undefined]])
        expect(stored.version).toBe(3)
        expect(d.record._me).toMatchObject(C1)
        expect(d.me.company).toBe(1)
        expect(d.draft.changes).toHaveProperty('numquam')
        expect(d.draft.changes).not.toHaveProperty('_me')
      })

      it.each([
        ['putting the changes back', (d) => d.restoreDraft()],
        ['leaving them out', (d) => d.dropDraft()],
      ])('keeps the date after %s and the next save', async (_, decide) => {
        const d = await changed()
        await settle()
        decide(d)
        tick(d, 'mors')
        await settle()
        expect(d.save).toBe('saved')
        expect(stored.record._me).toMatchObject(C1)
        expect(stored.record.mors).toEqual({ on: true })
        expect((await reopened()).record._me).toMatchObject(C1)
      })

      it('keeps both when the roles cannot be read again, also through a change made by hand', async () => {
        const d = await opened()
        roles.me = { name: 'Test Brother', company: 1 }
        other((r) => (r._me = { ...r._me, ...C1 }))
        tick(d, 'numquam')
        getDocketRecord.mockRejectedValueOnce(refusal(503))
        await settle()
        expect(puts).toHaveLength(1)
        expect(d.status).toBe('ready')
        expect(d.record._me).toMatchObject(C1)
        tick(d, 'mors')
        d.restoreDraft()
        await settle()
        expect(stored.record).toMatchObject({ _me: C1, numquam: { on: true }, mors: { on: true } })
      })

      it('binds a change made while the roles are still on their way', async () => {
        const d = await opened()
        roles.me = { name: 'Test Brother', company: 1 }
        other((r) => (r._me = { ...r._me, ...C1 }))
        tick(d, 'numquam')
        let answer
        getDocketRecord.mockImplementationOnce(() => new Promise((r) => (answer = r)))
        await d.flush()
        tick(d, 'mors')
        await settle()
        expect(stored.record).toMatchObject({ _me: C1, mors: { on: true } })
        answer({ ...stored, ...roles, held: ['rkCaptain'] })
        await settle()
        expect(stored.record).toMatchObject({ _me: C1, rkCaptain: { on: true } })
      })

      it('lets late roles of one account reach no other', async () => {
        const d = await opened()
        other((r) => (r.mors = { on: true }))
        tick(d, 'numquam')
        let answer
        getDocketRecord.mockImplementationOnce(() => new Promise((r) => (answer = r)))
        await d.flush()
        auth = { token: 'token-b', member: { id: '222222222222222222' } }
        stored = { record: { _me: { co: 'co2' } }, version: 1 }
        roles = { me: { name: 'Test Brother Two', company: 2 }, held: [], tracked: [] }
        await d.load()
        answer({ record: {}, version: 9, me: { name: 'Test Brother', company: 3 }, held: ['rkCaptain'], tracked: [] })
        await settle()
        expect(d.me.company).toBe(2)
        expect(stored.record._me.co).toBe('co2')
        expect(d.draft).toBeNull()
      })

      it('leaves a date typed for the company of before out of the new one', async () => {
        const d = await opened()
        roles.me = { name: 'Test Brother', company: 1 }
        other((r) => (r._me = { ...r._me, ...C1 }))
        d.edit('_me', (m) => Object.assign(m, { coSince: '2025-05-05', tables: [{ n: 'Test table', u: '' }] }))
        await d.flush()
        await settle()
        d.restoreDraft()
        await settle()
        expect(stored.record._me).toMatchObject({ ...C1, tables: [{ n: 'Test table', u: '' }] })
      })
    })

    describe('a second conflict before the first is decided', () => {
      const twice = async (second) => {
        const d = await opened()
        other((r) => (r.mors = { on: true }))
        note(d, 'first')
        await d.flush()
        await settle()
        second(d)
        other((r) => (r.obsidio = { on: true }))
        await d.flush()
        await settle()
        return d
      }

      it('keeps the note of the first and the star of the second', async () => {
        const d = await twice((x) => x.edit('irae', (e) => (e.pin = true)))
        expect([...tab.values()].join()).toContain('first')
        expect([...tab.values()].join()).toContain('pin')
        while (d.draft) d.restoreDraft()
        await settle()
        expect(stored.record).toMatchObject({
          irae: { on: true, note: 'first', pin: true },
          mors: { on: true },
          obsidio: { on: true },
        })
      })

      it('offers two notes one after the other, and says when one replaces the other', async () => {
        const d = await twice((x) => note(x, 'second'))
        expect(d.clashes).toEqual([])
        d.restoreDraft()
        expect(d.record.irae.note).toBe('first')
        expect(d.clashes).toEqual([['irae', 'note']])
        d.dropDraft()
        expect(d.draft).toBeNull()
        await settle()
        expect(stored.record.irae.note).toBe('first')
      })
    })

    it('puts back only the fields changed here, beside those changed there, and names the ones changed on both', async () => {
      const d = await opened()
      other((r) => Object.assign(r.irae, { pin: true, r: { 1: true }, note: 'there' }))
      d.edit('irae', (e) => Object.assign(e, { date: '2026-01-02', r: { 0: true }, note: 'here' }))
      await d.flush()
      await settle()
      const there = { on: true, pin: true, r: { 1: true }, note: 'there' }
      expect(d.record.irae).toEqual(there)
      expect(d.clashes).toEqual([['irae', 'note']])
      d.restoreDraft()
      expect(d.record.irae).toEqual({ on: true, pin: true, r: { 0: true, 1: true }, note: 'here', date: '2026-01-02' })
      d.undoLast()
      expect(d.record.irae).toEqual(there)
      expect(d.draft.changes).toHaveProperty('irae') // as it was before: still to be decided
    })

    // Review of 0c39ab2, A: a tick confirms the time or score it stood beside, not the one another device wrote there.
    describe.each(['rkCompanyAncient', 'rkCompanyChampion'])('a contest row of %s changed on both sides', (k) => {
      const FULL = { rs: { 6: '20', 7: '20', 8: '20', 9: '20', 10: '3–2', 11: '3–1', 12: '3–2' } }
      const ticks = (...left) => Object.fromEntries([6, 7, 8, 9, 10, 11, 12].filter((i) => !left.includes(i)).map((i) => [i, true]))
      const start = async (row) => {
        stored.record[k] = { ...FULL, r: ticks(row) }
        return opened()
      }
      const tickRow = (row) => (e) => (e.r = { ...e.r, [row]: true })
      const write = (row, value) => (e) => (e.rs = { ...e.rs, [row]: value })
      const contest = (d) => contestOf(BY[k].req.map((x) => (x.only ? {} : x)), d.record[k].rs, (i) => d.confirmed(BY[k], i)) // the Legion's stages (no company's bouts)
      const stage = (d, row) => (row < 10 ? contest(d).one : contest(d).two)
      const post = (d) => d.engine.app(d.engine.BY[k])

      it.each([
        ['the time', 6, '2', 'my tick, their value'],
        ['the score', 10, '0–3', 'my tick, their value'],
        ['the time', 6, '2', 'my value, their tick'],
        ['the score', 10, '0–3', 'my value, their tick'],
      ])('asks for the tick again beside %s (row %i, %s): %s', async (_, row, value, who) => {
        let d = await start(row)
        const [mine, theirs] = who.startsWith('my tick') ? [tickRow(row), write(row, value)] : [write(row, value), tickRow(row)]
        other((r) => theirs(r[k]))
        d.edit(k, mine)
        await d.flush()
        await settle()
        expect(d.clashes).toEqual([[k, 'rs', String(row)]])
        expect(stage(d, row).provisional).toBe(true) // already while it waits
        expect(post(d)).toContain('(provisional)')
        d = await reopened()
        expect(d.draft).not.toBeNull()
        d.restoreDraft()
        expect(d.record[k].rs[row]).toBe(value)
        await settle()
        d = await reopened()
        expect(d.draft).toBeNull()
        expect(stored.record[k].rs).toEqual({ ...FULL.rs, [row]: value })
        expect(stored.record[k].r).toEqual(ticks(row)) // no other tick is touched
        expect(stage(d, row).provisional).toBe(true)
        expect(post(d)).toContain('Not confirmed yet')
        d.edit(k, tickRow(row))
        expect(contest(d)).toMatchObject({ one: { provisional: false }, two: { provisional: false } })
      })

      it('takes the complete row of the other device when the member leaves theirs out', async () => {
        const d = await start(6)
        other((r) => tickRow(6)(r[k]))
        d.edit(k, write(6, '2'))
        await d.flush()
        await settle()
        d.dropDraft()
        expect(d.record[k]).toEqual({ ...FULL, r: ticks() })
        expect(contest(d).one).toMatchObject({ points: 2, provisional: false })
      })
    })

    // Review of 0c39ab2, B: while the roles are unread, the account is still known.
    describe('a backup while the roles are being read again', () => {
      const IMPORT = { _me: { co: 'co5', coSince: '2020-01-01', applicant: '<@333333333333333333>' }, rkCaptain: { on: true }, ardens: { on: true } }
      const UNREAD = { me: null, held: [], tracked: [] } // what the server says while it has no member list (HTTP 200)
      const waiting = async (answer) => {
        const d = await opened()
        roles.me = { name: 'Test Brother', company: 1 }
        other((r) => (r._me = { ...r._me, ...C1 }))
        tick(d, 'numquam')
        getDocketRecord.mockImplementationOnce(answer)
        await d.flush()
        await vi.advanceTimersByTimeAsync(0)
        return d
      }

      it.each([
        ['late', () => new Promise(() => {})],
        ['not', () => Promise.reject(refusal(503))],
        ['without the member list', async () => ({ ...stored, ...UNREAD })],
      ])('waits, and changes nothing, when the roles come %s', async (_, answer) => {
        const d = await waiting(answer)
        const seen = () => JSON.stringify([d.record, d.version, d.undo, d.save, d.drafts, [...tab]])
        const before = seen()
        expect(d.replace(IMPORT)).toBe(false)
        expect(seen()).toBe(before)
        await settle()
        expect(puts).toHaveLength(1) // only the one that met the conflict
        expect(d.engine.app(d.engine.BY.rkCaptain)).not.toContain('333333333333333333')
      })

      it('goes through once the roles are read, under the own account, company and ranks', async () => {
        const d = await waiting(() => Promise.reject(refusal(503)))
        expect(d.replace(IMPORT)).toBe(false) // and asks for them again
        await settle()
        expect(d.stale).toBe(false)
        expect(puts).toHaveLength(1)
        expect(d.record).not.toHaveProperty('ardens') // nothing is brought in by itself
        expect(d.replace(IMPORT)).toBe(true)
        await settle()
        expect(stored.record._me).toMatchObject({ co: 'co1', applicant: '<@111111111111111111>' })
        expect(stored.record.rkCaptain.on).toBeUndefined()
        expect(d.engine.app(d.engine.BY.rkCaptain)).toContain('<@111111111111111111>')
      })

      // Review of 190878d, 1
      it('goes on waiting while the server has no member list, and asks for it with each try', async () => {
        const d = await waiting(async () => ({ ...stored, ...UNREAD }))
        expect(d.roleRanks.has('rkCaptain')).toBe(true) // what was read before still counts
        getDocketRecord.mockImplementationOnce(async () => ({ ...stored, ...UNREAD }))
        for (const stale of [true, false]) {
          expect(d.replace(IMPORT)).toBe(false)
          await settle()
          expect(d.stale).toBe(stale)
          expect(puts).toHaveLength(1)
          expect(d.record).not.toHaveProperty('ardens')
        }
        expect(d.replace(IMPORT)).toBe(true)
        await settle()
        expect(stored.record._me.co).toBe('co1')
        expect(stored.record.rkCaptain.on).toBeUndefined()
      })

      it('waits also after the page was left and opened again without the member list', async () => {
        const d = await waiting(async () => ({ ...stored, ...UNREAD }))
        getDocketRecord.mockImplementationOnce(async () => ({ ...stored, ...UNREAD }))
        await d.load()
        expect(d.replace(IMPORT)).toBe(false)
        await settle()
        expect(puts).toHaveLength(1)
        expect(d.replace(IMPORT)).toBe(true)
        await settle()
        expect(stored.record._me.co).toBe('co1')
      })

      it('waits also when the conflict comes while the page is opened again', async () => {
        const d = await opened()
        other((r) => (r._me = { ...r._me, ...C1 }))
        tick(d, 'numquam')
        getDocketRecord.mockImplementationOnce(async () => ({ ...stored, ...UNREAD }))
        await d.load()
        expect([d.status, d.stale, d.replace(IMPORT)]).toEqual(['ready', true, false])
      })

      it('takes a change by hand meanwhile, and drops no rank for it', async () => {
        roles.held = ['rkCaptain']
        stored.record.rkCaptain = { on: true }
        const d = await waiting(async () => ({ ...stored, ...UNREAD }))
        tick(d, 'mors')
        tick(d, 'rkChapterMaster') // nor does one hand one out
        await settle()
        expect(stored.record).toMatchObject({ _me: C1, mors: { on: true }, rkCaptain: { on: true } })
        expect(stored.record.rkChapterMaster?.on).toBeUndefined()
      })

      // Review of 5db8140, 1: whether there was a conflict does not matter, only whether the member is known.
      describe('and whenever the member is not known', () => {
        const unknown = [
          ['no member list', UNREAD],
          ['not on the list', { me: null, held: [], tracked: ['rkCaptain'] }],
        ]
        const known = (roles) => ({ ...roles, me: { name: 'Test Brother', company: 1 } })
        beforeEach(() => {
          stored.record._me = { applicant: '<@111111111111111111>', ...C1 }
          Object.assign(stored.record, { rkCaptain: { on: true }, rkChapterMaster: { on: true, date: '2026-01-01' } })
        })

        it.each(unknown)('waits on the first visit, and asks again: %s', async (_, answer) => {
          const real = known(roles)
          roles = answer
          const d = await opened()
          const seen = () => JSON.stringify([d.record, d.version, d.undo, d.save, d.drafts, [...tab]])
          const before = seen()
          expect(d.record).toEqual(stored.record) // not knowing a rank takes none away
          for (let i = 0; i < 2; i++) {
            expect(d.replace(IMPORT)).toBe(false)
            await settle()
            expect(seen()).toBe(before)
          }
          roles = { ...real, held: ['rkChapterMaster'] }
          expect(d.replace(IMPORT)).toBe(false) // the answer is on its way
          await settle()
          expect(d.record).not.toHaveProperty('ardens') // and brings nothing in by itself
          expect(d.record._me).toMatchObject(C1)
          expect(d.record.rkCaptain.on).toBeUndefined()
          expect(d.replace(IMPORT)).toBe(true)
          await settle()
          expect(stored.record).toMatchObject({ _me: { co: 'co1' }, ardens: { on: true }, rkChapterMaster: { on: true } })
          expect(stored.record.rkCaptain?.on).toBeUndefined()
        })

        it.each(unknown)('waits after a conflict and a reload of the tab: %s', async (_, answer) => {
          const d = await opened()
          other((r) => (r.mors = { on: true }))
          tick(d, 'numquam')
          roles = answer
          await settle()
          const n = puts.length
          const again = await reopened()
          expect(again.replace(IMPORT)).toBe(false)
          await settle()
          expect(puts).toHaveLength(n)
          expect(again.draft.changes).toHaveProperty('numquam')
        })

        it('does not take the roles of the account before for the next one', async () => {
          roles = known(roles)
          const d = await opened()
          await settle()
          auth = { token: 'token-b', member: { id: '222222222222222222' } }
          stored = { record: { irae: { on: true } }, version: 7 }
          roles = UNREAD
          await d.load()
          expect([d.me, d.held, d.replace(IMPORT)]).toEqual([null, [], false])
          await settle()
          expect(stored.record).not.toHaveProperty('ardens')
        })

        it.each([[[]], [['rkCaptain']]])('lets a known member without a role or company through (roles read: %j)', async (tracked) => {
          roles = { me: { name: 'Test Brother', company: null }, held: [], tracked }
          const d = await opened()
          expect(d.stale).toBe(false)
          expect(d.replace(IMPORT)).toBe(true)
        })

        it('still takes a change by hand, with the ranks and the date as they were', async () => {
          roles = UNREAD
          const d = await opened()
          tick(d, 'mors')
          tick(d, 'rkPyreGuard')
          await settle()
          expect(stored.record).toMatchObject({ _me: C1, mors: { on: true }, rkCaptain: { on: true }, rkChapterMaster: { on: true } })
          expect(stored.record.rkPyreGuard?.on).toBeUndefined()
        })
      })

      it('asks only once while the roles are on their way', async () => {
        let answer
        const d = await waiting(() => new Promise((r) => (answer = r)))
        getDocketRecord.mockClear()
        d.replace(IMPORT)
        d.replace(IMPORT)
        expect(getDocketRecord).not.toHaveBeenCalled()
        answer({ ...stored, ...roles })
        await settle()
        expect(d.replace(IMPORT)).toBe(true)
      })

      it('signs any other change with the own account, and leaves the company alone', async () => {
        const d = await waiting(() => Promise.reject(refusal(503)))
        d.edit('_me', (m) => (m.applicant = '<@333333333333333333>'))
        tick(d, 'mors')
        await settle()
        expect(stored.record).toMatchObject({ _me: { ...C1, applicant: '<@111111111111111111>' }, mors: { on: true } })
      })
    })

    // Review of 0c39ab2, C: a draft put back keeps its place in the row until it is saved.
    describe('two versions of one note', () => {
      const versions = (d) => d.drafts.map((x) => x.changes.irae?.mine?.note)
      const two = async () => {
        const d = await opened()
        other((r) => (r.mors = { on: true }))
        note(d, 'first')
        await d.flush()
        await settle()
        note(d, 'second')
        other((r) => (r.obsidio = { on: true }))
        await d.flush()
        await settle()
        expect(versions(d)).toEqual(['first', 'second'])
        d.restoreDraft()
        return d
      }
      const down = () => putDocketRecord.mockRejectedValueOnce(refusal(503))

      it('offers only the second once the first is saved', async () => {
        const d = await two()
        await settle()
        expect(stored.record.irae.note).toBe('first')
        expect(versions(d)).toEqual(['second'])
        expect(versions(await reopened())).toEqual(['second'])
      })

      it('offers the first one first again after another conflict', async () => {
        const d = await two()
        other((r) => (r.ardens = { on: true }))
        await settle()
        expect(versions(d)).toEqual(['first', 'second'])
        expect(versions(await reopened())).toEqual(['first', 'second'])
      })

      it('offers the first one first again after a failed save and a reload, or another account', async () => {
        await two()
        down()
        await settle()
        let d = await reopened()
        expect(versions(d)).toEqual(['first', 'second'])
        const own = [stored, roles]
        auth = { token: 'token-b', member: { id: '222222222222222222' } }
        stored = { record: {}, version: 0 }
        await d.load()
        expect(d.drafts).toEqual([])
        await settle()
        auth = A
        ;[stored, roles] = own
        d = await reopened()
        expect(versions(d)).toEqual(['first', 'second'])
        d.restoreDraft()
        d.restoreDraft()
        await settle()
        expect(stored.record.irae.note).toBe('second') // the later one last, as they were written
        expect((await reopened()).drafts).toEqual([])
      })

      it('puts an ordinary change made later behind both, not before them', async () => {
        const d = await two()
        note(d, 'third')
        tick(d, 'ardens')
        down()
        await settle()
        expect(versions(await reopened())).toEqual(['first', 'second', 'third'])
        const e = useDocket()
        while (e.draft) e.restoreDraft()
        await settle()
        expect(stored.record).toMatchObject({ irae: { note: 'third' }, ardens: { on: true }, mors: { on: true }, obsidio: { on: true } })
      })

      it('keeps the order through Undo, and what is left out stays out', async () => {
        const d = await two()
        d.restoreDraft()
        expect(d.record.irae.note).toBe('second')
        d.undoLast()
        expect(versions(d)).toEqual(['second'])
        d.undoLast()
        expect(versions(d)).toEqual(['first', 'second'])
        d.dropDraft()
        down()
        await settle()
        expect(versions(await reopened())).toEqual(['second'])
      })

      it('offers both again in order when both were put back and neither was saved', async () => {
        const d = await two()
        d.restoreDraft()
        down()
        await settle()
        expect(d.drafts).toEqual([])
        expect(versions(await reopened())).toEqual(['first', 'second'])
      })
    })

    // Review of 190878d, 2: several drafts in one save whose answer never came.
    describe('drafts saved together', () => {
      const notes = (d) => d.drafts.map((x) => x.changes.irae?.mine?.note)
      /** The texts wait as drafts for the same note, in this order. */
      const waits = async (...texts) => {
        const d = await opened()
        for (const text of texts) {
          note(d, text)
          other((r) => (r.mors = { n: (r.mors?.n ?? 0) + 1 }))
          await d.flush()
          await settle()
        }
        expect(notes(d)).toEqual(texts)
        return d
      }
      const put = () => putDocketRecord.getMockImplementation()
      const lost = (run = put()) =>
        putDocketRecord.mockImplementationOnce(async (...args) => {
          await run(...args)
          throw new TypeError('Failed to fetch')
        })
      /** The save reaches the server, and the page is gone before any answer. */
      const gone = (run = put()) =>
        putDocketRecord.mockImplementationOnce(async (...args) => {
          await run(...args)
          return new Promise(() => {})
        })
      const twoBack = (d) => {
        d.restoreDraft()
        d.restoreDraft()
      }

      it.each([
        ['the answer failed', lost],
        ['the page was gone first', gone],
      ])('come not back once the server has them: %s', async (_, answer) => {
        const d = await waits('first', 'second')
        answer()
        twoBack(d)
        await settle()
        const again = await reopened()
        expect(again.record.irae.note).toBe('second')
        expect(again.drafts).toEqual([])
        expect(tab.size).toBe(0)
      })

      it('leave the one not decided yet', async () => {
        const d = await waits('first', 'second', 'third')
        lost()
        twoBack(d)
        await settle()
        expect(notes(await reopened())).toEqual(['third'])
        expect(notes(await reopened())).toEqual(['third'])
      })

      it('come back in order when the save never arrived, though the note says the same by now', async () => {
        const d = await waits('first', 'second')
        putDocketRecord.mockRejectedValueOnce(new TypeError('Failed to fetch'))
        twoBack(d)
        await settle()
        other((r) => {
          r.irae.note = 'second'
          r.ardens = { on: true }
        })
        const again = await reopened()
        // 'second' is what the record says, but put in after 'first' it is the last word (decided on 2026-12-13)
        expect(notes(again)).toEqual(['first', 'second'])
        again.dropDraft()
        other((r) => (r.irae.note = 'there'))
        expect(notes(await reopened())).toEqual([])
      })

      it('come back in order when the save never arrived', async () => {
        const d = await waits('first', 'second')
        putDocketRecord.mockRejectedValueOnce(refusal(503))
        twoBack(d)
        await settle()
        expect(notes(await reopened())).toEqual(['first', 'second'])
      })

      it('keep what was typed while the save was on its way', async () => {
        const d = await waits('first', 'second', 'third')
        gone()
        twoBack(d)
        await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
        note(d, 'newer')
        tick(d, 'ardens')
        const again = await reopened()
        expect(again.record.irae.note).toBe('second')
        expect(notes(again)).toEqual(['third', 'newer'])
        again.dropDraft()
        expect(again.clashes).toEqual([]) // it was typed over 'second', which the record says
        again.restoreDraft()
        await settle()
        expect(stored.record).toMatchObject({ irae: { note: 'newer' }, ardens: { on: true } })
        expect((await reopened()).drafts).toEqual([])
      })

      it.each([1, 2])('keep an Undo made while the save was on its way (%i)', async (steps) => {
        const d = await waits('first', 'second')
        gone()
        twoBack(d)
        await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
        for (let i = 0; i < steps; i++) d.undoLast()
        const again = await reopened()
        expect(again.record.irae.note).toBe('second')
        while (again.draft) again.restoreDraft()
        expect(again.record.irae.note).toBe(steps === 1 ? 'first' : undefined)
      })

      it('are known again when a later save failed too, on the page and after a reload', async () => {
        const d = await waits('first', 'second', 'third')
        lost()
        twoBack(d)
        await settle()
        putDocketRecord.mockRejectedValueOnce(new TypeError('Failed to fetch')) // offline
        tick(d, 'ardens')
        await settle()
        const copy = new Map(tab)
        tick(d, 'numquam')
        await settle() // the server answers 409 with the first of them: no other device
        expect([d.save, notes(d)]).toEqual(['saved', ['third']])
        expect(stored.record).toMatchObject({ irae: { note: 'second' }, ardens: { on: true }, numquam: { on: true } })
        expect(notes(await reopened())).toEqual(['third'])
        expect([...copy.values()].join()).toContain('second')
      })

      it('are known again when the save after the lost one fails', async () => {
        const d = await waits('first', 'second')
        lost()
        twoBack(d)
        await settle()
        const run = put()
        tick(d, 'ardens')
        putDocketRecord.mockImplementationOnce(run).mockRejectedValueOnce(refusal(503)) // 409, then the next one fails
        await settle()
        const again = await reopened()
        expect(again.drafts.map((x) => Object.keys(x.changes))).toEqual([['ardens']])
      })

      it('belong to their account, also when it was changed before the answer', async () => {
        const d = await waits('first', 'second', 'third')
        gone()
        twoBack(d)
        await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS)
        const own = [stored, roles]
        auth = { token: 'token-b', member: { id: '222222222222222222' } }
        stored = { record: own[0].record, version: own[0].version } // even a record that says the same
        await d.load()
        expect(d.drafts).toEqual([])
        auth = A
        ;[stored, roles] = own
        expect(notes(await reopened())).toEqual(['third'])
      })

      it('still wait when the tab has no room for what was sent', async () => {
        const d = await waits('first', 'second')
        const set = sessionStorage.setItem
        sessionStorage.setItem = (k, v) => {
          if (v.includes('"sent":[{')) throw new Error('QuotaExceededError')
          set(k, v)
        }
        putDocketRecord.mockRejectedValueOnce(refusal(503))
        twoBack(d)
        await settle()
        expect(notes(await reopened())).toEqual(['first', 'second'])
      })
    })

    // Review of 7c42e71: two windows of one account, each with its own store and tab storage, on one server.
    describe('another window saved the same as a save of this one that failed', () => {
      let A1, B
      const open = async (useStore) => {
        const w = { tab: new Map() }
        tab = w.tab
        w.d = useStore(createPinia())
        await w.d.load()
        return w
      }
      /** The window types a note and saves it; the tab storage is its own. */
      const type = async (w, text) => {
        tab = w.tab
        note(w.d, text)
        await settle()
      }
      const fails = () => putDocketRecord.mockRejectedValueOnce(refusal(503))
      const lost = () => {
        const run = putDocketRecord.getMockImplementation()
        putDocketRecord.mockImplementationOnce(async (...args) => {
          await run(...args)
          throw new TypeError('Failed to fetch')
        })
      }
      const sent = () => putDocketRecord.mock.calls.map(([, record, version]) => [version, record.irae.note])
      const server = () => [stored.version, stored.record.irae.note]
      const waiting = (w) => w.d.drafts.map((x) => x.changes.irae?.mine?.note)

      beforeEach(async () => {
        stored.record.irae.note = 'base'
        A1 = await open(useDocket)
        vi.resetModules() // the second window runs the page's code anew, against the same server
        expect((await import('../lib/buildsApi')).putDocketRecord).toBe(putDocketRecord)
        const other = await import('./docket')
        expect(other.useDocket).not.toBe(useDocket)
        B = await open(other.useDocket)
      })

      const overtaken = async () => {
        fails()
        await type(A1, 'first')
        expect(server()).toEqual([2, 'base'])
        await type(B, 'interim')
        await type(B, 'first')
        expect(server()).toEqual([4, 'first'])
        await type(A1, 'second')
      }
      const PUTS = [[2, 'first'], [2, 'interim'], [3, 'first'], [2, 'second']]

      it('asks before it writes over the later version, also after a reload', async () => {
        await overtaken()
        expect(sent()).toEqual(PUTS)
        expect(server()).toEqual([4, 'first'])
        expect([A1.d.version, A1.d.record.irae.note, waiting(A1), waiting(B)]).toEqual([4, 'first', ['second'], []])
        const again = await reopened()
        expect(again.drafts.map((x) => x.changes.irae.mine.note)).toEqual(['second'])
        await settle()
        expect(sent()).toEqual(PUTS)
      })

      it.each([
        ['put back', (d) => d.restoreDraft(), [5, 'second'], [...PUTS, [4, 'second']]],
        ['left out', (d) => d.dropDraft(), [4, 'first'], PUTS],
      ])('does as the member decides: %s', async (_, decide, want, all) => {
        await overtaken()
        expect(waiting(A1)).toEqual(['second'])
        decide(A1.d)
        await settle()
        expect(server()).toEqual(want)
        expect(sent()).toEqual(all)
        expect(waiting(A1)).toEqual([])
        expect(A1.tab.size).toBe(0)
      })

      it('still goes on by itself when its own save was stored and only the answer is missing', async () => {
        lost()
        await type(A1, 'first')
        await type(A1, 'second')
        expect(server()).toEqual([4, 'second'])
        expect(sent()).toEqual([[2, 'first'], [2, 'second'], [3, 'second']])
        expect(waiting(A1)).toEqual([])
      })

      it('asks when the other window came back to the same after that save', async () => {
        lost()
        await type(A1, 'first')
        B.d.version = 3 // it has read the record since
        await type(B, 'interim')
        await type(B, 'first')
        await type(A1, 'second')
        expect(server()).toEqual([5, 'first'])
        expect(waiting(A1)).toEqual(['second'])
      })

      it('writes nothing more when the other window was first with the same', async () => {
        await type(B, 'first')
        await type(A1, 'first')
        expect(server()).toEqual([3, 'first'])
        expect(sent()).toEqual([[2, 'first'], [2, 'first']])
        expect([A1.d.version, A1.d.save, waiting(A1), A1.tab.size]).toEqual([3, 'saved', [], 0])
      })

      it('never takes the refused save itself for an earlier one, also when more failed before than are kept', async () => {
        for (const text of ['a', 'b', 'c', 'd', 'e', 'f']) {
          fails()
          await type(A1, text)
        }
        await type(B, 'last')
        const n = sent().length
        await type(A1, 'last') // the next version and the same record, but this one was refused
        expect(server()).toEqual([3, 'last'])
        expect(sent()).toHaveLength(n + 1)
        expect(waiting(A1)).toEqual([])
      })

      it('asks as before when the other window has something else', async () => {
        fails()
        await type(A1, 'first')
        await type(B, 'else')
        await type(A1, 'second')
        expect(server()).toEqual([3, 'else'])
        expect(waiting(A1)).toEqual(['second'])
      })
    })

    // Review of the local changes after b67fa52: what the server has not confirmed is kept for its account.
    describe('a change the server has not confirmed', () => {
      const OUT = { token: null, member: null }
      const B = { token: 'token-b', member: { id: '222222222222222222' } }
      const notes = (d) => d.drafts.map((x) => x.changes.irae?.mine?.note)
      /** Signs out or over with the page open: Docket.vue loads again whenever the account changes. */
      const becomes = (d, who) => {
        auth = who
        return d.load()
      }
      const lost = () => {
        const run = putDocketRecord.getMockImplementation()
        putDocketRecord.mockImplementationOnce(async (...args) => {
          await run(...args)
          throw new TypeError('Failed to fetch')
        })
      }
      const down = () => putDocketRecord.mockRejectedValueOnce(refusal(503))
      beforeEach(() => (stored.record.irae.note = 'base'))

      it('made just before signing out is offered to that account again, and to no other', async () => {
        const d = await opened()
        note(d, 'mine')
        await vi.advanceTimersByTimeAsync(SAVE_DELAY_MS - 1)
        await becomes(d, OUT)
        expect([d.status, d.record, d.drafts]).toEqual(['signin', {}, []])
        await settle()
        expect(puts).toEqual([]) // nothing goes out without the account

        const own = [stored, roles]
        stored = { record: {}, version: 0 }
        await becomes(d, B)
        expect(d.drafts).toEqual([])
        await settle()
        expect(JSON.stringify(stored.record)).not.toContain('mine')

        ;[stored, roles] = own
        auth = A
        const again = await reopened()
        expect(again.record.irae.note).toBe('base')
        expect(again.draft).toEqual({ conflict: false, changes: { irae: { was: { on: true, note: 'base' }, mine: { on: true, note: 'mine' } } } })
        again.restoreDraft()
        await settle()
        expect(stored.record.irae.note).toBe('mine')
        expect(tab.size).toBe(0)
      })

      it.each([
        ['fails', (run) => run(false), ['mine']],
        ['is stored', (run) => run(true), []],
      ])('is kept when the member signs out while its save runs, and the save %s', async (_, outcome, want) => {
        const d = await opened()
        note(d, 'mine')
        const put = putDocketRecord.getMockImplementation()
        const release = hold((...args) => outcome((ok) => (ok ? put(...args) : Promise.reject(refusal(503)))))
        const saving = d.flush()
        await becomes(d, OUT)
        release()
        await saving
        expect([...tab.keys()]).toEqual(['salamanders-docket-draft:111111111111111111'])
        auth = A
        expect(notes(await reopened())).toEqual(want)
      })

      it('is kept when the sign-in runs out while its save runs, and its late answer writes nothing', async () => {
        const d = await opened()
        note(d, 'mine')
        const release = hold()
        const saving = d.flush()
        await becomes(d, { ...A, token: null })
        release()
        await saving
        expect([d.status, d.record]).toEqual(['signin', {}])
        expect([...tab.keys()]).toEqual(['salamanders-docket-draft:111111111111111111'])
        auth = A
        const again = await reopened()
        expect([again.record.irae.note, again.drafts, tab.size]).toEqual(['mine', [], 0])
      })

      it('is kept as it was when the member signs out on another page before the save fails', async () => {
        auth = { ...A, member: { ...A.member, premiumType: 2 } }
        delete stored.record._me // a first save: the server has no signature yet
        const d = await opened()
        note(d, 'mine')
        const release = hold(() => Promise.reject(refusal(503)))
        const saving = d.flush() // leaving the page; nothing there loads again
        const before = [...tab]
        auth = OUT
        release()
        await saving
        expect([...tab]).toEqual(before)
        auth = A
        expect((await reopened()).drafts.map((x) => Object.keys(x.changes))).toEqual([['irae']])
      })

      it('is not asked for twice when the page is read again before its save arrives', async () => {
        const d = await opened()
        note(d, 'mine')
        const release = hold()
        d.flush()
        const again = await reopened()
        expect([again.record.irae.note, notes(again)]).toEqual(['base', ['mine']])
        release()
        await settle()
        expect(stored).toMatchObject({ version: 3, record: { irae: { note: 'mine' } } })
        again.restoreDraft()
        await settle()
        expect(puts.map((x) => x.slice(0, 2))).toEqual([[2, 200], [2, 409]])
        expect([again.record.irae.note, again.version, again.drafts, tab.size]).toEqual(['mine', 3, [], 0])
      })

      it('leaves nothing in the tab once it is saved, or undone before it was sent', async () => {
        const d = await opened()
        note(d, 'mine')
        expect(tab.size).toBe(1)
        d.undoLast()
        expect(tab.size).toBe(0)
        note(d, 'mine')
        await settle()
        expect([d.save, tab.size]).toEqual(['saved', 0])
      })

      describe('an Undo after a save whose answer was lost', () => {
        /** 'first' is stored, its answer lost; Undo takes it back, and that save fails. */
        const undone = async (send = lost) => {
          const d = await opened()
          send()
          note(d, 'first')
          await settle()
          d.undoLast()
          expect(d.record.irae.note).toBe('base')
          down()
          await settle()
          expect(d.save).toBe('error')
          return d
        }

        it('is offered after a reload, and after signing out and in', async () => {
          const d = await undone()
          expect(stored).toMatchObject({ version: 3, record: { irae: { note: 'first' } } })
          expect(notes(await reopened())).toEqual(['base'])
          await becomes(d, OUT)
          auth = A
          const again = await reopened()
          expect(notes(again)).toEqual(['base'])
          expect(again.clashes).toEqual([])
          again.restoreDraft()
          await settle()
          expect(stored.record.irae.note).toBe('base')
          expect(tab.size).toBe(0)
        })

        it('is offered after a reload before it was sent at all', async () => {
          const d = await opened()
          lost()
          note(d, 'first')
          await settle()
          d.undoLast()
          expect(notes(await reopened())).toEqual(['base'])
        })

        it('goes through by itself on the page', async () => {
          const d = await undone()
          tick(d, 'mors')
          await settle()
          expect(stored.record).toMatchObject({ irae: { note: 'base' }, mors: { on: true } })
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        const further = {
          'the page': async (d) => {
            tick(d, 'mors')
            await settle()
            return d
          },
          'a reload': async (d) => {
            tick(d, 'mors')
            return reopened()
          },
        }
        it.each(Object.keys(further))('is offered beside later changes when another device built on that save: %s', async (how) => {
          const d = await undone()
          other((r) => (r.obsidio = { on: true }))
          const now = await further[how](d)
          expect(now.record).toMatchObject({ irae: { note: 'first' }, obsidio: { on: true } })
          expect(now.drafts).toHaveLength(1)
          expect(now.clashes).toEqual([])
          now.restoreDraft()
          await settle()
          expect(stored.record).toMatchObject({ irae: { on: true, note: 'base' }, mors: { on: true }, obsidio: { on: true } })
          expect(tab.size).toBe(0)
        })

        it.each(Object.keys(further))('takes nothing from another device that wrote there since: %s', async (how) => {
          const d = await undone()
          other((r) => (r.irae.note = 'there'))
          const now = await further[how](d)
          expect(now.drafts.map((x) => Object.keys(x.changes))).toEqual([['mors']])
          now.restoreDraft()
          await settle()
          expect(stored.record).toMatchObject({ irae: { note: 'there' }, mors: { on: true } })
        })

        // a browser sends a PUT again by itself when the connection breaks: the 409 is then for a save that was stored
        it.each([
          ['undone meanwhile', (d) => d.undoLast(), ['base']],
          ['changed meanwhile', (d) => note(d, 'second'), ['second']],
          ['left as it is', () => {}, []],
        ])('is offered when the browser sent that save twice: %s', async (_, meanwhile, want) => {
          const d = await opened()
          note(d, 'first')
          const run = putDocketRecord.getMockImplementation()
          const release = hold(async (...args) => {
            await run(...args)
            return run(...args)
          })
          const saving = d.flush()
          meanwhile(d)
          release()
          await saving
          await settle()
          expect(puts.map((x) => x.slice(0, 2))).toEqual([[2, 200], [2, 409]])
          expect([d.record.irae.note, notes(d)]).toEqual(['first', want])
          expect(notes(await reopened())).toEqual(want)
        })

        it('asks nothing when that save never arrived', async () => {
          await undone(down)
          const again = await reopened()
          expect([again.record.irae.note, again.drafts, tab.size]).toEqual(['base', [], 0])
        })
      })

      // Codex follow-up 1: more saves fail than are kept one by one.
      describe('an Undo, and many failed saves after the one whose answer was lost', () => {
        const kept = () => JSON.parse([...tab.values()][0] ?? '{"sent":[]}').sent
        /** Each change is saved, and each save fails. */
        const failing = async (changes) => {
          for (const change of changes) {
            down()
            await change()
            await settle()
          }
        }
        const allUndone = (d) => {
          while (d.undoLast());
        }
        const start = async () => {
          delete stored.record.irae.note
          const d = await opened()
          lost()
          note(d, 'first')
          await settle()
          expect(stored).toMatchObject({ version: 3, record: { irae: { note: 'first' } } })
          return d
        }

        it.each([4, 5, 12])('is still offered after %i more visits that could not save it', async (visits) => {
          const d = await start()
          await failing([() => d.undoLast(), ...Array(visits).fill(() => d.load())])
          expect([d.save, d.record.irae.note]).toEqual(['error', undefined])
          const again = await reopened()
          expect(again.draft?.changes).toEqual({ irae: { was: { on: true, note: 'first' }, mine: { on: true } } })
          expect(again.clashes).toEqual([])
          again.restoreDraft()
          await settle()
          expect(stored.record.irae).toEqual({ on: true })
          expect(tab.size).toBe(0)
        })

        const CARDS = ['mors', 'numquam', 'ardens', 'obsidio', 'crux', 'ultrix', 'aeternum', 'resilient']
        it.each(['the page', 'a reload'])('is offered beside eight other changes that failed: %s', async (how) => {
          let d = await start()
          await failing([() => d.undoLast(), ...CARDS.map((k) => () => tick(d, k))])
          other((r) => (r.irae.pin = true))
          if (how === 'a reload') d = await reopened()
          else {
            tick(d, 'rkScout')
            await settle()
          }
          expect(d.record.irae).toEqual({ on: true, note: 'first', pin: true })
          d.restoreDraft()
          await settle()
          expect(stored.record).toMatchObject(Object.fromEntries(CARDS.map((k) => [k, { on: true }])))
          expect(stored.record.irae).toEqual({ on: true, pin: true })
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        it('is offered whichever of many versions of one note was stored, and keeps no more than five records for it', async () => {
          const texts = Array.from({ length: 30 }, (_, i) => 'version ' + i)
          const d = await start()
          await failing(texts.map((text) => () => note(d, text)))
          const size = [...tab.values()][0].length
          await failing([() => allUndone(d)])
          expect(d.record.irae).toEqual({ on: true })
          expect(kept().length).toBeLessThanOrEqual(5)
          expect([...tab.values()][0].length).toBeLessThan(size * 2)
          const again = await reopened()
          expect(notes(again)).toEqual([undefined])
          again.restoreDraft()
          await settle()
          expect(stored.record.irae).toEqual({ on: true })
          expect(tab.size).toBe(0)
        })

        it('asks, and says it was changed in both, when it cannot be told any more whose value is there', async () => {
          const d = await start()
          await failing([...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((text) => () => note(d, text))])
          await failing([() => allUndone(d)])
          other((r) => (r.irae.note = 'there'))
          const again = await reopened()
          expect(again.record.irae.note).toBe('there') // nothing is taken back by itself
          expect(again.clashes).toEqual([['irae', 'note']])
          again.dropDraft()
          await settle()
          expect([stored.record.irae.note, tab.size]).toEqual(['there', 0])
        })

        it('offers nothing when none of them was stored', async () => {
          const d = await opened()
          await failing([() => note(d, 'first'), () => d.undoLast(), ...Array(7).fill(() => d.load())])
          const again = await reopened()
          expect([again.record.irae.note, again.drafts, tab.size]).toEqual(['base', [], 0])
        })

        it('holds for a draft that was put back, taken back and failed again', async () => {
          let d = await start()
          await failing([() => d.undoLast()])
          d = await reopened()
          expect(notes(d)).toEqual([undefined])
          await failing([() => d.restoreDraft(), ...Array(7).fill(() => d.load())])
          d = await reopened()
          expect([d.record.irae.note, notes(d)]).toEqual(['first', [undefined]])
          lost()
          d.restoreDraft()
          await settle()
          expect(stored.record.irae).toEqual({ on: true })
          await failing([() => d.undoLast(), ...Array(7).fill(() => d.load())]) // so 'first' is wanted after all
          d = await reopened()
          expect(d.record.irae).toEqual({ on: true })
          expect(notes(d)).toEqual(['first'])
          d.restoreDraft()
          await settle()
          expect([stored.record.irae.note, tab.size]).toEqual(['first', 0])
        })
      })

      // Codex follow-up 2: what was removed and put back, while another device changed the same card.
      describe('an Undo of something removed, beside another change of the same card', () => {
        const K = 'rkCompanyAncient'
        const off = (k, f) => (d) => d.edit(k, (e) => delete e[f])
        const CASES = {
          'the star, the last field': [{ irae: { pin: true } }, off('irae', 'pin'), (r) => (r.irae.m = { 0: true }), { irae: { pin: true, m: { 0: true } } }],
          'the note, the last field': [{ irae: { note: 'x' } }, off('irae', 'note'), (r) => (r.irae.pin = true), { irae: { note: 'x', pin: true } }],
          'the note beside another field': [{ irae: { on: true, note: 'x' } }, off('irae', 'note'), (r) => (r.irae.m = { 0: true }), { irae: { on: true, note: 'x', m: { 0: true } } }],
          'the last tick of a list': [{ irae: { m: { 1: true } } }, (d) => d.edit('irae', (e) => (e.m = {})), (r) => (r.irae.m = { 0: true }), { irae: { m: { 0: true, 1: true } } }],
          'the list of ticks itself': [{ irae: { m: { 1: true } } }, off('irae', 'm'), (r) => (r.irae.m = { 0: true }), { irae: { m: { 0: true, 1: true } } }],
          'a list left empty': [{ irae: { pin: true, m: {} } }, (d) => d.edit('irae', (e) => { delete e.pin; delete e.m }), (r) => (r.irae.note = 'there'), { irae: { pin: true, note: 'there' } }],
          'the whole entry': [{ irae: { pin: true, note: 'x' } }, (d) => d.replace({ mors: { on: true } }), (r) => (r.irae = { m: { 0: true } }), { irae: { pin: true, note: 'x', m: { 0: true } } }],
          'the whole entry, the other change elsewhere': [{ irae: { pin: true } }, (d) => d.replace({ mors: { on: true } }), (r) => (r.crux = { on: true }), { irae: { pin: true }, crux: { on: true } }],
          'the ticks of the class played': [
            { soloOps: { cls: 'Tactical', m: { 1: true } } },
            (d) => d.edit('soloOps', (e) => (e.m = {})),
            (r) => (r.soloOps.m = { 0: true }),
            { soloOps: { cls: 'Tactical', m: { 0: true, 1: true } } },
          ],
          'a tick beside a time': [{ [K]: { rs: { 6: '20' }, r: { 6: true } } }, (d) => d.edit(K, (e) => (e.r = {})), (r) => (r[K].rs[7] = '9'), { [K]: { rs: { 6: '20', 7: '9' }, r: { 6: true } } }],
        }
        const runs = Object.keys(CASES).flatMap((what) => ['the page', 'a reload'].flatMap((how) => [1, 8].map((fails) => [what, how, fails])))
        it.each(runs)('%s: %s, failed saves %i', async (what, how, fails) => {
          const [record, remove, theirs, want] = CASES[what]
          stored.record = { _me: stored.record._me, ...record }
          let d = await opened()
          lost()
          remove(d)
          await settle()
          expect(stored.version).toBe(3)
          d.undoLast()
          for (let i = 0; i < fails; i++) {
            down()
            await d.load()
          }
          expect(d.record).toMatchObject(record)
          other(theirs)
          const there = JSON.parse(JSON.stringify(stored.record))
          if (how === 'a reload') d = await reopened()
          else await d.load()
          await vi.advanceTimersByTimeAsync(0)
          expect(d.record).toEqual(there) // what the other device did stays, and nothing is put back by itself
          expect(d.drafts).toHaveLength(1)
          expect(d.clashes).toEqual([])
          d.restoreDraft()
          await settle()
          expect(stored.record).toMatchObject(want)
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        it('offers nothing for a card that only ended up as an empty entry', async () => {
          stored.record = { _me: stored.record._me }
          const d = await opened()
          d.edit('irae', (e) => (e.pin = true))
          d.edit('irae', (e) => delete e.pin)
          d.edit('mors', (e) => (e.m = {}))
          other((r) => (r.crux = { on: true }))
          await settle()
          expect(puts.map((x) => x[1])).toEqual([409])
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        it.each(['the page', 'a reload'])('asks for the tick again when the other device confirmed the time taken back: %s', async (how) => {
          stored.record[K] = { rs: { 6: '20' }, r: { 6: true } }
          let d = await opened()
          lost()
          d.edit(K, (e) => Object.assign(e, { rs: { 6: '2' }, r: {} }))
          await settle()
          d.undoLast()
          down()
          await settle()
          other((r) => (r[K].r = { 6: true })) // ticked beside '2'
          if (how === 'a reload') d = await reopened()
          else await d.load()
          expect(d.clashes).toEqual([[K, 'rs', '6']])
          d.restoreDraft()
          await settle()
          expect(stored.record[K]).toEqual({ rs: { 6: '20' }, r: {} })
        })

        it.each(['the page', 'a reload'])('leaves a tick alone that the other device gave to another time: %s', async (how) => {
          stored.record[K] = { rs: { 6: '20' }, r: {} }
          let d = await opened()
          lost()
          d.edit(K, (e) => (e.r = { 6: true }))
          await settle()
          d.undoLast()
          down()
          await settle()
          other((r) => (r[K].rs = { 6: '2' })) // a new time, ticked
          if (how === 'a reload') d = await reopened()
          else await d.load()
          expect([d.record[K], d.drafts]).toEqual([{ rs: { 6: '2' }, r: { 6: true } }, []])
        })

        it('says so when the class itself was taken back and the other device went on with it', async () => {
          stored.record.soloOps = { cls: 'Tactical', m: { 1: true } }
          const d = await opened()
          lost()
          d.edit('soloOps', (e) => Object.assign(e, { cls: 'Heavy', byCls: { Tactical: { m: { 1: true } } }, m: {} }))
          await settle()
          d.undoLast()
          down()
          await settle()
          other((r) => (r.soloOps.m = { 0: true }))
          const again = await reopened()
          expect(again.record.soloOps).toMatchObject({ cls: 'Heavy', m: { 0: true } })
          expect(again.clashes).toEqual([['soloOps', 'cls']]) // the ticks of a class go with it
        })
      })

      // Codex final follow-up 1: what several saves became together was never sent, so it proves nothing.
      describe('several failed saves as one, and another device with the same', () => {
        const STAR = { pin: true }
        const OP = { m: { 0: true } }
        const set = (d, entry) => d.edit('irae', (e) => {
          for (const f of Object.keys(e)) delete e[f]
          Object.assign(e, entry)
        })
        const failed = async (d, entries) => {
          for (const entry of entries) {
            down()
            entry ? set(d, entry) : d.load()
            await settle()
          }
        }
        const start = async () => {
          stored = { record: { _me: stored.record._me, irae: {} }, version: 9 }
          return opened()
        }

        it.each([
          ['a new try', 3],
          ['a new try', 7],
          ['a reload', 4],
          ['a reload', 8],
        ])('is a conflict, and never written over: %s after %i more failures', async (how, more) => {
          let d = await start()
          await failed(d, [STAR, OP, ...Array(more).fill(null)])
          other((r) => (r.irae = { ...STAR, ...OP }))
          if (how === 'a reload') d = await reopened()
          else await d.load()
          await settle()
          expect(stored).toMatchObject({ version: 10, record: { irae: { ...STAR, ...OP } } })
          expect(puts.filter((x) => x[1] === 200)).toEqual([])
          expect([d.version, d.record.irae]).toEqual([10, { ...STAR, ...OP }])
          expect(d.drafts.map((x) => x.changes)).toEqual([{ irae: { was: STAR, mine: OP } }]) // the star taken out here
          const again = await reopened()
          expect(again.drafts).toHaveLength(1)
          again.dropDraft()
          await settle()
          expect([stored.version, tab.size]).toEqual([10, 0])
        })

        it('still knows a save that really went out, however many failed after it', async () => {
          const d = await start()
          lost()
          set(d, STAR)
          await settle()
          await failed(d, [{}, ...Array(8).fill(null)])
          await d.load()
          expect(stored).toMatchObject({ version: 11, record: { irae: {} } }) // goes on by itself: no other device
          expect([d.save, d.drafts, tab.size]).toEqual(['saved', [], 0])
        })

        // Small records, so that two devices often say the same.
        it('goes on by itself only after a 409 with a record this page has sent', async () => {
          const entry = fc.record({ pin: fc.constant(true), note: fc.constantFrom('a', 'b'), m: fc.constantFrom({ 0: true }, { 1: true }) }, { requiredKeys: [] })
          const step = fc.oneof(
            { weight: 5, arbitrary: fc.tuple(fc.constant('fail'), entry) },
            { weight: 2, arbitrary: fc.tuple(fc.constant('lost'), entry) },
            { weight: 1, arbitrary: fc.tuple(fc.constantFrom('other', 'reload'), entry) },
          )
          const run = putDocketRecord.getMockImplementation()
          await fc.assert(
            fc.asyncProperty(fc.array(step, { minLength: 4, maxLength: 12 }), entry, async (list, last) => {
              tab.clear()
              stored = { record: { _me: stored.record._me, irae: {} }, version: 9 }
              let d = await reopened()
              const mine = new Set() // what this page sent, as it was
              const over = [] // records of the other device written over without a word of the member
              const sees = JSON.stringify
              let theirs = false
              const put = (how) => async (token, record, version) => {
                const there = sees(stored.record.irae)
                // a save may follow a 409 at once only onto a record this page has sent
                if (theirs && version === stored.version && !mine.has(there)) over.push(there)
                mine.add(sees(record.irae))
                if (how === 'fail') throw refusal(503)
                const got = await run(token, record, version)
                theirs = false
                if (how === 'lost') throw new TypeError('Failed to fetch')
                return got
              }
              for (const [what, value] of [...list, ['other', last], ['ok', {}]]) {
                if (what === 'other') {
                  other((r) => (r.irae = value))
                  theirs = true
                  continue
                }
                if (what === 'reload') d = await reopened()
                else {
                  putDocketRecord.mockReset().mockImplementation(put('ok')).mockImplementationOnce(put(what))
                  if (what !== 'ok') set(d, value)
                  await (d.save === 'error' ? d.load() : d.flush())
                  await vi.advanceTimersByTimeAsync(0)
                }
                if (theirs && d.version === stored.version) theirs = false // read: from here on the member knows it
                while (d.draft) d.dropDraft()
              }
              expect(over).toEqual([])
            }),
            { numRuns: Number(process.env.SIM_RUNS) || 150 },
          )
          putDocketRecord.mockReset().mockImplementation(run)
        })
      })

      // Codex final follow-up 2: the last thing the member did by hand counts, also after a draft was put back.
      describe('a draft put back and then changed by hand', () => {
        const K = 'rkCompanyAncient'
        const L = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
        const CASES = {
          'a star taken out': ['irae', { pin: true, m: { 0: true } }, (e) => delete e.pin, { m: { 0: true } }],
          'a note erased': ['irae', { note: 'x', pin: true }, (e) => delete e.note, { pin: true }],
          'a report link erased': ['irae', { m: { 0: true }, l: { 0: L } }, (e) => (e.l = {}), { m: { 0: true } }],
          'one of two ticks taken out': ['irae', { m: { 0: true, 1: true } }, (e) => (e.m = { 1: true }), { m: { 1: true } }],
          'a requirement unticked': ['irae', { r: { 0: true }, pin: true }, (e) => (e.r = {}), { pin: true }],
          'a run taken out of the list': ['irae', { runs: [{ t: 'one' }, { t: 'two' }] }, (e) => (e.runs = [{ t: 'two' }]), { runs: [{ t: 'two' }] }],
          'a date erased': ['irae', { on: true, date: '2026-01-02' }, (e) => delete e.date, { on: true }],
          'a note written anew': ['irae', { note: 'x', pin: true }, (e) => (e.note = 'y'), { note: 'y', pin: true }],
          'all of it taken out': ['irae', { pin: true }, (e) => delete e.pin, {}],
          'another class picked': [
            'soloOps',
            { cls: 'Heavy', m: { 1: true } },
            (e) => {
              delete e.m
              Object.assign(e, { cls: 'Sniper', byCls: { Heavy: { m: { 1: true } } } })
            },
            { cls: 'Sniper', byCls: { Heavy: { m: { 1: true } } } },
          ],
          'a tick of the class taken out': ['soloOps', { cls: 'Heavy', m: { 1: true, 2: true } }, (e) => (e.m = { 2: true }), { cls: 'Heavy', m: { 2: true } }],
          'a time erased, with its tick': [K, { rs: { 6: '20', 7: '30' }, r: { 6: true, 7: true } }, (e) => Object.assign(e, { rs: { 7: '30' }, r: { 7: true } }), { rs: { 7: '30' }, r: { 7: true } }],
        }
        const bare = (v) =>
          v && typeof v === 'object' && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bare(x)]).filter(([, x]) => x !== undefined && JSON.stringify(x) !== '{}'))
            : v
        const says = (record, k) => bare(record[k] ?? {})
        /** 'mine' waits as a draft: another device saved something else first. */
        const waits = async (k, mine) => {
          stored.record = { _me: stored.record._me }
          const d = await opened()
          d.edit(k, (e) => Object.assign(e, JSON.parse(JSON.stringify(mine))))
          other((r) => (r.mors = { on: true }))
          await settle()
          expect(d.drafts).toHaveLength(1)
          return d
        }
        // how the page comes to offer it again
        const AGAIN = {
          'a reload': async () => reopened(),
          'a failed save and a reload': async () => {
            down()
            await settle()
            return reopened()
          },
          'signing out and in': async (d) => {
            await becomes(d, OUT)
            auth = A
            return reopened()
          },
          'another conflict': async (d) => {
            other((r) => (r.obsidio = { on: true }))
            await settle()
            return d
          },
          'a save whose answer was lost': async () => {
            lost()
            await settle()
            return reopened()
          },
        }
        const runs = Object.keys(CASES).flatMap((what) => Object.keys(AGAIN).map((how) => [what, how]))

        it.each(runs)('%s, then %s: the last change counts, and nothing comes back in between', async (what, how) => {
          const [k, mine, change, want] = CASES[what]
          let d = await waits(k, mine)
          d.restoreDraft()
          expect(says(d.record, k)).toEqual(mine)
          d.edit(k, change)
          d = await AGAIN[how](d)
          for (let i = 0; d.draft; i++) {
            expect(i).toBe(0) // one decision, not one for what was put back and one for what was changed in it
            d.restoreDraft()
            expect(says(d.record, k)).toEqual(want)
          }
          await settle()
          expect(says(stored.record, k)).toEqual(want)
          expect(stored.record.mors).toEqual({ on: true })
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        it.each(runs)('%s, then Undo of that change and %s: the draft is whole again', async (what, how) => {
          const [k, mine, change] = CASES[what]
          let d = await waits(k, mine)
          d.restoreDraft()
          d.edit(k, change)
          d.undoLast()
          d = await AGAIN[how](d)
          if (d.draft) d.restoreDraft()
          await settle()
          expect(says(stored.record, k)).toEqual(mine)
          expect([d.drafts, tab.size]).toEqual([[], 0])
        })

        it.each(['a reload', 'a failed save and a reload', 'signing out and in', 'another conflict'])('offers the whole draft again after Undo of all of it: %s', async (how) => {
          let d = await waits('irae', { pin: true, m: { 0: true } })
          const { changes } = JSON.parse(JSON.stringify(d.draft))
          d.restoreDraft()
          d.edit('irae', (e) => delete e.pin)
          d.undoLast()
          d.undoLast()
          expect(d.draft.changes).toEqual(changes)
          d = await AGAIN[how](d)
          expect(d.drafts.map((x) => x.changes)).toEqual([changes])
        })

        it('offers nothing any more once it was left out', async () => {
          const d = await waits('irae', { pin: true, m: { 0: true } })
          d.restoreDraft()
          d.edit('irae', (e) => delete e.pin)
          d.undoLast()
          d.undoLast()
          d.dropDraft()
          await settle()
          const again = await reopened()
          expect([again.drafts, again.record.irae, tab.size]).toEqual([[], undefined, 0])
        })

        it.each(['a new try', 'a reload'])('leaves what another device set there meanwhile: %s', async (how) => {
          let d = await waits('irae', { pin: true, m: { 0: true } })
          d.restoreDraft()
          d.edit('irae', (e) => delete e.pin)
          other((r) => (r.irae = { pin: true, note: 'there' })) // its own star
          if (how === 'a reload') d = await reopened()
          else await settle()
          while (d.draft) d.restoreDraft()
          await settle()
          expect(stored.record.irae).toEqual({ pin: true, note: 'there', m: { 0: true } })
        })

        it('keeps the other drafts and their order, and takes out only its own part', async () => {
          const d = await waits('irae', { pin: true, m: { 0: true } })
          d.edit('irae', (e) => (e.note = 'second')) // a second draft, on the same card
          other((r) => (r.obsidio = { on: true }))
          await settle()
          d.edit('crux', (e) => (e.on = true)) // and a third
          other((r) => (r.ardens = { on: true }))
          await settle()
          expect(d.drafts).toHaveLength(3)
          d.restoreDraft()
          d.edit('irae', (e) => delete e.pin)
          const again = await reopened()
          expect(again.drafts.map((x) => Object.entries(x.changes).map(([k, c]) => [k, bare(c.mine)]))).toEqual([
            [['irae', { m: { 0: true } }]],
            [['irae', { note: 'second' }]],
            [['crux', { on: true }]],
          ])
          while (again.draft) {
            again.restoreDraft()
            expect(again.record.irae.pin).toBeUndefined()
          }
          await settle()
          expect(stored.record).toMatchObject({ irae: { m: { 0: true }, note: 'second' }, crux: { on: true }, obsidio: { on: true }, ardens: { on: true } })
          expect(tab.size).toBe(0)
        })

        it('keeps an erased note also behind another draft for the same note', async () => {
          const d = await waits('irae', { note: 'first' })
          d.edit('irae', (e) => (e.note = 'second'))
          other((r) => (r.obsidio = { on: true }))
          await settle()
          d.restoreDraft()
          d.edit('irae', (e) => delete e.note) // 'second' still waits
          const again = await reopened()
          while (again.draft) again.restoreDraft()
          await settle()
          expect(says(stored.record, 'irae')).toEqual({})
          expect(tab.size).toBe(0)
        })

        it('keeps the ticks of a class with it while a draft with another class waits', async () => {
          const d = await waits('soloOps', { cls: 'Heavy', m: { 1: true } })
          d.edit('soloOps', (e) => Object.assign(e, { cls: 'Sniper', m: { 2: true } }))
          other((r) => (r.obsidio = { on: true }))
          await settle()
          d.restoreDraft()
          const byHand = { cls: 'Vanguard', byCls: { Heavy: { m: { 1: true } } } }
          d.edit('soloOps', (e) => {
            delete e.m
            Object.assign(e, byHand)
          })
          const again = await reopened()
          const seen = []
          while (again.draft) {
            again.restoreDraft()
            seen.push(says(again.record, 'soloOps'))
          }
          expect(seen).toEqual([{ cls: 'Heavy', m: { 1: true } }, { cls: 'Sniper', m: { 2: true } }, byHand])
        })

        it('asks for a tick again when the time it confirmed was changed on the other device', async () => {
          const d = await waits(K, { rs: { 6: '20' } })
          d.restoreDraft()
          d.edit(K, (e) => (e.r = { 6: true }))
          other((r) => (r[K] = { rs: { 6: '2' }, r: { 6: true } }))
          await settle()
          expect(d.clashes).toContainEqual([K, 'rs', '6'])
          while (d.draft) d.restoreDraft()
          await settle()
          expect(says(stored.record, K)).toEqual({ rs: { 6: '20' } })
        })

        it('still follows the Discord roles', async () => {
          const d = await waits('_me', { coSince: '2020-01-01', tables: [{ n: 'Test table', u: '' }] })
          d.restoreDraft()
          d.edit('_me', (e) => delete e.tables)
          roles.me = { name: 'Test Brother', company: 1 }
          const again = await reopened()
          while (again.draft) again.restoreDraft()
          await settle()
          expect(stored.record._me.co).toBe('co1')
          expect(stored.record._me).not.toHaveProperty('tables')
          expect(stored.record._me).not.toHaveProperty('coSince') // the date belonged to the company of before
        })
      })

      // Any order of changes, Undos, failures, visits and another device that writes other fields of the same cards.
      it('loses nothing, whatever happens in between', async () => {
        const fields = (record, mine) =>
          ['irae', 'mors'].map((k) => {
            const { post, m: { 9: far, ...m } = {}, ...rest } = record[k] ?? {}
            return mine ? { ...rest, m } : { post, far }
          })
        const typed = [fc.constantFrom('note', 'date', 'pin', 'tick'), fc.constantFrom('irae', 'mors'), fc.constantFrom('a', 'b', '')]
        const steps = fc.array(
          fc.oneof(
            { weight: 4, arbitrary: fc.tuple(fc.constant('type'), ...typed) },
            { weight: 4, arbitrary: fc.tuple(fc.constant('slip'), ...typed) }, // changed, saved without an answer, undone
            { weight: 3, arbitrary: fc.constant(['undo']) },
            { weight: 3, arbitrary: fc.tuple(fc.constant('save'), fc.constantFrom('ok', 'lost', 'twice')) },
            { weight: 3, arbitrary: fc.tuple(fc.constant('fails'), fc.integer({ min: 1, max: 7 })) },
            { weight: 3, arbitrary: fc.tuple(fc.constant('other'), fc.constantFrom('irae', 'mors'), fc.constantFrom('x', 'y', '')) },
            { weight: 1, arbitrary: fc.constantFrom(['reload'], ['out']) },
          ),
          { minLength: 3, maxLength: 20 },
        )
        const run = putDocketRecord.getMockImplementation()
        const own = stored.record._me
        await fc.assert(
          fc.asyncProperty(steps, async (list) => {
            stored = { record: { _me: { ...own }, irae: { note: 'base' }, mors: { pin: true } }, version: 2 }
            tab.clear()
            auth = A
            let d = await reopened()
            const decided = () => {
              while (d.draft) d.restoreDraft()
            }
            const save = async (how) => {
              if (how !== 'ok')
                putDocketRecord.mockImplementationOnce(async (...args) => {
                  if (how === 'down') throw refusal(503)
                  await run(...args)
                  if (how === 'twice') return run(...args)
                  throw new TypeError('Failed to fetch')
                })
              await (d.save === 'error' ? d.load() : d.flush())
              await vi.advanceTimersByTimeAsync(0)
              putDocketRecord.mockReset().mockImplementation(run)
              decided()
            }
            const type = (field, k, value) =>
              d.edit(k, (e) => {
                if (field === 'tick') e.m = { ...e.m, [value || 'c']: !e.m?.[value || 'c'] }
                else if (field === 'pin') e.pin ? delete e.pin : (e.pin = true)
                else value ? (e[field] = value) : delete e[field]
              })
            for (const [what, ...how] of list) {
              if (what === 'type') type(...how)
              else if (what === 'save') await save(how[0])
              else if (what === 'fails') for (let i = 0; i < how[0]; i++) await save('down')
              else if (what === 'undo') d.undoLast()
              else if (what === 'slip') {
                const n = d.undo.length
                type(...how)
                const changed = d.undo.length > n
                await save('lost')
                if (changed && d.undo.length > n) d.undoLast()
              } else if (what === 'other')
                other((r) => {
                  const e = (r[how[0]] ??= {})
                  how[1] ? ((e.post = how[1]), (e.m = { ...e.m, 9: true })) : (delete e.post, delete e.m?.[9])
                })
              else {
                if (what === 'out') await becomes(d, OUT)
                auth = A
                d = await reopened()
                decided()
              }
              while (d.draft) d.dropDraft() // Undo took a draft out again: it is not wanted
            }
            const want = [fields(d.record, true), fields(stored.record, false)]
            d = await reopened()
            decided()
            await settle()
            await settle()
            expect([fields(stored.record, true), fields(stored.record, false)]).toEqual(want)
            expect([d.save, d.drafts, tab.size]).toEqual(['saved', [], 0])
          }),
          { numRuns: Number(process.env.SIM_RUNS) || 150 },
        )
      })

      describe('a record at the size a save may have', () => {
        const sized = (bytes, version) => {
          const record = { _me: { co: 'co3', applicant: '<@111111111111111111>' }, irae: { note: '' } }
          record.irae.note = 'x'.repeat(bytes - saveBytes(record, version))
          expect(saveBytes(record, version)).toBe(bytes)
          return record
        }
        const tooLarge = () => {
          const run = putDocketRecord.getMockImplementation()
          putDocketRecord.mockImplementation(async (token, record, version) => {
            if (saveBytes(record, version) > MAX_SAVE_BYTES) {
              puts.push([version, 413])
              throw refusal(413, { error: 'That record is too large to store.' })
            }
            return run(token, record, version)
          })
        }
        beforeEach(() => {
          stored.version = 9
          tooLarge()
        })

        it('is refused as a backup when a save on its way makes the version longer', async () => {
          const d = await opened()
          tick(d, 'numquam')
          const release = hold()
          const saving = d.flush()
          const record = sized(MAX_SAVE_BYTES, 9)
          expect(d.replace(record)).toBe(false)
          expect(d.replace(sized(MAX_SAVE_BYTES - 1, 9))).toBe(true)
          release()
          await saving
          await settle()
          expect(puts.map((x) => x.slice(0, 2))).toEqual([[9, 200], [10, 200]])
          expect([d.save, stored.version]).toEqual(['saved', 11])
        })

        it('is refused as a backup while an earlier save has no answer', async () => {
          const d = await opened()
          lost()
          tick(d, 'numquam')
          await settle()
          expect([d.save, d.version, stored.version]).toEqual(['error', 9, 10])
          expect(d.replace(sized(MAX_SAVE_BYTES, 9))).toBe(false)
        })

        it('is taken as a backup when nothing is on its way', async () => {
          const d = await opened()
          expect(d.replace(sized(MAX_SAVE_BYTES, 9))).toBe(true)
          await settle()
          expect([d.save, stored.version]).toEqual(['saved', 10])
        })

        // Codex review 2026-12-25: a report without its tick gets it as the backup goes in, so the tick counts in the size
        it('counts the ticks the reports of a backup set, and refuses it whole where they make it too large', async () => {
          const d = await opened()
          const reported = (bytes) => {
            const record = sized(bytes, 9)
            record.irae.l = { 0: 'https://discord.com/channels/1/2/3' }
            record.irae.note = record.irae.note.slice(saveBytes(record, 9) - bytes)
            return record
          }
          const before = JSON.stringify(d.record)
          expect(d.replace(reported(MAX_SAVE_BYTES))).toBe(false)
          expect(JSON.stringify(d.record)).toBe(before)
          const r = reported(MAX_SAVE_BYTES - 100)
          const bare = saveBytes(r, 9)
          r.irae.m = { 0: true }
          const fits = reported(MAX_SAVE_BYTES - (saveBytes(r, 9) - bare)) // the tick's bytes left free
          expect(d.replace(fits)).toBe(true)
          expect(d.record.irae.m).toEqual({ 0: true })
          await settle()
          expect([d.save, stored.version, saveBytes(stored.record, 9) <= MAX_SAVE_BYTES]).toEqual(['saved', 10, true]) // sent as version 9
        })

        it('is told from a failed connection when it grows too large, and is not sent again until it changes', async () => {
          const d = await opened()
          d.replace(sized(MAX_SAVE_BYTES, 9))
          await settle()
          tick(d, 'numquam')
          await settle()
          expect(d.save).toBe('large')
          const n = puts.length
          await d.load()
          await d.flush()
          expect([d.status, d.save, puts.length]).toEqual(['ready', 'large', n])
          expect(d.record.numquam).toEqual({ on: true })
          expect(d.sent).toEqual([]) // it was refused: the server cannot have it
          expect((await reopened()).draft.changes).toHaveProperty('numquam')
          const again = useDocket()
          again.restoreDraft()
          await settle()
          expect(again.save).toBe('large')
          note(again, 'short')
          await settle()
          expect(again.save).toBe('saved')
          expect(stored.record).toMatchObject({ irae: { note: 'short' }, numquam: { on: true } })
          expect(tab.size).toBe(0)
        })

        it('goes out again at once when it was changed while the save that was too large ran', async () => {
          const d = await opened()
          d.replace(sized(MAX_SAVE_BYTES, 9))
          await settle()
          tick(d, 'numquam')
          const release = hold()
          const saving = d.flush()
          note(d, 'short')
          release()
          await saving
          await settle()
          expect([d.save, stored.record.irae.note]).toEqual(['saved', 'short'])
        })
      })
    })

    describe('a draft put back', () => {
      const conflicted = async () => {
        const d = await opened()
        other((r) => (r.mors = { on: true }))
        note(d, 'mine')
        await d.flush()
        await settle()
        return d
      }

      it('is still there after a failed save and a reload of the page, until it is saved', async () => {
        let d = await conflicted()
        putDocketRecord.mockRejectedValueOnce(refusal(503))
        d.restoreDraft()
        await settle()
        expect(d.save).toBe('error')
        d = await reopened()
        expect(d.record.irae.note).toBeUndefined()
        d.restoreDraft()
        expect(d.record.irae.note).toBe('mine')
        await settle()
        expect(stored.record.irae.note).toBe('mine')
        expect(tab.size).toBe(0)
        expect((await reopened()).draft).toBeNull()
      })

      it('is still there when the page is read again before the save went out', async () => {
        let d = await conflicted()
        d.restoreDraft()
        d = await reopened()
        expect(d.draft.changes).toHaveProperty('irae')
      })

      it('is still there after another conflict', async () => {
        let d = await conflicted()
        d.restoreDraft()
        other((r) => (r.obsidio = { on: true }))
        await settle()
        expect(d.record).toMatchObject({ obsidio: { on: true } })
        d = await reopened()
        d.restoreDraft()
        await settle()
        expect(stored.record).toMatchObject({ irae: { note: 'mine' }, mors: { on: true }, obsidio: { on: true } })
      })

      it('is not let go by an earlier save that succeeds', async () => {
        let d = await conflicted()
        tick(d, 'numquam')
        const release = hold()
        const saving = d.flush()
        d.restoreDraft()
        putDocketRecord.mockRejectedValueOnce(refusal(503))
        release()
        await saving
        expect(stored.record.numquam).toEqual({ on: true })
        expect(stored.record.irae.note).toBeUndefined()
        d = await reopened()
        d.restoreDraft()
        expect(d.record.irae.note).toBe('mine')
      })

      it('is not offered again when only the answer to its save was lost', async () => {
        const d = await conflicted()
        const put = putDocketRecord.getMockImplementation()
        putDocketRecord.mockImplementationOnce(async (...args) => {
          await put(...args)
          throw new TypeError('Failed to fetch')
        })
        d.restoreDraft()
        await settle()
        expect(d.save).toBe('error')
        const again = await reopened()
        expect(again.record.irae.note).toBe('mine')
        expect(again.draft).toBeNull()
        expect(tab.size).toBe(0)
      })

      it('waits again after Undo, and not any more once it was saved', async () => {
        const d = await conflicted()
        const before = JSON.parse(JSON.stringify(d.record))
        d.restoreDraft()
        d.undoLast()
        expect(d.record).toEqual(before)
        expect(d.draft.changes).toHaveProperty('irae')
        await settle()
        expect((await reopened()).draft.changes).toHaveProperty('irae')
        const e = useDocket()
        e.restoreDraft()
        await settle()
        e.undoLast()
        expect(e.draft).toBeNull()
        expect(e.record).toEqual(before)
      })

      it('is offered to its own account only, and stays gone once left out', async () => {
        let d = await conflicted()
        putDocketRecord.mockRejectedValueOnce(refusal(503))
        d.restoreDraft()
        await settle()
        const own = [stored, roles]
        auth = { token: 'token-b', member: { id: '222222222222222222' } }
        stored = { record: {}, version: 0 }
        await d.load()
        expect(d.draft).toBeNull()
        await settle()
        expect(JSON.stringify(stored.record)).not.toContain('mine')
        auth = A
        ;[stored, roles] = own
        d = await reopened()
        expect(d.draft.changes).toHaveProperty('irae')
        d.dropDraft()
        expect((await reopened()).draft).toBeNull()
        expect(stored.record.irae.note).toBeUndefined()
      })
    })
  })

  describe('signing out and another account', () => {
    const A = { token: 'token-a', member: { id: '111111111111111111' } }
    const B = { token: 'token-b', member: { id: '222222222222222222' } }
    let tab
    beforeEach(() => {
      tab = new Map()
      vi.stubGlobal('sessionStorage', {
        getItem: (k) => tab.get(k) ?? null,
        setItem: (k, v) => tab.set(k, v),
        removeItem: (k) => tab.delete(k),
      })
      auth = A
    })
    afterEach(() => vi.unstubAllGlobals())

    it.each([
      ['answers', undefined],
      ['fails', () => Promise.reject(refusal(503))],
      ['is refused', () => Promise.reject(refusal(401))],
      ['meets a conflict', () => Promise.reject(refusal(409, { record: { ardens: { on: true } }, version: 9 }))],
    ])('lets nothing of the first account reach the second when its late save %s', async (_, outcome) => {
      const d = useDocket()
      await d.load()
      await d.flush()
      tick(d, 'numquam')
      const release = hold(outcome)
      const late = d.flush()
      auth = B
      getDocketRecord.mockResolvedValue({ record: { mors: { on: true } }, version: 4 })
      putDocketRecord.mockImplementation(async (_t, _r, v) => ({ version: v + 1 })) // the second account's own row
      putDocketRecord.mockClear()
      await d.load()
      tick(d, 'obsidio')
      const own = d.flush() // not held up by the first account's save
      release()
      await Promise.all([late, own])
      expect(d.record.numquam).toBeUndefined()
      expect(d.draft).toBeNull()
      expect(d.record._me.applicant).toBe('<@222222222222222222>')
      expect(d.save).toBe('saved')
      const sent = putDocketRecord.mock.calls.map(([token, record]) => [token, record.numquam])
      expect(sent).not.toHaveLength(0)
      for (const x of sent) expect(x).toStrictEqual(['token-b', undefined])
    })

    it('never saves a waiting change under an account that took over without a reload', async () => {
      const d = useDocket()
      await d.load()
      await d.flush()
      putDocketRecord.mockClear()
      tick(d, 'numquam')
      auth = B
      await settle()
      expect(putDocketRecord).not.toHaveBeenCalled()
      expect(d.record).toStrictEqual({})
    })

    it('offers what a run-out sign-in kept from being saved to that account only, also after the page was left', async () => {
      const d = useDocket()
      await d.load()
      await d.flush()
      tick(d, 'numquam')
      putDocketRecord.mockRejectedValueOnce(refusal(401))
      await d.flush()
      expect(d.status).toBe('signin')

      setActivePinia(createPinia()) // Discord's sign-in page and back
      auth = B
      const other = useDocket()
      await other.load()
      expect(other.draft).toBeNull()
      other.reset()

      setActivePinia(createPinia())
      auth = A
      const back = useDocket()
      await back.load()
      expect(back.draft.changes).toMatchObject({ numquam: { mine: { on: true } } })
      back.restoreDraft()
      expect(back.record.numquam).toEqual({ on: true })
      await settle()
      expect(tab.size).toBe(0)
    })
  })
})

describe('undo', () => {
  const ready = async () => {
    const d = useDocket()
    await d.load()
    return d
  }

  it('takes back the last change and saves that too', async () => {
    const d = await ready()
    d.edit('numquam', (e) => (e.on = true))
    d.edit('mors', (e) => (e.on = true))
    expect(d.undoLast()).toBe(true)
    expect(d.record).toStrictEqual({ irae: { on: true }, numquam: { on: true } })
    expect(d.save).toBe('pending')
    d.undoLast()
    expect(d.record).toStrictEqual({ irae: { on: true } })
    expect(d.undoLast()).toBe(false)
  })

  it('keeps no step for a change that changed nothing', async () => {
    const d = await ready()
    d.edit('irae', (e) => (e.on = true))
    expect(d.undo).toHaveLength(0)
  })

  it('undoes a whole engine change and a replaced record in one step each', async () => {
    const d = await ready()
    const out = d.mutate((e) => {
      e.S('numquam').on = true
      e.S('mors').on = true
      return 'done'
    })
    expect(out).toBe('done')
    d.replace({ obsidio: { on: true } })
    expect(d.record).toStrictEqual({ obsidio: { on: true } })
    d.undoLast()
    expect(Object.keys(d.record).sort()).toStrictEqual(['irae', 'mors', 'numquam'])
    d.undoLast()
    expect(d.record).toStrictEqual({ irae: { on: true } })
  })
})

// Codex review 2026-12-25: on a card whose reports tick its operations, a report never stands without its tick
describe('a report and its tick on a card in the new design', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  const opened = async (record) => {
    getDocketRecord.mockResolvedValue({ record, version: 2, me })
    const d = useDocket()
    await d.load()
    return d
  }

  it('keeps them together when a draft goes back in after a conflict (one device replaced it, the other removed it)', async () => {
    const d = await opened({ irae: { m: { 0: true }, l: { 0: L(1) } } })
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: { irae: {} }, version: 3 }))
    d.edit('irae', (x) => (x.l = { 0: L(2) }))
    await d.flush()
    d.restoreDraft()
    expect(d.record.irae).toEqual({ m: { 0: true }, l: { 0: L(2) } })
    expect(d.rules.prog(BY.irae)).toBeGreaterThan(0)
  })

  it('ticks a report finished while the quota was full once room is made', async () => {
    const chaos = BY.blackHelm.ms.filter((i) => FOE[MISSIONS[i][0]] === 'Chaos')
    const [a, b, c] = chaos
    const d = await opened({ blackHelm: { m: { [a]: true, [b]: true }, l: { [a]: L(1), [b]: L(2), [c]: L(3) } } })
    expect(d.record.blackHelm.m[c]).toBeUndefined() // full: two Chaos missions
    d.edit('blackHelm', (x) => {
      delete x.l[a]
      delete x.m[a]
    })
    expect(d.record.blackHelm.m).toEqual({ [b]: true, [c]: true })
  })

  // Codex review 2026-12-25, round 2: an operation's tick, report and proctor mark go back as one
  const conflict = async (start, there, mine) => {
    const d = await opened(start)
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 3 }))
    mine(d)
    await d.flush()
    const clashes = d.clashes.length
    d.restoreDraft()
    return [d, clashes]
  }
  const ob = MISSIONS.findIndex(([n]) => n === 'Obelisk')

  it('never leaves a proctor mark beside another device\'s report', async () => {
    const [d, clashes] = await conflict({ dracoPrimus: { m: { [ob]: true }, l: { [ob]: L(1) } } }, { dracoPrimus: { m: { [ob]: true }, l: { [ob]: L(2) } } }, (d) => d.edit('dracoPrimus', (x) => (x.pr = { [ob]: true })))
    expect([d.record.dracoPrimus, clashes]).toEqual([{ m: { [ob]: true }, l: { [ob]: L(1) }, pr: { [ob]: true } }, 1]) // the clash named, the report the mark confirmed
    const [e, other] = await conflict({ dracoPrimus: { m: { [ob]: true }, l: { [ob]: L(1) } } }, { dracoPrimus: { m: { [ob]: true }, l: { [ob]: L(1) }, pr: { [ob]: true } } }, (d) => d.edit('dracoPrimus', (x) => (x.l = { [ob]: L(2) })))
    expect([e.record.dracoPrimus.l[ob], e.record.dracoPrimus.pr?.[ob], other]).toEqual([L(2), undefined, 1])
  })

  it('ticks no unfinished report for the whole one another device entered', async () => {
    const [d, clashes] = await conflict({ irae: {} }, { irae: { m: { 7: true }, l: { 7: L(1) } } }, (d) => d.edit('irae', (x) => (x.l = { 7: 'pending' })))
    expect([d.record.irae.l, d.record.irae.m?.[7], clashes]).toEqual([{ 7: 'pending' }, undefined, 1])
  })

  it('keeps both reports and the quota where two devices each added an operation that fitted alone', async () => {
    const at = (n) => MISSIONS.findIndex(([m]) => m === n)
    const [dec, rel, fall, obe] = ['Decapitation', 'Reliquary', 'Fall of Atreus', 'Obelisk'].map(at)
    const start = { blackHelm: { m: { [dec]: true, [rel]: true }, l: { [dec]: L(1), [rel]: L(2) } } }
    const there = { blackHelm: { m: { ...start.blackHelm.m, [fall]: true }, l: { ...start.blackHelm.l, [fall]: L(3) } } }
    const [d, clashes] = await conflict(start, there, (d) => d.edit('blackHelm', (x) => ((x.m = { ...x.m, [obe]: true }), (x.l = { ...x.l, [obe]: L(4) }))))
    const s = d.record.blackHelm
    expect([Object.keys(s.l).length, Object.keys(s.m).length, clashes]).toEqual([4, 3, 0])
    expect(MISSIONS.filter((_, i) => s.m[i] && FOE[MISSIONS[i][0]] === 'Chaos')).toHaveLength(2)
  })

  it('takes no older tick away, and leaves cards in the old design alone', async () => {
    const d = await opened({ irae: { m: { 1: true } }, soloOps: { l: { 0: L(1) } } })
    d.edit('irae', (x) => (x.pin = true))
    d.edit('soloOps', (x) => (x.pin = true))
    expect([d.record.irae.m, d.record.soloOps.m]).toEqual([{ 1: true }, undefined])
  })
})
