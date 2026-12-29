/**
 * The Personal Docket: each Legion member's own service record, kept on the server under their Discord id, plus the
 * reference data the page needs from Discord (docketReference.js). Who may use it is the Reliquarium's rule, asked of
 * Discord live (galleryAccess.js): the Legion role, or the guild owner or an Administrator.
 *
 *   GET /docket/reference   200 { emoji: { Name: { id, animated } }, links: { key: url } }
 *   GET /docket/record      200 { record, version, held, tracked, me }   record null and version 0 before the first save;
 *                           held: the item keys whose Discord roles the caller holds (the Verified mark), from the roster
 *                           cache; tracked: every item key DOCKET_ROLES names (keys only), so the page lets those ranks
 *                           follow the roles, or [] when the roster could not be read (then nothing is taken away);
 *                           me: { name, avatar, company, deathwatch } as the guild has them (company: a number from
 *                           the roles, or null; deathwatch: holds Deathwatch Deployment or Deathwatch Command), null when the roster could not be read or does not list the caller
 *   PUT /docket/record      { record, version } → 200 { version } | 409 { record, version } (stale: what is stored now)
 *                           a Legion or High Command rank (ROLE_ONLY_RANKS) is stored as held only when the caller's
 *                           Discord role for it (DOCKET_ROLES) is on the roster; otherwise its held mark is dropped
 *   GET /docket/earned      200 { entries: [{ name, avatar, company, held, me }], checkedAt }: every member the roster
 *                           lists (routeOf 'roster': no Infirmary, no servitors; Codex 31) who holds the Discord role of
 *                           a rank or accolade (DOCKET_ROLES), with those item keys, from the roster's cache: a card's
 *                           "Earned by" (user, 2026-12-28; replaces the Hall of Honours' opt-in). No id field; an avatar
 *                           url holds the member's id, as the roster (/roster) sends the same members' ids already (Codex 32)
 *
 *   400 a body that is not { record: object, version: whole number ≥ 0 } · 401 no or invalid token
 *   403 not a Legion member · 405 another method · 413 a record over MAX_RECORD_BYTES · 415 not JSON
 *   503 Discord could not answer (or the reference has never loaded)
 *
 * Every answer is private and not cached: a record is one member's own.
 */
import { readJson, reply } from './httpReply.js'
import { companyOf, routeOf } from './rosterCore.js'

export const MAX_RECORD_BYTES = 512 * 1024

const PRIVATE = { 'Cache-Control': 'private, no-store' }
const answer = (status, body) => reply(status, body, PRIVATE)
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

const PATHS = ['/docket/reference', '/docket/record', '/docket/earned']

// The ranks only a Discord role grants: the page's Legion Command and High Command sections (src/lib/docket/rules.js
// ROLE_ONLY; a test keeps both lists the same). The page never lets them be ticked; this keeps a hand-made save honest.
export const ROLE_ONLY_RANKS = [
  'rkMasteroftheForge',
  'rkMasterofSanctity',
  'rkChiefApothecary',
  'rkChiefLibrarian',
  'rkVenerableDreadnought',
  'rkChapterMaster',
  'rkPyreGuard',
  'rkPrimarchtheLordofDrakes',
]

export function createDocketHandler({ access, store, reference, roster = null, itemRoles = {}, deathwatchRoles = [] }) {
  const byRole = Object.entries(itemRoles) // [item key, role id]
  const heldBy = (member) => byRole.filter(([, role]) => member.roles.includes(role)).map(([key]) => key)
  // the caller's { held, me } from the roster cache; null when there is no roster to read (fail closed: holds nothing)
  async function standingOf(userId) {
    try {
      const members = roster && (await roster.members({ roles: true }))
      if (!members) return null
      const mine = members.find((m) => m.id === userId)
      if (!mine) return { held: [], me: null }
      const { company } = companyOf(new Set(mine.roles))
      const deathwatch = deathwatchRoles.some((role) => mine.roles.includes(role))
      return { held: heldBy(mine), me: { name: mine.name, avatar: mine.avatar ?? null, company, deathwatch } }
    } catch {
      return null
    }
  }

  // the Legion's holders of the Docket's roles: what Discord shows every member already
  async function earned(me) {
    const members = roster ? await roster.members({ roles: true }) : null
    if (!members) return null
    const entries = members.flatMap((m) => {
      const held = heldBy(m)
      // only those the roster lists: the Infirmary is command's to see, servitors are no members (Codex 31)
      if (!held.length || routeOf({ ...m, roles: new Set(m.roles) }) !== 'roster') return []
      // company: a number, as on the roster, or null
      return [{ name: m.name, avatar: m.avatar ?? null, company: companyOf(new Set(m.roles)).company, held, me: m.id === me }]
    })
    return { entries, checkedAt: new Date().toISOString() }
  }

  return async function handle(request, url) {
    const path = url.pathname
    if (!PATHS.includes(path)) return null
    const allowed = path === '/docket/record' ? ['GET', 'PUT'] : ['GET']
    if (!allowed.includes(request.method)) return answer(405, { error: `Use ${allowed.join(' or ')}.` })

    let caller
    try {
      caller = await access.resolve(request, {
        fresh: request.method === 'PUT',
      })
    } catch {
      return answer(503, { error: 'Discord could not be reached. Try again.' })
    }
    if (!caller) return answer(401, { error: 'Sign in with Discord.' })
    if (!caller.access)
      return answer(403, {
        error: 'The Personal Docket is for Legion members.',
      })

    if (path === '/docket/reference') {
      try {
        return answer(200, await reference.get())
      } catch {
        return answer(503, {
          error: 'Discord could not be reached. Try again.',
        })
      }
    }

    const userId = caller.user.id
    if (path === '/docket/earned') {
      const got = await earned(userId)
      return got ? answer(200, got) : answer(503, { error: 'The member list is not loaded yet. Try again.' })
    }
    if (request.method === 'GET') {
      const [saved, standing] = await Promise.all([store.get(userId), standingOf(userId)])
      return answer(200, {
        ...saved,
        held: standing?.held ?? [],
        tracked: standing ? byRole.map(([key]) => key) : [],
        me: standing?.me ?? null,
      })
    }

    const read = await readJson(request, {
      maxBytes: MAX_RECORD_BYTES,
      tooLarge: 'That record is too large to store.',
    })
    if (read.status) return answer(read.status, { error: read.error })
    const body = read.body
    if (!isPlainObject(body) || !isPlainObject(body.record) || !Number.isSafeInteger(body.version) || body.version < 0) {
      return answer(400, { error: 'Send { record, version }.' })
    }
    const held = new Set((await standingOf(userId))?.held)
    for (const k of ROLE_ONLY_RANKS) {
      const entry = body.record[k]
      if (isPlainObject(entry) && 'on' in entry && !held.has(k)) delete entry.on
    }
    const saved = await store.put(userId, body.record, body.version)
    return saved.ok ? answer(200, { version: saved.version }) : answer(409, { record: saved.record, version: saved.version })
  }
}
