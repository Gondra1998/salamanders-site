/**
 * A card's Team members field, read against the Legion roster (GET /roster): who is named, and their company, so that a
 * name can be typed and stands in a post as the member's Discord mention, with the company's pauldron before it. Pure.
 *
 * The field stays one comma-separated string ("<@id>, @guest"): what a post prints, and what older records hold.
 */

// Letters as typed: no case, no accents, and the fancy Unicode letters some server names are written in made plain.
const norm = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').trim().replace(/^@/, '').toLowerCase()

/** Everyone on the roster once, by name. */
export function membersOf(roster) {
  const rows = (list) => (list || []).flatMap((r) => r.members || [])
  const all = [
    ...(roster?.branches || []).flatMap((b) => [...(b.head?.members || []), ...(b.aside || []), ...rows(b.rows)]),
    ...rows(roster?.highCommand),
    ...rows(roster?.unassigned?.rows),
  ]
  return [...new Map(all.map((m) => [m.id, m])).values()].sort((a, b) => a.name.localeCompare(b.name))
}

/** roster → find(text): the member a mention (<@id>, @id) or a server name means, or undefined. Without a roster: none. */
export function memberFinder(roster) {
  const all = membersOf(roster)
  const byId = new Map(all.map((m) => [m.id, m]))
  const byName = new Map(all.map((m) => [norm(m.name), m]))
  return (text) => byId.get(/^<?@?!?(\d{17,20})>?$/.exec(text.trim())?.[1]) || byName.get(norm(text))
}

/** The members whose name holds what was typed; a name with a word that starts with it comes first. */
export function suggest(members, typed) {
  const q = norm(typed)
  if (!q) return []
  const rank = (m) => ` ${norm(m.name)}`.indexOf(' ' + q) < 0
  return members.filter((m) => norm(m.name).includes(q)).sort((a, b) => rank(a) - rank(b))
}

/**
 * The field → [{ text, name, company }]: text as a post prints it (a member's mention), name as the page shows it.
 * A server name may hold a comma itself ("Brother X, 4th Co.").
 */
export function readTeam(field, find = () => undefined) {
  const parts = (field || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
  const out = []
  for (let i = 0; i < parts.length; i++) {
    const both = i + 1 < parts.length && find(`${parts[i]}, ${parts[i + 1]}`)
    const m = both || find(parts[i])
    out.push({ text: m ? `<@${m.id}>` : parts[i], name: m?.name ?? parts[i], company: m?.company ?? null })
    if (both) i++
  }
  return out
}

/** Whether only the roster can tell how many a field names: a typed name before a comma may be one member's ("Brother X, 4th Co."). */
export const needsRoster = (field) => /[^>\s]\s*,/.test(field || '')

/** Whether a field names anybody: commas and spaces alone, as an import may bring, do not. */
export const isNamed = (field) => readTeam(field).length > 0

const idOf = (text) => /^<?@?!?(\d{17,20})>?$/.exec((text || '').trim())?.[1]
/** Who a field names besides you (me: your mention, `_me.applicant`), each once: nobody is their own team mate (Codex, 2026-12-26). */
export function othersIn(field, me, find) {
  const mine = idOf(me)
  const key = (x) => idOf(x.text) ?? x.text.toLowerCase()
  return [
    ...new Map(
      readTeam(field, find)
        .filter((x) => !mine || idOf(x.text) !== mine)
        .map((x) => [key(x), x]),
    ).values(),
  ]
}
