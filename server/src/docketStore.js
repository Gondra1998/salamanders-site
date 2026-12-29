/**
 * Postgres side of the Personal Docket (docketHandler.js): one service record per Discord user in docket_records
 * (schema.sql). The record is the member's own JSON and is never read here; `version` is the optimistic lock that
 * keeps two devices from overwriting each other.
 */
export function createDocketStore(pool) {
  async function get(userId) {
    const { rows } = await pool.query('select record, version from docket_records where user_id = $1', [userId])
    return rows.length ? { record: rows[0].record, version: rows[0].version } : { record: null, version: 0 }
  }

  return {
    /** → { record, version }; { record: null, version: 0 } when nothing is stored yet. */
    get,

    /**
     * Stores `record` if `version` is the stored one (0 for a first save). → { ok: true, version } with the new
     * version, or { ok: false, record, version } with what is stored now, so the page can merge or ask.
     */
    async put(userId, record, version) {
      const json = JSON.stringify(record)
      const { rows } =
        version === 0
          ? await pool.query(
              `insert into docket_records (user_id, record, version) values ($1, $2::jsonb, 1)
               on conflict (user_id) do nothing returning version`,
              [userId, json],
            )
          : await pool.query(
              `update docket_records set record = $2::jsonb, version = version + 1, updated_at = now()
               where user_id = $1 and version = $3 returning version`,
              [userId, json, version],
            )
      if (rows.length) return { ok: true, version: rows[0].version }
      return { ok: false, ...(await get(userId)) }
    },
  }
}
