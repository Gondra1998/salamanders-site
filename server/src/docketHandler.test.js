import { describe, it, expect, vi } from 'vitest'
import { createDocketHandler, MAX_RECORD_BYTES, ROLE_ONLY_RANKS } from './docketHandler.js'
import { COMPANIES, INFIRMARY_ROLE, LEGION_ROLE, SERVO_SKULLS_ROLE } from './rosterLadder.js'
import { ROLE_ONLY } from '../../src/lib/docket/rules.js'

// Invented ids only: real ones never enter the repo.
const ME = '300000000000000001'
const RECORD = { v: 1, items: { irae: { e: '2026-11-01' } } }

function setup({
  verdict = { user: { id: ME }, access: true },
  stored = { record: RECORD, version: 3 },
  put,
  reference,
} = {}) {
  const access = {
    resolve: vi.fn(async () => (verdict instanceof Error ? Promise.reject(verdict) : verdict)),
  }
  const store = {
    get: vi.fn(async () => stored),
    put: vi.fn(put ?? (async (_id, _r, v) => ({ ok: true, version: v + 1 }))),
  }
  const ref = {
    get: vi.fn(
      reference ??
        (async () => ({
          emoji: { Irae: { id: '400000000000000001', animated: false } },
          links: {},
        })),
    ),
  }
  const handle = createDocketHandler({ access, store, reference: ref })
  const ask = (path, method = 'GET', body, type = 'application/json') => {
    const init = {
      method,
      headers: {
        Authorization: 'Bearer invented',
        ...(body === undefined ? {} : { 'Content-Type': type }),
      },
    }
    if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body)
    return handle(new Request(`https://api.test${path}`, init), new URL(`https://api.test${path}`))
  }
  return { ask, access, store, ref }
}

describe('routing', () => {
  it('leaves every other path alone', async () => {
    expect(await setup().ask('/docket')).toBeNull()
    expect(await setup().ask('/docket/record/1')).toBeNull()
  })

  it('refuses other methods before asking Discord', async () => {
    const { ask, access } = setup()
    expect((await ask('/docket/record', 'DELETE')).status).toBe(405)
    expect((await ask('/docket/reference', 'PUT', {})).status).toBe(405)
    expect(access.resolve).not.toHaveBeenCalled()
  })
})

describe('access', () => {
  it('asks for sign-in without an identity', async () => {
    const res = await setup({ verdict: null }).ask('/docket/record')
    expect(res.status).toBe(401)
  })

  it('turns away a member without the Legion standing, and never reads a record', async () => {
    const { ask, store } = setup({
      verdict: { user: { id: ME }, access: false },
    })
    expect((await ask('/docket/record')).status).toBe(403)
    expect(store.get).not.toHaveBeenCalled()
  })

  it('fails closed with 503 when Discord cannot answer', async () => {
    expect((await setup({ verdict: new Error('down') }).ask('/docket/record')).status).toBe(503)
  })

  it('asks Discord fresh for a save, and may reuse a verdict for a read', async () => {
    const { ask, access } = setup()
    await ask('/docket/record')
    await ask('/docket/record', 'PUT', { record: RECORD, version: 3 })
    expect(access.resolve.mock.calls.map((c) => c[1])).toStrictEqual([{ fresh: false }, { fresh: true }])
  })
})

describe('GET /docket/record', () => {
  it("answers the caller's own record, private and not cached", async () => {
    const { ask, store } = setup()
    const res = await ask('/docket/record')
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await res.json()).toStrictEqual({ record: RECORD, version: 3, held: [], tracked: [], me: null })
    expect(store.get).toHaveBeenCalledWith(ME)
  })

  it('names the caller, their company and the honours their Discord roles hold', async () => {
    const roster = {
      members: async () => [
        {
          id: ME,
          name: 'Brother Test',
          avatar: 'https://cdn.test/a.webp',
          roles: ['500000000000000001', COMPANIES[2].roleId, '500000000000000009'],
        },
        { id: '300000000000000002', roles: ['500000000000000002'] },
      ],
    }
    const handle = createDocketHandler({
      access: { resolve: async () => ({ user: { id: ME }, access: true }) },
      store: { get: async () => ({ record: null, version: 0 }) },
      reference: { get: async () => ({}) },
      roster,
      itemRoles: { irae: '500000000000000001', mors: '500000000000000002' },
      deathwatchRoles: ['500000000000000008', '500000000000000009'],
    })
    const url = 'https://api.test/docket/record'
    const res = await handle(new Request(url, { headers: { Authorization: 'Bearer invented' } }), new URL(url))
    // tracked names every key with a role (never a role id), so the page can let those ranks follow the roles
    expect(await res.json()).toStrictEqual({
      record: null,
      version: 0,
      held: ['irae'],
      tracked: ['irae', 'mors'],
      me: { name: 'Brother Test', avatar: 'https://cdn.test/a.webp', company: COMPANIES[2].number, deathwatch: true },
    })
  })

  it('tracks nothing when the roster cannot be read, so the page takes no rank away', async () => {
    const handle = createDocketHandler({
      access: { resolve: async () => ({ user: { id: ME }, access: true }) },
      store: { get: async () => ({ record: null, version: 0 }) },
      reference: { get: async () => ({}) },
      roster: {
        members: async () => {
          throw new Error('Discord is down')
        },
      },
      itemRoles: { rkSergeant: '500000000000000001' },
    })
    const url = 'https://api.test/docket/record'
    const res = await handle(new Request(url, { headers: { Authorization: 'Bearer invented' } }), new URL(url))
    expect(await res.json()).toStrictEqual({ record: null, version: 0, held: [], tracked: [], me: null })
  })
})

describe('PUT /docket/record', () => {
  it('stores under the caller and answers the new version', async () => {
    const { ask, store } = setup()
    const res = await ask('/docket/record', 'PUT', {
      record: RECORD,
      version: 3,
    })
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({ version: 4 })
    expect(store.put).toHaveBeenCalledWith(ME, RECORD, 3)
  })

  it('keeps a Legion or High Command rank held only when the Discord role for it is on the roster', async () => {
    const put = vi.fn(async (_id, _r, v) => ({ ok: true, version: v + 1 }))
    const handle = createDocketHandler({
      access: { resolve: async () => ({ user: { id: ME }, access: true }) },
      store: { put },
      reference: { get: async () => ({}) },
      roster: { members: async () => [{ id: ME, roles: ['500000000000000003'] }] },
      itemRoles: { rkPyreGuard: '500000000000000003', rkChapterMaster: '500000000000000004' },
    })
    const record = {
      rkChapterMaster: { on: true, date: '2026-01-01' },
      rkPyreGuard: { on: true },
      rkCaptain: { on: true },
    }
    const url = 'https://api.test/docket/record'
    const init = {
      method: 'PUT',
      headers: { Authorization: 'Bearer invented', 'Content-Type': 'application/json' },
      body: JSON.stringify({ record, version: 1 }),
    }
    expect((await handle(new Request(url, init), new URL(url))).status).toBe(200)
    expect(put.mock.calls[0][1]).toStrictEqual({
      rkChapterMaster: { date: '2026-01-01' },
      rkPyreGuard: { on: true },
      rkCaptain: { on: true },
    })
  })

  it('drops every role-only held mark when there is no roster to check', async () => {
    const { ask, store } = setup()
    await ask('/docket/record', 'PUT', { record: { rkPyreGuard: { on: true } }, version: 3 })
    expect(store.put).toHaveBeenCalledWith(ME, { rkPyreGuard: {} }, 3)
  })

  it('names the same role-only ranks as the page', () => {
    expect([...ROLE_ONLY].sort()).toStrictEqual([...ROLE_ONLY_RANKS].sort())
  })

  it('answers 409 with what is stored when the version is stale', async () => {
    const newer = { v: 1, items: {} }
    const res = await setup({
      put: async () => ({ ok: false, record: newer, version: 7 }),
    }).ask('/docket/record', 'PUT', { record: RECORD, version: 3 })
    expect(res.status).toBe(409)
    expect(await res.json()).toStrictEqual({ record: newer, version: 7 })
  })

  it.each([
    ['no record', { version: 0 }],
    ['a list for a record', { record: [], version: 0 }],
    ['a negative version', { record: RECORD, version: -1 }],
    ['a fractional version', { record: RECORD, version: 1.5 }],
    ['a list for a body', [RECORD]],
    ['text that is not JSON', 'not json'],
  ])('refuses %s with 400', async (_name, body) => {
    const { ask, store } = setup()
    expect((await ask('/docket/record', 'PUT', body)).status).toBe(400)
    expect(store.put).not.toHaveBeenCalled()
  })

  it('refuses another media type with 415 and a record over the limit with 413', async () => {
    const { ask, store } = setup()
    expect((await ask('/docket/record', 'PUT', { record: RECORD, version: 0 }, 'text/plain')).status).toBe(415)
    const big = { record: { pad: 'x'.repeat(MAX_RECORD_BYTES) }, version: 0 }
    expect((await ask('/docket/record', 'PUT', big)).status).toBe(413)
    expect(store.put).not.toHaveBeenCalled()
  })
})

describe('GET /docket/reference', () => {
  it('answers the emoji and links', async () => {
    const res = await setup().ask('/docket/reference')
    expect(res.status).toBe(200)
    expect(await res.json()).toStrictEqual({
      emoji: { Irae: { id: '400000000000000001', animated: false } },
      links: {},
    })
  })

  it('answers 503 when the reference has never loaded', async () => {
    const res = await setup({
      reference: async () => Promise.reject(new Error('down')),
    }).ask('/docket/reference')
    expect(res.status).toBe(503)
  })
})

describe('Earned by', () => {
  const OTHER = '300000000000000002'
  const GONE = '300000000000000003'
  const NONE = '300000000000000004'
  const members = [
    { id: ME, name: 'Test Brother One', avatar: null, roles: [LEGION_ROLE, '500000000000000001'] },
    { id: OTHER, name: 'Test Brother Two', avatar: 'https://cdn.test/a.png', roles: [LEGION_ROLE, '500000000000000001', '500000000000000002'] },
    { id: GONE, name: 'Test Brother Three', avatar: null, roles: ['500000000000000002'] }, // left the Legion
    { id: NONE, name: 'Test Brother Four', avatar: null, roles: [LEGION_ROLE] }, // holds nothing the Docket knows
  ]
  function earnedSetup({ roster = { members: vi.fn(async () => members) } } = {}) {
    const access = { resolve: vi.fn(async () => ({ user: { id: ME }, access: true })) }
    const handle = createDocketHandler({
      access,
      store: {},
      reference: { get: vi.fn() },
      roster,
      itemRoles: { irae: '500000000000000001', mors: '500000000000000002' },
    })
    const ask = (method = 'GET') =>
      handle(
        new Request('https://api.test/docket/earned', { method, headers: { Authorization: 'Bearer invented' } }),
        new URL('https://api.test/docket/earned'),
      )
    return { ask, roster }
  }

  it('lists every Legion member who holds a Docket role, with those honours, and no id field', async () => {
    const { ask, roster } = earnedSetup()
    const res = await ask()
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.entries).toStrictEqual([
      { name: 'Test Brother One', avatar: null, company: null, held: ['irae'], me: true },
      { name: 'Test Brother Two', avatar: 'https://cdn.test/a.png', company: null, held: ['irae', 'mors'], me: false },
    ])
    for (const id of [ME, OTHER, GONE]) expect(JSON.stringify(body)).not.toContain(id)
    expect(roster.members).toHaveBeenCalledWith({ roles: true })
  })

  it('names the company the roles place a member in', async () => {
    const { COMPANIES } = await import('./rosterLadder.js')
    const roster = {
      members: async () => [{ id: ME, name: 'Test Brother One', avatar: null, roles: [LEGION_ROLE, COMPANIES[2].roleId, '500000000000000001'] }],
    }
    const [entry] = (await (await earnedSetup({ roster }).ask()).json()).entries
    expect(entry.company).toBe(COMPANIES[2].number)
  })

  // Codex 31: the Infirmary is command's to see, servitors and bots are no members; only those the roster lists
  it('leaves out the Infirmary, servitors and bots, whatever they hold', async () => {
    const IRAE = '500000000000000001'
    const roster = {
      members: async () => [
        { id: ME, name: 'Test Brother One', avatar: null, roles: [LEGION_ROLE, IRAE] },
        { id: OTHER, name: 'Test Brother Two', avatar: null, roles: [LEGION_ROLE, INFIRMARY_ROLE, IRAE] },
        { id: GONE, name: 'Test Brother Three', avatar: null, roles: [INFIRMARY_ROLE, IRAE] },
        { id: NONE, name: 'Test Servitor', avatar: null, roles: [LEGION_ROLE, SERVO_SKULLS_ROLE, IRAE] },
        { id: '300000000000000005', name: 'Test Bot', avatar: null, bot: true, roles: [LEGION_ROLE, IRAE] },
      ],
    }
    expect((await (await earnedSetup({ roster }).ask()).json()).entries.map((e) => e.name)).toStrictEqual(['Test Brother One'])
  })

  it('answers 503 while the member list has never loaded', async () => {
    expect((await earnedSetup({ roster: { members: async () => null } }).ask()).status).toBe(503)
  })

  it('takes no PUT: nobody chooses to be listed', async () => {
    expect((await earnedSetup().ask('PUT')).status).toBe(405)
  })
})
