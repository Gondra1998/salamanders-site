// What a tracked card asks for next, for the Overview: read from the record by the card's own rules each time, never kept.
// at names a field of the card (its data-at); without one the card itself is the place to go.
import { contestOf, contestText, fmtTime, parseTime, roundResult } from './contest.js'
import { CLASSES, FOE, MISSIONS } from './catalogue.js'
import { isLink } from './links.js'
import { fullSets } from './minister.js'
import {
  ALL,
  asReq,
  askedOf,
  autoRow,
  BY,
  familyOf,
  linkTicks,
  msOf,
  offRow,
  opAt,
  opFull,
  opsOn,
  opTwins,
  ownCompany,
  postsIn,
  provenBy,
  ROLE_ONLY,
  shownReq,
  twinsIn,
  unfinishedIn,
  typed,
} from './rules.js'
import { isNamed, needsRoster, othersIn, readTeam } from './team.js'

const asRow = (x, i) => ({ i, x: asReq(x) })
// in the order the card shows them: its Requirements before the Gameplay Requirements, a row added later in its place
// another company's own rows, or the Legion's where yours has its own, are left out (offRow)
const rowsOf = (a, S) =>
  (a.req || [])
    .map(asRow)
    .filter(({ i }) => !offRow(a, i, S))
    .sort((p, q) => !!q.x.sec - !!p.x.sec || (p.x.o ?? p.i) - (q.x.o ?? q.i))

// met by something else the member holds or does (an accolade, a rank, days, operations), not by a tick or a report here
const isAuto = (x) =>
  !x.cls && !x.rep && !x.discord && !!(x.a || x.held || x.min || x.co || x.dm || x.mb || x.foe || x.proctor || x.met || x.times || x.cat || x.or)
const needsRoles = (x) =>
  !!(x.held || x.min || x.co || x.cat === 'mine') || [].concat(x.a || [], x.all || [], x.met || []).some((k) => BY[k]?.track === 3) || !!x.or?.some(needsRoles)
// ranks and company come from Discord: while they cannot be read, nobody knows whether the row is met
const unread = (docket) => docket.stale || !docket.me
const waits = (x, docket) => needsRoles(x) && unread(docket)

/** A deed whose every row another card meets (Reliquii by class under the Totalum) has nothing left to do. */
export const covered = (a, { rules }) => a.track === 5 && !!a.req?.length && a.req.every((q) => rules.refOk(asReq(q)))

// whether the card shows a report field on this row: the same exceptions as its template
function takesReport(a, { i, x }, { rules, engine }) {
  if (autoRow(x) || x.tick) return false // what meets it proves it; the tick alone proves it
  if (engine.fixedRow(a, i)) return false
  if (x.links) return true
  if (x.discord || a.track === 5 || engine.fillsItself(a, i)) return false
  if ((x.or || [x]).some((y) => y.days && rules.refOk({ ...y, days: 0 }))) return false // its Held since date instead
  return typed(rules.S(a.k).rl?.[i]) || !(x.proctor || x.who || x.shot || x.tick || (x.sec && x.proof))
}
// the operations a card still takes: not ticked, no report begun, and no more than it needs in all or of that enemy
// a team named in full: as many as the card asks for (members: a tracker's two brothers), else anybody
const teamOf = (s, { rules, find }) => othersIn(s.team, rules.S('_me').applicant, find).length // never yourself, each once
const fullTeam = (a, s, docket) => teamOf(s, docket) >= (a.members || 1)
const openOps = (a, s) => msOf(a).filter((i) => !s.m?.[i] && !typed(s.l?.[i]) && !opFull(a, s, i))
// the first place of a row's list that holds no report yet; for a tracker (card, docket), the first thing its report still lacks:
// a link, its members, an operation, a row (a match), else null
// a post linked twice of a row (x) first: its field stands, while the gap after a full list has none (Codex 26)
function gapOf(list, docket, x) {
  if (Array.isArray(list)) return (x?.links ? twinsIn(x, list)[0] : undefined) ?? [...list, ''].findIndex((u) => !typed(u))
  const b = list
  const { rules, engine } = docket
  const s = rules.S(b.k)
  const [link] = missingLinks(b, docket)
  if (link) return link.at
  if (b.team && !fullTeam(b, s, docket)) return 'team'
  const op = msOf(b).find((i) => !s.m?.[i])
  if (op !== undefined) return opAt(b, op)
  // one report on two of its operations proves one of them (opTwins; Codex, 2026-12-30): the other's field
  const [twin] = opTwins(b, s).keys()
  if (twin !== undefined) return 'l-' + twin
  // a row of matches is whole with its reports (a tick is not needed there); any other row is met
  const whole = (x, j) => (x.links ? postsIn(x, engine.rowLinks(b.k, j)) >= x.links : rules.rOn(b, j))
  const i = (b.req || []).findIndex((x, j) => !whole(asReq(x), j))
  if (i < 0) return null
  if (!asReq(b.req[i]).links) return 'r-' + i
  // a field that holds something but no link first: with every field full, the gap after them has no field (Codex 2026-12-19)
  const got = engine.rowLinks(b.k, i)
  const bad = unfinishedIn(asReq(b.req[i]), got)
  return `ll-${i}-${bad < 0 ? gapOf(got, null, asReq(b.req[i])) : bad}`
}
// the places of a row's list the card shows a field for (DocketCard: groupOf, and one more than the list holds): in a group up to one
// after its last place with anything in it
function fieldsOf(x, list) {
  if (!x.per) return [...Array(Math.min(list.length + 1, x.links)).keys()]
  const n = x.links / x.per.length
  return x.per.flatMap((_, g) => {
    const last = list.slice(g * n, g * n + n).findLastIndex(Boolean)
    return [...Array(Math.min(n, last + 2)).keys()].map((j) => g * n + j)
  })
}

/**
 * What is ticked but has no report (or granted-post) link yet: [{ text, at }], one for each row (its unfinished place first). every: each
 * field of a row with several reports that still misses one, in its order, for going through them one by one.
 */
export function missingLinks(a, docket, every = false) {
  const { rules, engine } = docket
  const s = rules.S(a.k)
  if ((a.legacy && !s.on) || ownCompany(a, rules.S)) return [] // no application is left to prove it in; your own company's tracker counts nowhere
  const out = msOf(a)
    .filter((i) => s.m?.[i] && !isLink(s.l?.[i]))
    .map((i) => ({ text: MISSIONS[i][0], at: 'l-' + i }))
  for (const { i, x } of (a.req || []).map(asRow)) {
    if (offRow(a, i, rules.S)) continue
    // a screenshot is attached to the post, so its row may stay without a link
    // tick: the tick is the whole proof (Completur Facta's categories, shown by the one screenshot above them)
    if (!s.r?.[i] || a.track === 5 || /screenshot/.test(x.t) || x.proof || x.shot || x.tick || x.who || rules.refOk(x)) continue
    const list = engine.rowLinks(a.k, i)
    if (!takesReport(a, { i, x }, docket) || postsIn(x, list) >= (x.links || 1)) continue
    const bad = unfinishedIn(x, list)
    const twins = x.links ? twinsIn(x, list) : [] // a post linked twice is a field still to fill (Codex 17); a kill's report may stand twice (27)
    const text = engine.plain(x.t)
    if (every && x.links)
      out.push(
        ...fieldsOf(x, list)
          .filter((j) => !isLink(list[j]) || twins.includes(j))
          .map((j) => ({ text, at: `ll-${i}-${j}` })),
      )
    else out.push({ text, at: x.links ? `ll-${i}-${bad >= 0 ? bad : gapOf(list, null, x)}` : 'rl-' + i })
  }
  // a rank only its Discord role gives has no post, and so no field for one
  if (s.on && !isLink(s.post) && a.track !== 5 && !a.plain && !a.norecord) out.push({ text: 'Granted post', at: 'post' })
  return out
}

/**
 * The missing link after the one the member was led to ({ k, at, pos }: pos its place in its card's list then), by missingLinks
 * alone, worked out anew from the record: the rest of that card, then the cards after it, then round again from the first, so
 * that one skipped comes back last. { k, at, pos }; { last: true } where only that one is left; null where none is.
 */
export function nextMissing(cards, docket, { k, at, pos }) {
  const lists = cards.map((a) => missingLinks(a, docket, true))
  const c = cards.findIndex((a) => a.k === k)
  const own = lists[c] || []
  const j = own.findIndex((x) => x.at === at)
  // done: what stood after it has moved up to its place (the next gap of a grouped row too)
  const from = j < 0 ? Math.min(pos, own.length) : j + 1
  const place = (n, i) => ({ k: cards[n].k, at: lists[n][i].at, pos: i })
  const round = [
    ...own.slice(from).map((_, i) => place(c, from + i)),
    ...cards.flatMap((_, n) => {
      const m = (n + c + 1) % cards.length // the cards after this one, then those before it
      return m === c ? [] : lists[m].map((_, i) => place(m, i))
    }),
    ...own.slice(0, j < 0 ? from : j).map((_, i) => place(c, i)),
  ]
  return round[0] || (j < 0 ? null : { last: true })
}

/**
 * { rank, text, at } of a card: one thing to do (op: the mission, when that is a new operation). rank sorts the list: 0 a draft to decide on, 1 begun, 2 open, 3 closed
 * (earned, covered by a higher one, or no longer awarded: no text). First what was typed and is not complete or not confirmed, then what is
 * partly filled, then the first open thing in the order the card shows it.
 * at 'write' is the one answer to "ready to submit", for Tracked, the Overview and the filter: a tick by hand is not enough where
 * the card's own names, marks, brothers or operations prove the row, nor a rank while the Discord roles are unread.
 * granted: what those roles prove (provenBy), worked out once for all cards; while they are unread, only what they said before.
 */
export function nextStep(a, docket, granted = provenBy(docket.held)) {
  const { rules, engine, confirmed, find } = docket
  const s = rules.S(a.k)
  // no longer awarded (also with a draft that waits: the page's own notice asks about it), or your own company's tracker, hidden
  if (a.legacy || ownCompany(a, rules.S)) return { rank: 3, text: '' }
  if (docket.drafts.some((d) => Object.hasOwn(d.changes, a.k))) return { rank: 0, text: 'Decide on your waiting changes first', at: 'conflict' }
  const status = rules.status(a)
  if (!['prog', 'open'].includes(status) || covered(a, docket)) return { rank: 3, text: '' }
  const step = (text, at) => ({ rank: status === 'prog' ? 1 : 2, text, at })
  const begun = (text, at) => ({ rank: 1, text, at }) // something is typed, though it may count for nothing yet
  // held already, so no post is due: a rank follows its role by itself, an honour is marked on its card, and what only a higher
  // role covers needs nothing
  const held = granted.has(a.k) && a.track !== 3 && !a.nocheck
  if (held && !unread(docket))
    return provenBy(docket.held, { ladders: false }).has(a.k) ? step('Mark as earned: your Discord roles hold it', 'earned') : { rank: 3, text: '' }

  const ms = msOf(a)
  const rows = rowsOf(a, rules.S)
  const label = (x) => engine.plain(x.t)
  const contest = contestOf(shownReq(a, rules.S), s.rs, (i) => confirmed(a, i))
  // a proctor's row takes no tick by hand: With proctor on a ticked operation of its enemy meets it
  const markOf = (x) => {
    const of = x.proctor ? ms.filter((i) => s.m?.[i] && FOE[MISSIONS[i][0]] === x.proctor) : []
    const which = of.length > 1 ? `one of your ${x.proctor} operations` : MISSIONS[of[0]]?.[0]
    return which && step(`Mark With proctor: ${which}`, 'pr-' + of[0])
  }

  // a row for the class of a build asks for nothing until that class is picked on the card
  const unpicked = (x) => !!x.build && !askedOf(x, rules.S).length

  // typed, but not complete or not confirmed
  const twins = opTwins(a, s)
  for (const i of ms) {
    const u = s.l?.[i]
    if (!typed(u)) continue
    if (!isLink(u)) return begun(`Complete the report link: ${MISSIONS[i][0]}`, 'l-' + i)
    // one report on two operations, however its link is written (opTwins; Codex 01, 2026-12-29: every card): it proves the first
    if (twins.has(i)) return begun(`One report on two operations: ${MISSIONS[twins.get(i)][0]} and ${MISSIONS[i][0]}`, 'l-' + i)
    if (!s.m?.[i] && !opFull(a, s, i)) return begun(`Confirm: ${MISSIONS[i][0]}`, opAt(a, i))
  }
  for (const { i, x } of rows) {
    if (x.sc) {
      const value = s.rs?.[i]
      const what = x.sc.toLowerCase()
      if (contest?.one.out && (x.sc === 'Score' || !typed(value))) continue // nothing after it counts
      if (!typed(value) && rules.rOn(a, i)) return begun(`Enter the ${what}: ${label(x)}`, 'rs-' + i)
      if (!typed(value)) continue
      const sec = x.sc === 'Time' ? parseTime(value) : null
      if (x.sc === 'Time' ? sec === null : !roundResult(value)) return begun(`Check the ${what}: ${label(x)} · ${value}`, 'rs-' + i)
      if (!confirmed(a, i)) return begun(`Review the ${what}: ${label(x)} · ${sec === null ? value : fmtTime(sec)} · provisional`, 'r-' + i)
    } else if (takesReport(a, { i, x }, docket)) {
      const list = engine.rowLinks(a.k, i)
      const bad = unfinishedIn(x, list)
      const n = x.per ? x.links / x.per.length : x.links // numbered within its group, as the fields are
      const posts = postsIn(x, list)
      // once enough different posts are in, what stands past them (unfinished, a twin) is spare: never a step (Codex 15, 19)
      const enough = posts >= (x.links || 1)
      if (bad >= 0 && !(x.links && enough))
        return x.links
          ? begun(`Complete report ${(bad % n) + 1} · ${posts} of ${x.links}: ${label(x)}`, `ll-${i}-${bad}`)
          : begun(`Complete the report link: ${label(x)}`, 'rl-' + i)
      const [twin] = x.links ? twinsIn(x, list) : [] // a post linked twice counts once (Codex, 2026-12-26; every row: Codex 17)
      if (twin !== undefined && !enough)
        return x.armoury
          ? begun(`Add a different build post · Build ${twin + 1}: ${label(x)}`, `ll-${i}-${twin}`)
          : begun(`Add a different report · Report ${(twin % n) + 1}: ${label(x)}`, `ll-${i}-${twin}`)
      if (rules.rOn(a, i) || !enough) continue
      if (!x.proctor) return begun(`Confirm: ${label(x)}`, 'r-' + i)
      const mark = markOf(x) // none: an operation comes first, below
      if (mark) return mark
    }
  }
  if (contest?.one.out) return step('Stage 1: ' + contestText(contest).time)
  if (contest?.two.out) return step('Stage 2: ' + contestText(contest).rounds)

  // partly filled, else the first open one: not met, or ticked by hand without what proves it
  const reports = ({ i, x }) => postsIn(x, engine.rowLinks(a.k, i))
  const names = ({ i }) => readTeam(s.rn?.[i], find).length
  // a tracker inside this card that a row asks for: the first one not earned (crew), or the one whose row meets it (met)
  const trackerOf = (x) => (x.crew ? askedOf(x, rules.S).find((k) => !rules.done(BY[k])) : x.met && BY[x.met].of === a.k ? x.met : null)
  // ticked by hand before, a row its trackers prove waits for them: the post lists their reports (Codex review 2026-12-19)
  const unproven = ({ i, x }) => (x.who ? names({ i }) < x.who : x.name ? !names({ i }) : !!(x.proctor || x.mb || x.foe || trackerOf(x)) && !rules.autoOn(a, i))
  // a row that sums up others (rows) is open only while one of them is, which leads instead
  const open = rows.filter((q) => (!rules.rOn(a, q.i) || unproven(q)) && !q.x.rows)
  const ask = (q) => {
    const { i, x } = q
    if (unpicked(x)) return step('Select your build class', 'cls')
    if (x.sc) return step(`Enter the ${x.sc.toLowerCase()}: ${label(x)}`, 'rs-' + i)
    if (x.links && takesReport(a, q, docket))
      return step(`Add a report · ${reports(q)} of ${x.links}: ${label(x)}`, `ll-${i}-${gapOf(engine.rowLinks(a.k, i), null, x)}`)
    if (x.who && names(q) < x.who) return step(`Add a recommendation · ${names(q)} of ${x.who}`, 'rn-' + i)
    if (x.name && !names(q) && rules.rOn(a, i)) return step(`Name ${x.name}`, 'rn-' + i) // ticked: the name still waits
    return step(`Next: ${label(x)}`, (x.sub ? 'rl-' : 'r-') + i) // a line of a point (sub) is ticked by its report alone: its field
  }
  const partly = open.find((q) => (q.x.links && reports(q) && takesReport(a, q, docket)) || (q.x.who && names(q)) || (q.x.name && rules.rOn(a, q.i)))
  if (partly) return ask(partly)
  const counted = (a.ctr || []).filter((c) => c[3])
  const ctr = counted.find(([c, , max]) => (s[c] || 0) < max)
  if (ctr) return step(`Next: ${ctr[1]} · ${s[ctr[0]] || 0} of ${ctr[2]}`, 'c-' + ctr[0])
  const [op] = openOps(a, s)
  if (op !== undefined) return { ...step(`Next operation: ${MISSIONS[op][0]}`, opAt(a, op)), op }
  const byHand = open.find((q) => !isAuto(q.x) || markOf(q.x) || unpicked(q.x))
  if (byHand) return markOf(byHand.x) || ask(byHand)
  // the card takes no more operations, and those of one enemy are missing: one that no such row needs has to go first
  const short = open.find(({ x }) => x.foe)
  const spare =
    short &&
    ms.findLast((i) => {
      const same = (j) => s.m?.[j] && FOE[MISSIONS[j][0]] === FOE[MISSIONS[i][0]]
      const row = a.req.find((x) => x.foe && x.foe === FOE[MISSIONS[i][0]])
      return s.m?.[i] && (!row || ms.filter(same).length > (row.n || 1))
    })
  if (spare !== undefined)
    return step(`${linkTicks(a) ? 'Remove the report of an operation' : 'Untick an operation'} to make room for ${label(short.x)}`, opAt(a, spare))
  if (open.length) {
    const { i, x } = open[0]
    if (x.duo) return step('Add your duo partner (Judiciar or higher)', 'team') // a partner meets it as well as your rank (Codex, 2026-12-26)
    const t = trackerOf(x)
    const at = t ? `in:${t}:${gapOf(BY[t], docket) || 'earned'}` : x.mb ? 'mb' : 'r-' + i
    return step(`${waits(x, docket) ? 'Waiting for your Discord roles' : 'Still needed'}: ${x.build ? BY[askedOf(x, rules.S)[0]].n : label(x)}`, at)
  }
  if (!ms.length && !rows.length && !counted.length) return step('See what it takes') // nothing on the card to tick
  if (a.team && !fullTeam(a, s, docket)) return step(`Name your team members${a.members ? ` · ${teamOf(s, docket)} of ${a.members}` : ''}`, 'team')
  // the post lists a full set by its brother
  if (rows.some(({ x }) => x.mb && fullSets(s.mb, x.mb === 'home').filter((b) => isNamed(b.w)).length < (x.sets || 1)))
    return step('Name the brothers you helped', 'mb')
  const [link] = missingLinks(a, docket)
  if (link) return step(`Add the report link: ${link.text}`, link.at)
  // a row its trackers meet lists each report: one earned is listed only complete (members, every operation or match, every link and
  // its post); earned stays as it is (Codex review 2026-12-19). So does one its tracker's own row meets (a Dragonguard team's Siege run).
  const listed = rows.flatMap(({ x }) => (x.crew ? askedOf(x, rules.S).filter((k) => rules.done(BY[k])) : x.met && BY[x.met].of === a.k ? [x.met] : []))
  const crew = listed.find((k) => gapOf(BY[k], docket))
  if (crew) return step(`Complete the report: ${BY[crew].n}`, `in:${crew}:${gapOf(BY[crew], docket)}`) // its field in the tracker
  // the rest the member has done: what only the roles can tell is left, the rank itself among it
  if (a.track === 3 && unread(docket)) return step('Waiting for your Discord roles')
  const role = rows.find(({ i, x }) => !s.r?.[i] && waits(x, docket))
  if (role) return step(`Waiting for your Discord roles: ${label(role.x)}`, 'r-' + role.i)
  if (held) return step('Waiting for your Discord roles: they may hold it already') // they did, before they were unread
  // the roster is on its way, and may make two of the names one
  const counting = docket.rosterLoading && rows.find(({ i, x }) => x.who && needsRoster(s.rn?.[i]))
  if (counting) return step(`Waiting for the member list: ${label(counting.x)}`, 'rn-' + counting.i)
  // so may a tracker's pair (members): its own, or that of a report this card lists
  const pair = docket.rosterLoading && [a.k, ...listed].find((k) => BY[k].members && needsRoster(rules.S(k).team))
  if (pair) return step(`Waiting for the member list: ${pair === a.k ? 'Team members' : BY[pair].n}`, pair === a.k ? 'team' : `in:${pair}:team`)
  // Legion Command and High Command are given by command, never applied for (user, 2026-12-25): nothing to write
  if (ROLE_ONLY.has(a.k)) return step('Given by command: nothing to apply for')
  return step(`Ready: write the ${a.track === 3 ? 'aspiration' : a.track ? 'post' : 'application'}`, 'write')
}

/** Every card with its next step: [{ a, rank, text, at }], in catalogue order. */
export function stepsOf(docket) {
  const granted = provenBy(docket.held)
  return ALL.map((a) => ({ a, ...nextStep(a, docket, granted) }))
}

/** Those of these steps whose post can be written now. */
export const readyToSubmit = (steps) => steps.filter((x) => x.at === 'write')

// Deeds done alone, by what their cards say ("true solo"). Every other card that is played has its team, or leaves it open.
const SOLO = new Set(['art3', 'soloOps', 'stormProven'])
// the class the whole card is played as: its own (Irae Legionarii, Dominus Principii), or the one picked on it
const classOf = (a, s) => CLASSES.find(([, latin]) => a.k.endsWith(latin))?.[0] || (a.pickCls && s.cls) || ''
const sameSeries = (a, b) => (!!a.x && a.x === b.x) || !!a.over?.includes(b.k) || !!b.over?.includes(a.k)
const list = (cards) => cards.map((a) => a.n).join(', ')

/** What a card asks of its run on mission op: { a, facts, open: what must be met besides the run and is not yet }. */
function asks(a, op, docket) {
  const { rules, engine } = docket
  const s = rules.S(a.k)
  const ms = msOf(a)
  const on = opsOn(a, s)
  const foe = FOE[MISSIONS[op][0]]
  const quota = foe && (a.req || []).find((x) => x.foe === foe)
  const main = familyOf(a.k)?.[0]
  const facts = [
    main && main.k !== a.k && main.s,
    a.s,
    a.pickCls && s.cls,
    `${on.length} of ${a.need || ms.length} operations`,
    quota && `${foe} ${on.filter((i) => FOE[MISSIONS[i][0]] === foe).length} of ${quota.n || 1}`,
    a.mods && 'own stratagem modifiers',
  ]
  const open = rowsOf(a, rules.S)
    .filter(({ i, x }) => (x.sec || (foe && x.proctor === foe)) && !rules.rOn(a, i))
    .map(({ x }) => (waits(x, docket) ? 'Waiting for your Discord roles: ' : '') + engine.plain(x.t))
  return { a, facts: facts.filter(Boolean).join(' · '), open }
}

// the mission on most of these cards: [its index, the cards], or undefined when no two share one. ops(step): a card's
// missions. Among equals the one more cards ask for next, then the first in the game's order.
function most(steps, ops) {
  const by = {} // whole-number keys: in the order of MISSIONS
  for (const x of steps) for (const i of ops(x)) (by[i] ||= []).push(x)
  const next = (group, i) => group.filter((x) => x.op === +i).length
  return Object.entries(by)
    .filter(([, group]) => group.length > 1)
    .sort(([i, p], [j, q]) => q.length - p.length || next(q, j) - next(p, i))
    .map(([i, group]) => [+i, group.map((x) => x.a)])[0]
}

/**
 * One mission for several of these cards (steps: [{ a, ...nextStep(a) }]), of those that ask for a new operation next: the
 * one most of them ask for (direct), else one still open on most of them; null when no two share any.
 * { op, direct, cards: what each asks of it, split: the classes that need a run each, as a sentence, mixed: solo and team
 * cards, notes: what else to compare }. That they share it does not say one run counts for each.
 */
export function sharedMission(steps, docket) {
  const ready = steps.filter((x) => x.op !== undefined)
  const direct = most(ready, (x) => [x.op])
  const [op, cards] = direct || most(ready, (x) => openOps(x.a, docket.rules.S(x.a.k))) || []
  if (!cards) return null

  const series = []
  for (const a of cards) {
    const own = series.find((group) => group.some((b) => sameSeries(a, b)))
    if (own) own.push(a)
    else series.push([a])
  }
  const played = new Set(cards.map((a) => classOf(a, docket.rules.S(a.k))))
  const classes = CLASSES.map(([c]) => c).filter((c) => played.has(c))
  const split = classes.length > 1 && `${classes.slice(0, -1).join(', ')} and ${classes.at(-1)} require separate runs.`
  const solo = cards.filter((a) => SOLO.has(a.k))
  const mixed = solo.length > 0 && cards.some((a) => a.team)
  const modified = cards.filter((a) => a.mods)
  const notes = [
    split && mixed && `Solo: ${list(solo)}. Check whether the cards with a team accept a solo run.`, // else the bar says so
    new Set(modified.map((a) => JSON.stringify(a.mods))).size > 1 && `Different stratagem modifiers: ${list(modified)}. Compare them on the cards.`,
    ...series.filter((group) => group.length > 1).map((group) => `One accolade series: ${list(group)}. A higher one can cover the lower ones.`),
  ]
  return { op, direct: !!direct, cards: cards.map((a) => asks(a, op, docket)), split, mixed, notes: notes.filter(Boolean) }
}
