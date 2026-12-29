import { describe, it, expect } from 'vitest'
import { createDocketStore } from './docketStore.js'

// The SQL runs against real Postgres only in the e2e stack; here a recording pool pins what the store asks for.
// `script` maps a lowercase SQL fragment to the rows that statement answers with.
function fakePool(script = []) {
  const log = []
  const query = async (sql, params) => {
    const s = sql.replace(/\s+/g, ' ').trim().toLowerCase()
    log.push({ sql: s, params })
    const hit = script.find(([fragment]) => s.includes(fragment))
    return { rows: hit ? hit[1] : [] }
  }
  return { pool: { query }, log }
}

const ME = '300000000000000001'
const RECORD = { v: 1 }

describe('get', () => {
  it('is empty at version 0 before the first save', async () => {
    expect(await createDocketStore(fakePool().pool).get(ME)).toStrictEqual({
      record: null,
      version: 0,
    })
  })

  it("answers the caller's row", async () => {
    const { pool, log } = fakePool([['from docket_records', [{ record: RECORD, version: 2 }]]])
    expect(await createDocketStore(pool).get(ME)).toStrictEqual({
      record: RECORD,
      version: 2,
    })
    expect(log[0].params).toStrictEqual([ME])
  })
})

describe('put', () => {
  it('inserts a first save at version 1', async () => {
    const { pool, log } = fakePool([['insert into docket_records', [{ version: 1 }]]])
    expect(await createDocketStore(pool).put(ME, RECORD, 0)).toStrictEqual({
      ok: true,
      version: 1,
    })
    expect(log[0].sql).toContain('on conflict (user_id) do nothing')
    expect(log[0].params).toStrictEqual([ME, JSON.stringify(RECORD)])
  })

  it('updates only the version it was given, and bumps it', async () => {
    const { pool, log } = fakePool([['update docket_records', [{ version: 4 }]]])
    expect(await createDocketStore(pool).put(ME, RECORD, 3)).toStrictEqual({
      ok: true,
      version: 4,
    })
    expect(log[0].sql).toContain('where user_id = $1 and version = $3')
    expect(log[0].params).toStrictEqual([ME, JSON.stringify(RECORD), 3])
  })

  it('answers what is stored now when the version is stale (update or a lost first-save race)', async () => {
    const stored = { record: { v: 1, newer: true }, version: 5 }
    for (const version of [3, 0]) {
      const { pool } = fakePool([['select record, version', [stored]]])
      expect(await createDocketStore(pool).put(ME, RECORD, version)).toStrictEqual({ ok: false, ...stored })
    }
  })
})
