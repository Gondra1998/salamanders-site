// A backup of the whole record: the record as JSON, marked `_docket: 1`. It is read and checked here, before the store
// takes it: every field the page reads must have the form the page writes, or a tab breaks on it later. A field the
// page does not know passes as it is.
import { BY } from './rules.js'

/** The most a save may send, as JSON in UTF-8 bytes: { record, version } (server/src/docketHandler.js MAX_RECORD_BYTES). */
export const MAX_SAVE_BYTES = 512 * 1024
export const saveBytes = (record, version) => new TextEncoder().encode(JSON.stringify({ record, version })).length

const VERSION = 1
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

// Each check says whether a value has its form. A missing or null field is fine anywhere but in a list.
const text = (v) => typeof v === 'string'
const textOrNumber = (v) => text(v) || Number.isFinite(v)
const count = (v) => Number.isInteger(v) && v >= 0 && v <= 9999 // a count is drawn as that many rows
const date = (v) => {
  if (v === '') return true
  if (!text(v) || !/^\d{4}-\d\d-\d\d$/.test(v)) return false
  const d = new Date(v + 'T00:00Z')
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v) // 30 February reads as 2 March
}
const listOf = (ok) => (v) => Array.isArray(v) && v.every(ok)
const mapOf = (ok) => (v) => isObject(v) && Object.values(v).every((x) => x == null || ok(x))
/** The first field of `fields` that `v` has in another form; undefined if none. */
const badField = (v, fields) => Object.keys(fields).find((f) => v[f] != null && !fields[f](v[f]))
const shape = (fields) => (v) => isObject(v) && !badField(v, fields)

// a word would count as a tick: "false" too. The page and the older tool only ever wrote true and false.
const tick = (v) => typeof v === 'boolean'
const TICKS = mapOf(tick)
const TEXTS = mapOf(text)
// a run's kill reports: a list for every row it names (the card counts them), never null
const RUN_KILLS = (v) => isObject(v) && Object.values(v).every(listOf(text))
// a list of such objects, no two with one id
const ownIds = (fields) => (v) => {
  const ids = Array.isArray(v) ? v.map((x) => x?.id).filter((id) => id != null) : []
  return listOf(shape(fields))(v) && new Set(ids).size === ids.length
}
const ENTRY = {
  on: tick,
  pin: tick,
  date,
  n: count,
  ...Object.fromEntries(['post', 'rq', 'u', 'note', 'team', 'cls'].map((f) => [f, text])),
  ...Object.fromEntries(['m', 'r', 'pr'].map((f) => [f, TICKS])),
  ...Object.fromEntries(['l', 'rl', 'rs', 'rn', 'sm', 'tc', 'mn'].map((f) => [f, TEXTS])), // sm: the map each Siege row was run on; tc: each member's class; mn: each operation's brothers
  ll: mapOf(listOf(text)),
  sq: mapOf(TEXTS), // the squad of each report of a row (Mechadendrite Expert)
  tm: mapOf(mapOf(count)), // and its mission
  wc: mapOf(mapOf((v) => v === true || ['u', '0', '1'].includes(v))), // each mission's checks (verify.js), and its team incapacitations
  wk: mapOf(count), // a mission's kills waiting for their report (verify.js)
  parts: listOf(text), // a post Discord split: its further parts (a Sergeant-at-Arms report)
  // a run's id is its own: the page names a run by it (DocketCard) and a draft matches runs by it (draft.js)
  runs: ownIds({ t: text, d: date, u: text, m: TICKS, l: TEXTS, note: text, id: text, map: text, cls: text, ll: RUN_KILLS }),
  mb: listOf(shape({ w: text, c: text, u: text, ops: listOf(shape({ m: count, c: text, u: text })) })),
  byCls: mapOf(shape({ m: TICKS, l: TEXTS, team: text })),
}
const entryOf = (a) => ({
  ...ENTRY,
  ...Object.fromEntries((a.ctr || []).map(([c]) => [c, count])),
  ...Object.fromEntries(['n', ...(a.ctr || []).map(([c]) => c)].map((c) => ['cl_' + c, TEXTS])),
  ...Object.fromEntries((a.ctr || []).map(([c]) => ['op_' + c, mapOf(count)])), // the operation each link reports (ctrFoe)
})
// [what the message calls it, its fields]
const OWN = {
  _me: ['Settings', { co: text, coSince: date, applicant: text, thread: text, tables: listOf(shape({ n: text, u: text, for: text })) }],
  _dm: [
    'Draconis Medals',
    { c: mapOf(textOrNumber), w: listOf(textOrNumber), h: ownIds({ id: text, y: textOrNumber, mo: text, p: textOrNumber, u: text, x: text }) },
  ],
  _sr: [
    'Service Record',
    {
      l: listOf(shape({ k: text, t: text, co: text, from: date, fromUrl: text, note: text, noteUrl: text, end: text, to: date, toUrl: text })),
    },
  ],
}
const FIELD = {
  on: 'earned',
  pin: 'star',
  pr: 'proctors',
  byCls: 'classes',
  cls: 'classes',
  co: 'company',
  note: 'note',
  post: 'report link',
  posts: 'granted posts', // a medal card's as a draft has them (byHand in rules.js)
  u: 'report link',
  rn: 'names',
  mn: 'operation brothers',
  wc: 'mission checks',
  wk: 'kills waiting for a report',
  rs: 'times and scores',
  sm: 'Siege maps',
  date: 'date',
  coSince: 'date',
  l: 'reports',
  ll: 'reports',
  rl: 'reports',
  m: 'operations',
  r: 'requirements',
  n: 'count',
  team: 'team',
  runs: 'runs',
  h: 'history',
  tables: 'tables',
}

/**
 * What the page calls an entry, and a field of it: ['Irae Draconis', 'note']; the field '' where it has no plain name. A
 * contest row (field rs, its number) goes by its own text: ['Company Ancient', 'Heldrake slain'].
 */
export function placeOf(k, field, row) {
  if (field === 'rs' && BY[k]?.req?.[row]?.sc) return [BY[k].n, BY[k].req[row].t.replace(/\{\w+\}\s?/g, '')]
  const name = Object.hasOwn(OWN, k) ? OWN[k][0] : Object.hasOwn(BY, k) ? BY[k].n : k
  return [name, k === '_sr' ? 'entries' : (Object.hasOwn(FIELD, field) && FIELD[field]) || '']
}

/** A backup's text → { record }, or { error }: what is wrong with it, for the member. Nothing is changed here. */
export function readBackup(json) {
  let v
  try {
    v = JSON.parse(json)
  } catch {
    v = null
  }
  if (!isObject(v) || !v._docket) return { error: "That isn't a Docket backup." }
  if (v._docket !== VERSION) return { error: 'This backup was made by another version of the Docket and cannot be read here.' }
  const { _docket, ...record } = v
  for (const [k, entry] of Object.entries(record)) {
    const fields = Object.hasOwn(OWN, k) ? OWN[k][1] : Object.hasOwn(BY, k) ? entryOf(BY[k]) : null
    if (!fields || entry === null) continue
    const bad = isObject(entry) ? badField(entry, fields) : ''
    if (bad !== undefined) {
      const [name, what] = placeOf(k, bad)
      return { error: `This backup is damaged: “${name}”${what ? ` (${what})` : ''} cannot be read.` }
    }
  }
  return { record }
}
