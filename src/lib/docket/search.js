/**
 * The Docket's search (Phase 10.6): every text a card holds, each with the place on the card it leads to (its data-at), and
 * the reason a card was found. Pure: the page passes its filter (keep) and, under Ready to submit, what is ready.
 * Nothing is stored.
 */
import { CATS, MISSIONS } from './catalogue.js'
import { BY, asReq, familyOf, msOf, opAt } from './rules.js'

// the order a reason is chosen in; a name or class matched exactly comes first of all (rank 0). An operation the card shows
// comes before a summary that names it too, so that its row leads to the tick (Codex review of 10.6)
const FIELDS = ['name', 'class', 'operation', 'summary', 'requirement', 'rules', 'details', 'note']
export const LABEL = {
  class: 'Class',
  summary: 'Summary',
  operation: 'Operation',
  requirement: 'Requirement',
  rules: 'Every operation',
  details: 'Details',
  note: 'Section note',
}
// {Emoji} tokens out; a text keeps its lines, so that a sentence ends where the card ends it
const plain = (t) =>
  String(t ?? '')
    .replace(/\{\w+\}\s?/g, '')
    .replace(/\*\*/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
const flat = (t) => t.replace(/\s+/g, ' ')

// each card's category and its section's notes, in catalogue order
const ORDER = []
const PLACE = {}
for (const [, title, secs] of CATS)
  for (const [head, notes, items] of secs)
    for (const a of items) {
      PLACE[a.k] = { title, head, notes: notes || [] }
      ORDER.push(a)
    }

// what never changes on a card: name, summary, requirement rows (and their block headings), rules, details, section notes
const STATIC = {}
function fixed(a) {
  if (STATIC[a.k]) return STATIC[a.k]
  const at = (i) => 'r-' + i
  const rows = (a.req || []).flatMap((x, i) => {
    const q = asReq(x)
    if (q.inTracker || q.gone) return [] // not on the card: its tracker holds it, or it is no longer asked
    // shortcut: a company's own rows (only) are left out of the index, which knows no member; index them by company if members search for them
    if (q.only) return []
    return [q.hd && { field: 'requirement', text: plain(q.hd), at: at(i) }, q.t && { field: 'requirement', text: plain(q.t), at: at(i) }]
  })
  const { head, notes } = PLACE[a.k]
  return (STATIC[a.k] = [
    { field: 'name', text: a.n },
    a.s && { field: 'summary', text: plain(a.s) },
    ...rows,
    a.mhd && { field: 'rules', text: plain(a.mhd), first: true },
    a.d && { field: 'details', text: plain(a.d) },
    ...notes.map((n) => ({ field: 'note', text: plain(n.t ?? n), head })), // a note with its post: { t, link }
  ].filter(Boolean))
}
// a card's texts with its operations
function entries(a) {
  const ops = msOf(a)
  return fixed(a)
    .map((e) => (e.first && ops.length ? { ...e, at: opAt(a, ops[0]) } : e))
    .concat(ops.map((i) => ({ field: 'operation', text: MISSIONS[i][0], at: opAt(a, i) })))
}

export const wordsOf = (query) =>
  String(query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
const has = (text, words) => {
  const low = text.toLowerCase()
  return words.every((w) => low.includes(w))
}
/**
 * The part of a text a reason shows: the whole sentences that hold the words, never cut inside one, so that "not Vox Liberatis"
 * or "don't count" stays with the name it is about. Sentences end at a line break or at . ! ? before a space.
 */
export function sentencesOf(text, words) {
  const all = text
    .split(/\n+|(?<=[.!?])\s+/)
    .map(flat)
    .filter(Boolean)
  const held = all.filter((s) => words.some((w) => s.toLowerCase().includes(w)))
  return (held.length ? held : all).join(' … ')
}
/** A text in parts, the words marked: [{ t, m }]. split with one group gives what lies between and what matched, by turns. */
export function marks(text, words) {
  const find = [...words].sort((x, y) => y.length - x.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  if (!find.length) return [{ t: text, m: false }]
  return text
    .split(new RegExp(`(${find.join('|')})`, 'gi'))
    .map((t, i) => ({ t, m: i % 2 === 1 }))
    .filter((p) => p.t)
}

// the hits on one item, each with the field it is in; the name and summary together count as one place too
function hitsOf(a, words) {
  const out = entries(a).filter((e) => has(e.text, words))
  if (!out.some((e) => e.field === 'name' || e.field === 'summary') && a.s && has(`${a.n} ${a.s}`, words)) out.unshift({ field: 'summary', text: plain(a.s) })
  return out
}
const rankOf = (hit, exact) => (['name', 'class'].includes(hit.field) ? (hit.text.toLowerCase() === exact ? 0 : 1) : hit.field === 'summary' ? 2 : 3)
const order = (x, y) => FIELDS.indexOf(x.field) - FIELDS.indexOf(y.field)
// which hit a row shows and leads to: as rankOf, but an operation as good as a summary (FIELDS then puts it first). The row's
// place in the list stays its best rankOf.
const pickOf = (hit, exact) => (hit.field === 'operation' ? 2 : rankOf(hit, exact))

/**
 * What a search finds, grouped by category: { groups: [[title, units]], count }, or null for an empty search.
 * A unit is one row: { a, item, card, open, focus, hit, why, more, rank }. a: what was found; item: what the hit is on (a class of
 * a, or a), whose state the row shows; card: the card it opens in; open: the key the page opens (a class stands in its
 * accolade's card); focus: the card element the field is in; hit.at: the field.
 * - ready (a Set, under Ready to submit): each ready card, class and tracker stands by itself, found by its own texts.
 * - else: a class is found by the accolade that holds it; keep(a) is the page's filter, asked of the class for a hit on it;
 *   keep(a, true) asks of an accolade with classes whether it passes by itself, not by one of them.
 * A tracker whose card is found as well, by as good a hit (its name, say), stands inside that card (Phase 10.2); found better
 * itself ("teams": its name, the card's requirement), it stands by itself. count: the rows after filter and grouping, all of them.
 * Exact names and classes come first, in their category, and their category before the others.
 */
export function search(query, { ready = null, keep = () => true } = {}) {
  const words = wordsOf(query)
  if (!words.length) return null
  const exact = words.join(' ')
  const own = (a) => hitsOf(a, words)
  const rank = (hits) => Math.min(...hits.map((h) => rankOf(h, exact)))
  // a tracker goes inside its card where that card's hits are as good as its own
  const inside = (hits, cardHits) => cardHits.length > 0 && rank(cardHits) <= rank(hits)
  const units = []
  const add = (a, card, hits, more = {}) => {
    const sorted = [...hits].sort(order)
    const hit = sorted.reduce((best, h) => (pickOf(h, exact) < pickOf(best, exact) ? h : best), sorted[0])
    const item = hit.cls ? BY[hit.cls] : a
    units.push({ a, item, card, open: hit.cls || card.k, focus: hit.cls || a.k, hit, rank: rank(hits), more: hits.length - 1, ...more })
  }
  if (ready) {
    for (const a of ORDER) {
      if (!ready.has(a.k)) continue
      const hits = own(a)
      if (!hits.length || (a.in && ready.has(a.in) && inside(hits, own(BY[a.in])))) continue
      add(a, a, hits)
    }
  } else {
    // a card with its classes: their names count as Class, anything else of theirs opens that class
    const withClasses = (a) => {
      const fam = familyOf(a.k)
      return [
        ...own(a),
        ...(fam && fam[0] === a ? fam.slice(1) : []).flatMap((c) => own(c).map((h) => ({ ...h, field: h.field === 'name' ? 'class' : h.field, cls: c.k }))),
      ]
    }
    for (const a of ORDER) {
      const fam = familyOf(a.k)
      if (fam && fam[0] !== a) continue // a class stands in its accolade's card
      // a hit on a class passes the filter as that class does (a class not begun gives nothing under In progress). One on the
      // accolade's own texts passes as the accolade does by itself (keep(a, true)), not by a class begun: else an operation
      // all of them show (Obelisk) would lead to the accolade's own tick, not the class begun. Its name leads to it either way.
      const self = (h) => keep(a, !!fam && !['name', 'summary'].includes(h.field))
      const hits = a.in ? (keep(a) ? own(a) : []) : withClasses(a).filter((h) => (h.cls ? keep(BY[h.cls]) : self(h)))
      if (!hits.length) continue
      if (a.in) {
        if (keep(BY[a.in]) && inside(hits, withClasses(BY[a.in]))) continue
        add(a, BY[a.in], hits, { inside: BY[a.in] })
      } else add(a, a, hits)
    }
  }
  for (const u of units) u.why = reasonOf(u, words)
  const groups = []
  for (const u of units) {
    const title = PLACE[u.a.k].title
    const g = groups.find((x) => x[0] === title) || (groups.push([title, []]), groups.at(-1))
    g[1].push(u)
  }
  for (const g of groups) g[1].sort((x, y) => x.rank - y.rank) // stable: catalogue order within a rank
  const best = (g) => (g[1].some((u) => u.rank === 0) ? 0 : 1)
  groups.sort((x, y) => best(x) - best(y))
  return { groups, count: units.length, words }
}

// the reason under a row: which part of the card, in whole sentences; a name found needs none beyond the summary
function reasonOf({ a, hit }, words) {
  if (hit.field === 'name') return { label: '', text: a.s ? flat(plain(a.s)) : '' }
  const of = hit.cls && hit.field !== 'class' ? ` in ${BY[hit.cls].n}` : '' // what a class holds, named by that class
  const label = (hit.field === 'note' ? `${LABEL.note} (${hit.head})` : LABEL[hit.field]) + of
  const text = ['requirement', 'rules', 'details', 'note'].includes(hit.field) ? sentencesOf(hit.text, words) : flat(hit.text)
  return { label, text }
}
