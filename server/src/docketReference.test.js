import { describe, it, expect, vi } from 'vitest'
import { createDocketReference, parseDocketLinks, parseDocketRoles } from './docketReference.js'

// Invented ids only.
const GUILD = '100000000000000001'
const CH = '200000000000000001'
const MSG = '200000000000000002'

describe('parseDocketLinks', () => {
  it('joins channel and channel/message paths to the guild', () => {
    expect(parseDocketLinks(JSON.stringify({ irae: CH, run_1: `${CH}/${MSG}` }), GUILD)).toStrictEqual({
      links: {
        irae: `https://discord.com/channels/${GUILD}/${CH}`,
        run_1: `https://discord.com/channels/${GUILD}/${CH}/${MSG}`,
      },
      dropped: 0,
    })
  })

  it('drops entries that are not a key and a path, and counts them', () => {
    const raw = JSON.stringify({
      ok: CH,
      'bad key': CH,
      url: 'https://evil.test',
      short: '123',
      num: 5,
    })
    expect(parseDocketLinks(raw, GUILD)).toStrictEqual({
      links: { ok: `https://discord.com/channels/${GUILD}/${CH}` },
      dropped: 4,
    })
  })

  it('serves nothing when unset, without a guild, or not a JSON object', () => {
    expect(parseDocketLinks(undefined, GUILD)).toStrictEqual({
      links: {},
      dropped: 0,
    })
    expect(parseDocketLinks(JSON.stringify({ a: CH }), undefined)).toStrictEqual({ links: {}, dropped: 0 })
    expect(parseDocketLinks('{nope', GUILD)).toStrictEqual({
      links: {},
      dropped: -1,
    })
    expect(parseDocketLinks('[]', GUILD)).toStrictEqual({
      links: {},
      dropped: -1,
    })
  })
})

describe('createDocketReference', () => {
  const EMOJI = [
    { name: 'Irae', id: '400000000000000001' },
    { name: 'Flame', id: '400000000000000002', animated: true },
    { name: 'NoId' },
  ]

  it('maps the guild emoji by name and keeps them for the ttl', async () => {
    let t = 0
    const discord = { emojis: vi.fn(async () => EMOJI) }
    const ref = createDocketReference({
      discord,
      links: { a: 'x' },
      ttlMs: 100,
      now: () => t,
    })
    const want = {
      emoji: {
        Irae: { id: '400000000000000001', animated: false },
        Flame: { id: '400000000000000002', animated: true },
      },
      links: { a: 'x' },
      roles: {},
    }
    expect(await ref.get()).toStrictEqual(want)
    t = 99
    await ref.get()
    expect(discord.emojis).toHaveBeenCalledTimes(1)
    t = 100
    await ref.get()
    expect(discord.emojis).toHaveBeenCalledTimes(2)
  })

  it('keeps serving the last good list when Discord fails, and throws only before the first', async () => {
    let t = 0
    const discord = {
      emojis: vi
        .fn()
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValueOnce(EMOJI)
        .mockRejectedValue(new Error('down')),
    }
    const ref = createDocketReference({
      discord,
      links: {},
      ttlMs: 10,
      now: () => t,
    })
    await expect(ref.get()).rejects.toThrow('down')
    expect(Object.keys((await ref.get()).emoji)).toStrictEqual(['Irae', 'Flame'])
    t = 50
    expect(Object.keys((await ref.get()).emoji)).toStrictEqual(['Irae', 'Flame'])
  })
})

describe('parseDocketRoles', () => {
  it('splits item roles from post mentions', () => {
    const raw = JSON.stringify({
      irae: '500000000000000001',
      _dmCommand: ['500000000000000002', '500000000000000003'],
      _one: '500000000000000004',
    })
    expect(parseDocketRoles(raw)).toStrictEqual({
      items: { irae: '500000000000000001' },
      mentions: { _dmCommand: ['500000000000000002', '500000000000000003'], _one: ['500000000000000004'] },
      dropped: 0,
    })
  })

  it('drops what is not a key and role ids, and an item with several roles', () => {
    const raw = JSON.stringify({
      'bad key': '500000000000000001',
      short: '123',
      list: ['500000000000000001', '500000000000000002'],
      _none: [],
    })
    expect(parseDocketRoles(raw)).toStrictEqual({ items: {}, mentions: {}, dropped: 4 })
  })

  it('serves nothing when unset or not a JSON object', () => {
    expect(parseDocketRoles(undefined).dropped).toBe(0)
    expect(parseDocketRoles('[').dropped).toBe(-1)
    expect(parseDocketRoles('[]').dropped).toBe(-1)
  })

  it('hands the mentions to the page with the reference', async () => {
    const ref = createDocketReference({
      discord: { emojis: async () => [] },
      links: {},
      mentions: { _x: ['500000000000000001'] },
    })
    expect((await ref.get()).roles).toStrictEqual({ _x: ['500000000000000001'] })
  })
})
