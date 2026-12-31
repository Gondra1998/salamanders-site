<script setup>
// One accolade, rank or Draconis item: its medallion, name, ribbon and state, and, opened, everything the standalone
// Service Record's card holds: operations and requirements with their report links, the member's own record, runs,
// the source text, and the button that writes the Discord post. Every change goes through the store (Undo, saving);
// the texts and the automatic links come from the engine, unchanged from the standalone tool.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useAuth } from '../../stores/auth'
import { useDocket } from '../../stores/docket'
import { useRoster } from '../../stores/roster'
import { isNamed, readTeam } from '../../lib/docket/team'
import { CLASSES, FOE, MISSIONS, RANK_TIER } from '../../lib/docket/catalogue'
import { channelOf, CHANNELS, isLink as https, REPORTS } from '../../lib/docket/links'
import { CHECKS, POSTS, RANK_PATH, rankText, SUMMARY, WHOLE } from '../../lib/docket/posts'
import { foldedLines, MOD_SECTION, modsOf, openNotes } from '../../lib/docket/verify'
import {
  ALL,
  asReq,
  askedOf,
  autoRow,
  begun,
  BY,
  familyOf,
  hasMedal,
  hasRibbon,
  linkTicks,
  MEDAL_CARDS,
  monthPosts,
  msOf,
  offRow,
  opFull,
  opsOn,
  opTwins,
  ownCompany,
  postsIn,
  countedAt,
  twinsIn,
  siegeRow,
  slotsOf,
  titleOf,
  TOTALUM,
  twinsOf,
  typed,
} from '../../lib/docket/rules'
import DocketMaps from './DocketMaps.vue'
import DocketClasses from './DocketClasses.vue'
import DocketText from './DocketText.vue'
import DocketRibbon from './DocketRibbon.vue'
import { pictureOf } from './pictures'
import DocketHold from './DocketHold.vue'
import DocketTeam from './DocketTeam.vue'
import DocketBrothers from './DocketBrothers.vue'
import DocketUrl from './DocketUrl.vue'
import DocketNote from './DocketNote.vue'
import DocketTrials from './DocketTrials.vue'
import DocketSourcePost from './DocketSourcePost.vue'
import DocketRowLink from './DocketRowLink.vue'
import DocketDetail from './detail/DocketDetail.vue'
import DetailHero from './detail/DetailHero.vue'
import DetailRun from './detail/DetailRun.vue'
import DetailReqs from './detail/DetailReqs.vue'
import DetailNotes from './detail/DetailNotes.vue'
import DetailPanel from './detail/DetailPanel.vue'
import DetailMods from './detail/DetailMods.vue'
import DetailPath from './detail/DetailPath.vue'
import DetailVerify from './detail/DetailVerify.vue'
import sprite from './detail/icons.svg?url'
import { bannerOf } from './detail/art'
import { TONE } from '../../lib/docket/banner'
import { contestOf, contestText } from '../../lib/docket/contest'
import { sorted } from '../../lib/docket/draft'

const props = defineProps({
  item: { type: Object, required: true },
  open: { type: Boolean, default: false },
  inside: { type: Boolean, default: false }, // a tracker drawn inside its card: titled by its company and team
  tabbed: { type: Boolean, default: false }, // and shown as its tab, always open: no button to fold it
})
const emit = defineEmits(['toggle', 'post', 'swap'])

const docket = useDocket()
const a = computed(() => props.item)
// the team field's placeholder says how many it takes (teamMax): a duo partner, or up to so many; else the field's own
const teamAsk = (own) => (a.value.teamMax === 1 ? 'Add your duo partner' : a.value.teamMax ? `Add team members (up to ${a.value.teamMax})` : own)
const k = computed(() => a.value.k)
const r = computed(() => docket.rules)
// a Discord count row's tally from the report links on the cards (rules opsCount), with the words for what it counted
const DAY = { day: 'numeric', month: 'short', year: 'numeric' }
function opsOf(x) {
  const c = r.value.opsCount(x)
  const { foe, dif, since } = x.opsBy
  const from = since && (/^\d{4}-/.test(since) ? since : r.value.S(since).date)
  const by = [
    foe,
    dif && `${dif}${dif === 'Absolute' ? '' : ' or higher'}`,
    from && `since ${new Date(from + 'T00:00').toLocaleDateString('en-GB', DAY)}`,
  ].filter(Boolean)
  return {
    ...c,
    list: c.list.map((o) => ({ ...o, card: BY[o.k].n, day: o.at ? new Date(o.at).toLocaleDateString('en-GB', DAY) : '' })),
    // a report linked to different operations: each place it stands, a link to its card (and field) to settle it (Codex 15)
    doubt: c.doubt.map((at) =>
      at.map((p) => ({
        ...p,
        href: '#' + p.k + (p.at ? '.' + p.at : ''),
        label: [BY[p.k].n, p.run && `Run ${p.run}`, 'cls' in p && (p.cls || 'Mixed classes'), p.op].filter(Boolean).join(' · '),
      })),
    ),
    by: by.join(' · '),
    met: !c.undated && c.n >= c.need, // as refOk
    sinceName: since && !/^\d{4}-/.test(since) ? BY[since].n : '',
  }
}
const e = computed(() => docket.engine)
const s = computed(() => r.value.S(k.value))
const status = computed(() => r.value.status(a.value))
const sup = computed(() => (status.value === 'sup' ? r.value.supBy(a.value) : null))
// a rank on the way to one held: that held rank
const passed = computed(() => (status.value === 'passed' ? r.value.passedBy(a.value) : null))
const ms = computed(() => msOf(a.value))
const need = computed(() => a.value.need || ms.value.length)
const count = (o) => Object.values(o || {}).filter(Boolean).length
// the ticked operations among those shown that count: not one whose report is another's (opsOn; Codex 01)
const opsDone = (x) => opsOn(a.value, x || {}).length
const runs = computed(() => (e.value.RUNS(a.value) ? e.value.runsGet(e.value.BY[k.value]) : null))
const id = computed(() => `dk-${k.value}`)
const verified = computed(() => docket.verified.has(k.value) && !roleOnly.value) // a rank's line names its role anyway

// The state line under the tick: what backs an earned card, or how far an open one is.
// every rank is held by its Discord role, never by a tick: set from the roles while they can be read, kept otherwise
const roleOnly = computed(() => a.value.track === 3 && !a.value.act)
const pill = computed(() => {
  const x = s.value
  const fmt = (d) => (d ? e.value.fmtDate(d) : '')
  if (status.value === 'earned') {
    if (a.value.nocheck) return 'Earned ×' + (x.n || 0)
    if (roleOnly.value) return 'Discord role' + (x.date ? ' · since ' + fmt(x.date) : '')
    // the tick above says Earned, and how often when more than once (Earned ×4); under it the date, also beside Verified
    return fmt(x.date)
  }
  if (sup.value) return 'Superseded by ' + sup.value.n
  // Former: what makes it so, the rank held after it
  if (passed.value) return 'Before ' + passed.value.n
  if (a.value.info) return '' // a rank joined without an application (Recruit, Scout): its card only tells about it
  const parts = counts.value.map((c) => c.t)
  if (a.value.legacy) return ['Legacy', ...parts].join(' · ')
  return parts.length ? parts.join(' · ') : status.value === 'prog' ? 'In progress' : 'Not started'
})
// how far an open card is, by kind of goal: { l: the bar's label, n, of, t: the state line's words }
const counts = computed(() => {
  const x = s.value
  const cc = (a.value.ctr || []).filter((c) => c[3])
  const ctr =
    cc.length === 1
      ? { l: cc[0][1], n: Math.min(x[cc[0][0]] || 0, cc[0][2]), of: cc[0][2], w: cc[0][1] }
      : cc.length
        ? { l: 'Counted', n: cc.reduce((t, [c, , max]) => t + Math.min(x[c] || 0, max), 0), of: cc.reduce((t, c) => t + c[2], 0), w: 'counted' }
        : null
  return [
    ms.value.length && { l: 'Operations', n: Math.min(opsDone(x), need.value), of: need.value, w: 'ops' },
    matches.value
      ? { l: 'Matches', n: matches.value[0], of: matches.value[1], w: 'matches' }
      : a.value.req && { l: 'Requirements', n: r.value.rCnt(a.value), of: r.value.rAll(a.value), w: ms.value.length || ctr ? 'req' : 'requirements' },
    ctr,
  ]
    .filter(Boolean)
    .map((c) => ({ ...c, t: `${c.n} / ${c.of} ${c.w}` }))
})
// a card with hero (the Apothecarion) sums its bars into one, Requirements, as its current run counts them (user, 2026-12-23)
const meters = computed(() => {
  const bars = showMeter.value ? counts.value.filter((c) => c.of > 0) : []
  return a.value.hero && bars.length > 1 ? [{ l: 'Requirements', n: shellMet.value, of: shellTotal.value }] : bars
})
const hero = computed(() => bannerOf(a.value))
// the picture behind the head on hover: the official one, else on a card in the new design its ribbon's cloth, toned as the ribbon
// and its banner are (TONE; user, 2026-12-25)
const heroBg = computed(() => {
  if (hero.value) return { '--hero': `url(${hero.value})` }
  const stops = a.value.hero && e.value.RIBG[a.value.k]
  return stops
    ? { '--hero': [...TONE.map((c) => `linear-gradient(${c},${c})`), `linear-gradient(90deg,${stops})`].join(','), '--hero-blend': 'multiply, screen, normal' }
    : null
})
// a card with hero but no verify (the Apothecarion but Warp Harvester, user 2026-12-23): the detail view's banner and current run
// around the card's own checks, which stand in a panel between them
const shell = computed(() => !!a.value.hero && !a.value.verify)
// the shell draws up to four operations as the detail views' missions; more go compact, all of them (user, 2026-12-24)
const shellMet = computed(() => counts.value.reduce((t, c) => t + Math.min(c.n, c.of), 0))
const shellTotal = computed(() => counts.value.reduce((t, c) => t + c.of, 0))
const saveHint = computed(() =>
  runs.value
    ? `Save current run files ${filed.value.join(', ') || "today's date"} as the next ${e.value.runL(a.value).toLowerCase()}${
        filed.value.length ? ', then clears them for a new run' : ''
      }.${a.value.run && s.value.on ? ' Write the post first: it counts the runs saved before it.' : ''}`
    : '',
)
// a tracker whose rows are game types, each a number of match reports (Sergeant-at-Arms): [reported, asked for]
const matches = computed(() => {
  const rows = (a.value.req || []).map(asReq)
  if (!rows.length || !rows.every((x) => x.i && x.links)) return null
  return [rows.reduce((t, x, i) => t + Math.min(postsIn(x, e.value.rowLinks(k.value, i)), x.links), 0), rows.reduce((t, x) => t + x.links, 0)] // each match once (Codex 25)
})
const showMeter = computed(() => !['earned', 'passed'].includes(status.value) && (ms.value.length || a.value.req || (a.value.ctr || []).some((c) => c[3])))

// a ticked operation of this enemy is marked as witnessed by a proctor
const byLink = computed(() => linkTicks(a.value))
const witnessed = (foe) => ms.value.some((j) => s.value.m?.[j] && s.value.pr?.[j] && FOE[MISSIONS[j][0]] === foe)
const twins = computed(() => opTwins(a.value, s.value))
const ops = computed(() =>
  ms.value.map((i) => ({
    i,
    label: MISSIONS[i][0],
    text: `{${MISSIONS[i][1]}} ${MISSIONS[i][0]}`,
    on: !!s.value.m?.[i],
    full: !s.value.m?.[i] && opFull(a.value, s.value, i),
    link: s.value.l?.[i] || '',
    // the same message as an earlier operation's report, however its link is written: it proves only that one (Codex 01, 2026-12-29)
    twin: twins.value.has(i) ? MISSIONS[twins.value.get(i)][0] : '',
    // a card that asks for a proctor: a ticked full Chaos or Tyranid operation can be marked as witnessed, until
    // another of that enemy is (one of each is asked for); the marked one keeps its mark to take it back
    proctor:
      a.value.req?.some((x) => x.proctor) && s.value.m?.[i] && FOE[MISSIONS[i][0]] && (s.value.pr?.[i] || !witnessed(FOE[MISSIONS[i][0]]))
        ? !!s.value.pr?.[i]
        : null,
  })),
)
const reported = computed(() => ops.value.filter((o) => https(o.link)).length)
const listOf = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1) : xs[0])
const noReport = computed(() => ops.value.filter((o) => o.on && !https(o.link)).map((o) => o.label))
// "held that rank for N days": the rank held (from the rows above) and its Held since date, edited right here
// also "or higher" (min: the held rank of that tier or above) and "A, or B for N days" (or: the branch with days)
function sinceOf(x) {
  if (x.or) return x.or.map(sinceOf).find(Boolean) || null
  if (!(x.held || x.min) || !x.days) return null
  const keys = x.min ? Object.keys(RANK_TIER).filter((k) => RANK_TIER[k] >= RANK_TIER[x.min]) : x.held
  // the rank that counts longest: the one held since the earliest date, else any held one so its date can be set
  const held = keys.map((k) => e.value.BY[k]).filter((b) => b && r.value.done(b))
  const b = held.filter((h) => r.value.S(h.k).date).sort((p, q) => (r.value.S(p.k).date < r.value.S(q.k).date ? -1 : 1))[0] || held[0]
  if (!b) return null
  const date = r.value.S(b.k).date || ''
  return { k: b.k, n: b.n, need: x.days, date, days: date ? Math.max(0, Math.floor(r.value.ageDays(date))) : null }
}
const setRankDate = (key, value) =>
  docket.mutate((en) => {
    const x = en.S(key)
    if (value) x.date = value
    else delete x.date
  })
const AUTO_SHOWN = 2 // what ticks a row automatically: the first two names, the rest behind "+N more"
// The cards a row asks for, each linked beside it: a Totalum stands for its class accolades (its card lists them),
// a rank for "or higher", two named accolades each; a longer list (pick n of many) none.
const cardsOf = (x) => {
  const asked = askedOf(x, r.value.S)
  // a row that names one accolade leads there, though the Totalum it is part of meets it too
  const one = TOTALUM[x.all] && (x.build || asked.length === 1)
  return (x.met ? [x.met] : x.all && !one ? [x.all] : x.min ? [x.min] : asked.length <= 2 ? asked : [])
    .map((key) => e.value.BY[key])
    .filter((b) => b && b.k !== k.value && b.k !== family.value?.[0].k) // a class stands inside its own card: no way there
}
// A card a row asks for is linked in the row's text where the text names it (user, 2026-12-25: in place of Open card, as the
// Apothecarion's texts link theirs): its name set bold, which DocketText links. One the text does not name keeps its Open card.
const nameRe = (c) => new RegExp('(^|[^\\w*])(' + c.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?![\\w*])', 'i')
// a class version counts as named where the text names its family ("Irae Draconis" for Irae Legionarii: Peritus; user, 2026-12-28)
const inText = (q, c) => [c, familyOf(c.k)?.[0]].some((n) => n && q.text.toLowerCase().includes(n.n.toLowerCase()))
const linkedText = (q) => (trkOf(q).length ? q.text : q.cards.reduce((t, c) => t.replace(nameRe(c), '$1**$2**'), q.text))
// The row for the class of a build: that class, what it asks for, and whether the Totalum meets it whatever the class.
function buildOf(x) {
  const b = e.value.BY[askedOf(x, r.value.S)[0]]
  const total = e.value.BY[x.all]
  const says = [b && `Required accolade: ${b.n}`, r.value.done(total) && `${total.n} covers every class`].filter(Boolean)
  return { cls: b ? s.value.cls : '', says: says.length ? says.join('. ') + '.' : 'Select your build class to check this requirement.' }
}
// what ticks a row the rules meet
const isRank = (key) => e.value.BY[key].track === 3
function whyOf(x) {
  if (x.or) return whyOf(x.or.find(r.value.refOk) || x.or[0])
  if (x.foe) return 'Ticked by the operations above'
  if (x.rows) return 'Ticked by all the rows below'
  if (x.crew) return 'Ticked by its trackers below, once each is marked completed'
  if (x.mb) return 'Ticked by the brothers you helped'
  if (x.proctor) return 'Ticked by an operation marked With proctor'
  if (x.met || x.times) return 'Ticked by another of your cards' + (x.held ? ', or by your rank' : '')
  if (x.dm) return 'Ticked by your Draconis Medal history'
  if (x.co) return 'Ticked by your company date in Settings'
  if (x.cat) return 'Ticked by your earned accolades'
  if (x.days) return 'Ticked by the Held since date of your rank'
  if (x.duo) return 'Ticked by your rank, or by your duo partner named under Current run'
  if (x.armoury) return 'Ticked by the build links below, once all are in'
  if (x.builds) return `Ticked by your Peritus accolades for the build classes in the run history of ${e.value.BY[x.builds].n}`
  return x.held || x.min || x.a.every(isRank) ? 'Ticked by your rank' : 'Ticked by your earned accolade'
}
const family = computed(() => familyOf(k.value))
// a class the family's own card asks for, while that card is earned (Reliquii Totalum): it needs no post of its own
const coveredBy = computed(() => {
  const main = family.value?.[0]
  return main && main.k !== k.value && main.req?.some((x) => asReq(x).a?.includes(k.value)) && r.value.S(main.k).on ? main : null
})
// hero.hds, [row, heading, lines?]: the post's headings over the card's Gameplay rows, on the card only (the application keeps its
// own; user, 2026-12-27). A heading holds the rows after it, in their order, up to the next; one with no text ends it.
const heroHd = computed(() => {
  const at = new Map((a.value.hero?.hds || []).map(([i, t, lines]) => [i, { t, lines }]))
  const out = {}
  if (!at.size) return out
  let on = false
  const order = (a.value.req || [])
    .map((x, i) => [asReq(x), i])
    .filter(([x]) => !x.sec)
    .sort(([p, i], [q, j]) => (p.o ?? i) - (q.o ?? j))
  for (const [, i] of order) {
    if (at.has(i)) on = !!at.get(i).t
    if (on) out[i] = at.get(i) || { t: '' }
  }
  return out
})
// A company's own requirements (only: n on a row; Company Champion and Ancient, user 2026-12-28) stand in tabs of their own beside
// the Legion's, as the class Iraes do. The member's company's tab counts (offRow) and opens first; the others can be read and ticked.
const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th']
const coTabs = computed(() => {
  const cos = [...new Set((a.value.req || []).map((x) => asReq(x).only).filter(Boolean))].sort((x, y) => x - y)
  return cos.length ? [[0, 'Legion-wide'], ...cos.map((n) => [n, NTH[n - 1] + ' Company'])] : null
})
const coCounts = computed(
  () =>
    coTabs.value?.find(
      ([n]) =>
        n &&
        !offRow(
          a.value,
          (a.value.req || []).findIndex((x) => asReq(x).only === n),
          r.value.S,
        ),
    )?.[0] ?? 0,
)
const coPicked = ref(null)
const coShown = computed(() => coPicked.value ?? coCounts.value)
// a row its tracker holds (inTracker) stands only in that tracker; the post still lists it
const reqs = computed(() =>
  (a.value.req || [])
    .flatMap((raw, i) => (asReq(raw).inTracker || asReq(raw).gone || (coTabs.value && (asReq(raw).only || 0) !== coShown.value) ? [] : [[raw, i]]))
    .map(([raw, i]) => {
      const x = asReq(raw)
      const auto = r.value.autoOn(a.value, i)
      const self = autoRow(x) || !!(x.foe || (x.armoury && x.links) || x.mb || x.proctor || x.rows || x.crew) // the rules alone tick it, met or not yet (user, 2026-12-19)
      const byHand = !!s.value.r?.[i]
      const fixed = e.value.fixedRow(a.value, i)
      const waits = e.value.fillsItself(a.value, i)
      const link = typed(s.value.rl?.[i]) && !autoRow(x) ? s.value.rl[i] : '' // a row the rules meet takes none: an older one stays stored
      const since = sinceOf(x)
      // a screenshot proves it (proof: the post says it is attached), the member attaches it; none where no post is needed (coveredBy)
      const proof = !coveredBy.value && !!((x.sec && x.proof) || x.shot)
      return {
        i,
        label: e.value.plain(x.t),
        // as the post writes it: with its emoji, the item's icon and the heading above it
        text: (x.i ? `{${x.i}} ` : '') + x.t,
        hd: x.hd ?? heroHd.value[i]?.t, // the post's heading over it, card only (hero.hds)
        hdLines: x.hdLines || heroHd.value[i]?.lines || [], // lines under its heading: the row's own, else hero.hds'
        trial: x.trial, // a trial of its own (Mechadendrite Praeceptor's Trial 2): its name as a heading, the post's words under it (user, 2026-12-26)
        over: x.over || [], // what the post says of this row, under its line and over its fields, on the card only (Final Vault; user, 2026-12-24)
        sc: x.sc, // a field on the row for its time or score (the contest's targets and rounds)
        calc: x.calc, // the block it opens sums them: 'time' (Stage 1) or 'rounds' (Stage 2)
        score: s.value.rs?.[i] || '',
        sec: !!x.sec,
        game: !!x.game, // a rank's contest or trial row: under Gameplay Requirements on the card, the post as it was (user, 2026-12-28)
        o: x.o ?? i, // a row added later keeps its stored position and is shown where the post has it
        note: x.note,
        on: r.value.rOn(a.value, i),
        why:
          auto && !x.opsBy // a count of reports says so beside the row
            ? whyOf(x) + (byHand ? '. You also ticked it by hand: click the box to take that tick back' : '')
            : x.proctor && !byHand
              ? 'Ticks itself: mark With proctor on an operation above'
              : x.rows && !byHand
                ? x.rows.every((j) => asReq(a.value.req[j]).sub)
                  ? 'Ticks itself once each line below has its report'
                  : 'Ticks itself once all the rows below are ticked'
                : x.crew && !byHand
                  ? 'Ticks itself once its trackers below are marked completed'
                  : self && !byHand
                    ? whyOf(x).replace(/^Ticked by /, 'Ticks itself from ')
                    : undefined,
        byOps: !!x.proctor, // ticked from the operations above, whose own report links prove it
        auto: autoRow(x), // the rules meet it: what meets it proves it, no report field
        tick: !!x.tick, // the tick is the whole proof (with a screenshot, where shot): no report link, an older one is not shown
        // never by hand where the rules tick it (Automatic), met or not yet: only an older tick can still be taken back
        locked: ((auto || self) && !byHand) || !!x.sub,
        sub: !!x.sub, // a line of the row above it (Final Vault's events): no circle of its own, its report alone ticks it (user, 2026-12-25)
        proof,
        discord: !!x.discord, // a count of reports in a Discord channel, which Discord checks: the tick is enough
        ops: x.opsBy ? opsOf(x) : null, // what the cards' own report links make of that count: enough of them tick it
        cards: cardsOf(x),
        build: x.build ? buildOf(x) : null,
        fixed,
        more: (fixed || [])
          .slice(AUTO_SHOWN)
          .map(([n]) => n)
          .join(', '),
        // the row says beside its text that it is automatic; any other row the rules tick says so under its text
        aside: !!(fixed || waits) && !since && !x.discord && !(proof && (fixed || !link)),
        since,
        // a foe row: how many of its enemy's operations are ticked, of how many it asks for
        foe: x.foe || '',
        count: x.foe ? `${ms.value.filter((m) => s.value.m?.[m] && FOE[MISSIONS[m][0]] === x.foe).length} / ${x.n || 1}` : '',
        fromPost: !link && e.value.refPost(a.value, i),
        link,
        who: x.who, // this many members who recommend, by name
        name: x.name || '', // one member it names, beside its report (Defender of the Final Vault: the brother you helped)
        proctor: !!x.proctor, // and who was the proctor (one per enemy, so maybe two different ones)
        names: s.value.rn?.[i] || '',
        need: x.links, // this many reports, each with its own field
        links: x.links ? e.value.rowLinks(k.value, i) : [],
        per: x.per, // the reports in groups, as many to each (Master of Arms: three matches of each mode)
        squad: !!x.squad, // and who played each report (Mechadendrite Expert's trials)
        tab: x.tab, // the card's tab it stands in (tabs: Mechadendrite Expert's builds)
      }
    }),
)
// In the new design the operations stand under the foe rows they meet, each its heading (Black Helm: two Chaos missions, then
// Decapitation; user, 2026-12-24); those rows are not listed again below. Counts and the post as before.
const opGroups = computed(() => {
  // a trial (Mechadendrite Praeceptor) lists its operations in one block, its foe rows' counts in its head (user, 2026-12-26)
  const foes = shell.value && ops.value.length && !a.value.trial ? reqs.value.filter((q) => q.foe) : []
  if (!foes.length) return [{ q: null, ops: ops.value }]
  const groups = foes.map((q) => ({ q, ops: ops.value.filter((o) => FOE[MISSIONS[o.i][0]] === q.foe) }))
  // a card lists only the operations its foe rows can count (user, 2026-12-24); any other would still stand, untitled, after them
  const rest = ops.value.filter((o) => !foes.some((q) => FOE[MISSIONS[o.i][0]] === q.foe))
  return rest.length ? [...groups, { q: null, ops: rest }] : groups
})
const foeHead = computed(() => (shell.value && a.value.trial ? reqs.value.filter((q) => q.foe) : []))
const listed = computed(() => (opGroups.value[0].q || foeHead.value.length ? reqs.value.filter((q) => !q.foe) : reqs.value))
// A post in two parts (Requirements, then Gameplay Requirements) keeps them; any other is one list.
const reqGroups = computed(() =>
  listed.value.some((q) => q.sec) && listed.value.some((q) => !q.sec)
    ? [
        ['Requirements', listed.value.filter((q) => q.sec)],
        ['Gameplay Requirements', listed.value.filter((q) => !q.sec)],
      ]
        .filter(([, rows]) => rows.length)
        .map(([title, rows]) => [title, blocksOf(rows)])
    : [['', blocksOf(listed.value)]],
)
// The route's parts in the application's order: on a card with operations and rows of Requirements (sec) those come first,
// then the Gameplay Requirements: the operations, then the other rows (user, 2026-12-22). Else as before.
const routeParts = computed(() => {
  const sec = reqs.value.some((q) => q.sec)
  // the shell splits Requirements and Gameplay Requirements into two panels, as the detail views do (user, 2026-12-23)
  // a shell card of Requirements alone (Litany of Ash) shows them as the detail views do, with no panel of checks after them
  if (!ops.value.length) return !reqs.value.length ? [] : shell.value && sec ? (reqs.value.some((q) => !q.sec) ? ['req', 'game'] : ['req']) : ['all']
  if (!sec) return listed.value.length ? ['ops', 'all'] : ['ops']
  return ['req', 'ops', ...(listed.value.some((q) => !q.sec) ? ['game'] : [])]
})
// the Gameplay Requirements' count above the operations: the operations needed and the rows after them
// each name links once in the checks, on the first row that names it bold; later rows set it bold only (user, 2026-12-25)
const linkedBefore = computed(() => {
  const seen = []
  const out = {}
  for (const q of [...reqs.value].sort((p, o) => p.o - o.o)) {
    out[q.i] = [...seen]
    for (const [, n] of q.text.matchAll(/\*\*([^*]+)\*\*/g)) seen.push(n.trim().toLowerCase())
  }
  return out
})
const gameRows = computed(() => reqs.value.filter((q) => !q.sec && !q.sub)) // a line of the row above it counts as that row
const gameDone = computed(() => Math.min(opsDone(s.value), need.value) + done(gameRows.value))
const gameAll = computed(() => need.value + gameRows.value.length)
const groupsOf = (part) =>
  part === 'rreq' || part === 'rgame'
    ? [['', blocksOf(listed.value.filter((q) => q.game === (part === 'rgame')))]]
    : part === 'req'
      ? [[shell.value ? '' : 'Requirements', blocksOf(reqs.value.filter((q) => q.sec))]] // the shell's panel is titled so
      : part === 'game'
        ? [['', blocksOf(listed.value.filter((q) => !q.sec))]] // under the Gameplay Requirements' heading above the operations
        : reqGroups.value
// a row with a heading (hd) opens a block that the rows after it with an empty heading join; any other row stands alone
// the checks' panels: one; in the shell the Gameplay Requirements with their count, after the detail view's Requirements (DetailReqs)
// only a card whose hero carries the guild post's own words (the Apothecarion, Reclusiam, Librarium) draws its Requirements so; every other
// card in the new design (user, 2026-12-25) keeps its own rows there, with their ticks, proofs, report fields and card links
const curated = computed(() => shell.value && ['reqs', 'lead', 'reqLines', 'notes'].some((x) => a.value.hero[x]))
const shellReqs = computed(() => curated.value && routeParts.value[0] === 'req')
// in the shell the counters stand in Gameplay Requirements, as its rows (Librarium, Armoury; user, 2026-12-25): moved there, not drawn twice
const shellCtrs = computed(() => shell.value && counters.value.length > 0)
const ctrSlot = ref(null)
// its count: the rows and operations, and each counter's steps, as Current run counts them
const gameCount = (rest) => {
  const c = shellCtrs.value ? counters.value : []
  const [n, of] = rest.length ? [gameDone.value, gameAll.value] : [0, 0]
  return `${n + c.reduce((t, [f, , max]) => t + Math.min(s.value[f] || 0, max), 0)} / ${of + c.reduce((t, x) => t + x[2], 0)}`
}
// a post's gameplay lead with nothing to tick under it (the Siege accolades: the run is the proof) still has its panel, uncounted
const leadOnly = computed(() => (shell.value && props.item.hero?.lead ? [['Gameplay Requirements', [], '']] : []))
const panels = computed(() =>
  shellReqs.value
    ? routeParts.value.length > 1 || shellCtrs.value
      ? [['Gameplay Requirements', routeParts.value.slice(1), gameCount(routeParts.value.slice(1))]]
      : leadOnly.value
    : shell.value && routeParts.value[0] === 'req' // the card's own Requirements rows, then the rest as Gameplay Requirements
      ? [
          ['Requirements', ['req'], `${done(reqs.value.filter((q) => q.sec))} / ${reqs.value.filter((q) => q.sec).length}`],
          ...(routeParts.value.length > 1 || shellCtrs.value
            ? [['Gameplay Requirements', routeParts.value.slice(1), gameCount(routeParts.value.slice(1))]]
            : []),
        ]
      : shell.value // a shell card without Requirements rows (the Reclusiam): its checks are all Gameplay Requirements, as in the post
        ? a.value.track === 3 // a rank: its rows are its Requirements, its operations (Terminator) Gameplay Requirements, as its post sets them
          ? [
              // its contest or trials (game: Company Champion, Ancient) under Gameplay Requirements, the rest its Requirements (user, 2026-12-28)
              ...(reqs.value.some((q) => q.game)
                ? [
                    ['Requirements', ['rreq'], `${done(reqs.value.filter((q) => !q.game))} / ${reqs.value.filter((q) => !q.game).length}`],
                    ['Gameplay Requirements', ['rgame'], `${done(reqs.value.filter((q) => q.game))} / ${reqs.value.filter((q) => q.game).length}`],
                  ].filter(([, , n]) => !n.endsWith(' 0'))
                : reqs.value.length
                  ? [['Requirements', ['all'], `${done(reqs.value)} / ${reqs.value.length}`]]
                  : []),
              ...(ops.value.length ? [['Gameplay Requirements', ['ops'], `${Math.min(opsDone(s.value), need.value)} / ${need.value}`]] : []),
            ]
          : routeParts.value.length || shellCtrs.value
            ? [['Gameplay Requirements', routeParts.value, gameCount(routeParts.value)]]
            : leadOnly.value
        : [['', routeParts.value, '']],
)
function blocksOf(rows) {
  const out = []
  for (const q of [...rows].sort((p, q) => p.o - q.o)) {
    if (q.hd === '' && out.at(-1)?.hd) out.at(-1).rows.push(q)
    else out.push({ hd: q.hd || '', rows: [q] })
  }
  return out
}
const done = (rows) => rows.filter((q) => q.on).length
// A titled group that is met in full starts folded (user, 2026-12-21). Which ones is taken when the card opens, so the last
// tick of a group never folds it under the finger; its head unfolds it, a jump into it too (into() in Docket.vue).
const metAll = (blocks) => blocks.every((b) => done(b.rows) === b.rows.length)
const foldable = ref(new Set())
const unfolded = ref(new Set())
watch(
  () => (props.open ? k.value : null),
  (key) => {
    unfolded.value = new Set()
    foldable.value = new Set(key ? reqGroups.value.filter(([t, b]) => t && metAll(b)).map(([t]) => t) : [])
  },
  { immediate: true },
)
const folded = (title, blocks) => foldable.value.has(title) && !unfolded.value.has(title) && metAll(blocks)
// The route (user, 2026-12-22): every requirement a station on one line that ends at Write. The station next is the
// operations until enough are ticked, else the first row not met, in the order shown (the open build tab only).
const nowAt = computed(() => {
  if (ops.value.length && opsDone(s.value) < need.value) return 'ops'
  const rows = reqGroups.value.flatMap(([, blocks]) => blocks.flatMap((b) => b.rows))
  return rows.find((q) => !q.on)?.i ?? null
})
// the Write that ends the route: inside it where the checks stand open, else under the card as before
const writeEnds = computed(() => !runs.value && !checksFold.value && !a.value.info && !a.value.legacy && !props.inside)
function toggleFold(title) {
  const u = new Set(unfolded.value)
  if (!u.delete(title)) u.add(title)
  unfolded.value = u
}
const counters = computed(() => (a.value.ctr || []).filter((c) => !(runs.value && c[0] === 'n')))
const granted = computed(() => s.value.on && !a.value.track && (ms.value.length || a.value.req))
// run: once held, another run is a post, not an application (engine.js app)
const runPost = computed(() => !!a.value.run && !!s.value.on)
const writeLabel = computed(() => (a.value.board ? 'report' : a.value.track === 3 ? 'aspiration' : a.value.track || runPost.value ? 'post' : 'application'))
// Under Write: what it writes, and for a proof post where its link goes: under Your record, where the cards whose rows name this
// one take it from (their rows take no report of their own: gotOf in engine.js)
const named = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list[0])
const writeHint = computed(() => {
  const x = a.value
  if (x.of && crewOf(x))
    return `Writes this report, to post in your own thread: once it is posted, mark it as completed and paste its post link under Your record.`
  if (x.board) return `Writes the Siege report, to post in its channel with the screenshots; it is passed on from there, not applied for.`
  if (runPost.value) return `You already hold ${x.n}: this writes the post for another run, to post in your own thread, not an application.`
  if (x.track === 3) return `Writes your rank aspiration for ${x.n}, to post in your own thread.`
  if (!x.track) return `Writes your application for ${x.n}, to post in your own thread.`
  // a row the tick alone proves (tick) takes no link
  const askers = ALL.filter(
    (b) => !b.legacy && (b.req || []).some((q) => !asReq(q).tick && [].concat(asReq(q).a || [], asReq(q).all || [], asReq(q).met || []).includes(x.k)),
  )
  if (!askers.length) return `Writes the post that proves ${x.n}, to post in your own thread.`
  const users = `${named(askers.map((b) => b.n))} ${askers.length > 1 ? 'use' : 'uses'} it from there`
  return `Writes the post that proves ${x.n}, to post in your own thread: once it is posted, mark it as earned and paste its link under Your record. ${users}.`
})
// where what Write writes is posted (user, 2026-12-22): a leaderboard's report in its own channel, all else in your thread
// your own thread there once Settings holds its link
const hintLink = computed(() => {
  if (CHANNELS[k.value]) return [CHANNELS[k.value], a.value.n + ' channel']
  const own = r.value.S('_me').thread
  return https(own) ? [own.trim(), 'Your thread'] : [REPORTS.own[2], REPORTS.own[0]]
})
const reqLink = computed(() => e.value.reqLink(k.value))
// trackers that belong to this card (in: its key), shown open one at a time inside it
const name = computed(() => (props.inside ? titleOf(a.value, r.value.S) : a.value.n))
// a tracker of one report row (five events, a company's ten missions): its head row says the row, so its fields stand open
const oneRow = computed(() => props.inside && reqs.value.length === 1 && !!reqs.value[0].need)
// a tracker's head counts the reports of such a row, else its rows (user, 2026-12-25)
const trkN = (x) => {
  const n = x.req.length === 1 && asReq(x.req[0]).links
  return n ? `${Math.min(postsIn(asReq(x.req[0]), e.value.rowLinks(x.k, 0)), n)} / ${n}` : `${r.value.rCnt(x)} / ${r.value.rAll(x)}` // each post once (Codex 26)
}
const inner = computed(() => ALL.filter((x) => x.in === k.value && !ownCompany(x, r.value.S)))
// a card whose rows its trackers meet: each tracker's post links go in the tracker, not in a row
const crewOf = (x) => !!x.of && BY[x.of].req.some((q) => asReq(q).crew && asReq(q).a.includes(x.k))
// one under another on a line (user, 2026-12-22), folded to begin with: each head says its name ("Team 1", "2nd Company"),
// its requirements met or Completed, and opens it; several may stand open. The first not earned is the one next.
const innerOpen = ref(new Set())
function toggleInner(key) {
  const open = new Set(innerOpen.value)
  if (!open.delete(key)) open.add(key)
  innerOpen.value = open
}
const innerNext = computed(() => inner.value.find((x) => !r.value.S(x.k).on)?.k)
// each stands under the row it meets (user, 2026-12-22): one line with the card's own requirements, not a section of its own
const trkOf = (q) => {
  const x = asReq(a.value.req[q.i])
  return x.crew ? inner.value.filter((y) => x.a.includes(y.k)) : []
}
// a row that only names its one tracker ("Team 1") is that tracker: its head stands in the row's place
// in the new design a row of several trackers (Final Vault's companies) is the one point: they stand under it as its lines, each with
// its emoji and no circle of its own (user, 2026-12-25)
const lines = (q) => shell.value && trkOf(q).length > 1
// trk: a row of other words that heads its one tracker all the same (Final Vault's five events; user, 2026-12-25)
const isTrk = (q) => trkOf(q).length === 1 && (asReq(a.value.req[q.i]).trk || innerName(trkOf(q)[0]) === asReq(a.value.req[q.i]).t)
const innerName = (x) => {
  const words = inner.value.map((y) => y.n.split(' '))
  let same = 0
  while (inner.value.length > 1 && words.every((w) => w.length > same + 1 && w[same] === words[0][same])) same++
  return x.n.split(' ').slice(same).join(' ')
}
// the Discord's emoji first, else a picture kept with the page (by emoji name, or by key for a card with none, e.g. a rank)
const medal = computed(() => {
  const x = a.value.e && docket.emoji[a.value.e]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.${x.animated && !still ? 'gif' : 'webp'}?size=128` : pictureOf(a.value.e) || pictureOf(k.value)
})
// an animated medallion moves, unless the device asks for less motion
const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const initials = computed(() => e.value.ini(a.value.n))
// in the shell the modifiers have a panel of their own (DetailMods), so the banner's button leaves them out; only where that panel
// shows them (mods in the catalogue): a card whose modifiers stand in its post alone keeps them in the text
// in the new design the modifiers stand in their own panel (DetailMods), never in the banner's text (user, 2026-12-25): the card's own,
// else those its post lists, where every one of them can be read there (modsInText)
const modSrc = computed(() => POSTS[k.value] ?? WHOLE[k.value] ?? '')
const modsBelow = computed(() => shell.value && modsOf(a.value, modSrc.value).length > 0)
const noMods = (t) => (modsBelow.value ? t.replace(MOD_SECTION, '') : t)
const postText = computed(() => noMods(POSTS[k.value] ?? ''))
// the requirements text, folded behind the bar's Requirements (mock of 2026-12-20)
const reqOpen = ref(false)
// a text of nothing but the ticks' mark has the whole post kept with the page in its place, so every card with one has
// its Requirements beside Discord (user, 2026-12-22); the checks stand outside it
const ownText = computed(() => typed(postText.value.split(CHECKS.trim()).join('')))
// a rank's Advancement is its path (DetailPath) and its Role & Significance its lore: neither stays in the text (user, 2026-12-27)
const rankPath = computed(() => (shell.value && RANK_PATH[k.value]) || null)
const reqText = computed(() => {
  const t = ownText.value ? postText.value : noMods(WHOLE[k.value] || '')
  return rankPath.value ? rankText(t || SUMMARY[k.value] || '') : t
})
const hasText = computed(() => typed(reqText.value.split(CHECKS.trim()).join('')) || (!rankPath.value && !!SUMMARY[k.value]))
// its button says what it unfolds, by the text's headings: Modifiers, Advancement, Restrictions …; the Docket's own summary is Requirements
const REQ_LABEL = [
  [/^Modifier Requirements$/, 'Modifiers'],
  [/Restrictions$/, 'Restrictions'],
  [/^Advancement$/, 'Advancement'],
  [/^Gameplay Requirements$/, 'Gameplay'],
]
const reqLabel = computed(() => {
  if (!ownText.value && WHOLE[k.value]) return 'Requirements' // the whole post
  const text = ownText.value ? postText.value : SUMMARY[k.value] || ''
  const names = [...text.matchAll(/^## (.+)$/gm)].map(([, h]) => REQ_LABEL.find(([re]) => re.test(h))?.[1] || 'Requirements')
  return [...new Set(names)].join(' & ') || 'Requirements'
})
// the checks stand open, as the current run on a card that keeps runs; once granted, a card without runs folds them
const hasChecks = computed(() => !!(ops.value.length || reqs.value.length || runs.value))
const checksFold = computed(() => !!granted.value && !runs.value)
// nothing to tick (a plain card, Recruit, Scout, a counter): the text stands open, without the button
const textOpen = computed(() => !!a.value.plain || !hasChecks.value)
// a granted card that keeps runs but has no team or operation files only another completion's date
const dateOnly = computed(() => !!granted.value && !!runs.value && !a.value.team && !ops.value.length)
const checksTitle = computed(() =>
  dateOnly.value ? 'Additional completions' : runs.value ? 'Current run' : checksFold.value ? 'Requirements met' : 'Progress',
)
const DISCORD_ICON =
  'M20.3 4.4A19.8 19.8 0 0 0 15.4 2.9l-.6 1.3a18.3 18.3 0 0 0-5.5 0l-.6-1.3a19.7 19.7 0 0 0-4.9 1.5C.5 9-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3.1l1.3-2c-.7-.3-1.3-.6-1.9-.9l.4-.3a14.2 14.2 0 0 0 12.1 0l.4.3c-.6.3-1.2.6-1.9.9l1.3 2a19.8 19.8 0 0 0 6-3.1c.5-5.2-.8-9.7-3.5-13.7zM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4z'
const OUT_ICON = 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'
const LINK_ICON = 'M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1-1'
const shortText = computed(() => a.value.s ?? '')
// a rank's "Previous rank: X · more" subtitle: X stands in the open card above its Requirements (subtitles are hidden in the head for now)
const prevRank = computed(() => /^Previous rank: ([^·]+?)(?: · (.*))?$/.exec(shortText.value))
const expires = computed(() => (a.value.exp && s.value.on && s.value.date ? e.value.plusDays(s.value.date, 60) : ''))

const edit = (fn) => docket.edit(k.value, fn)
// Earned: the first run, if one is filled in, is filed with it and the card is clear for the next.
const earn = () =>
  docket.mutate((en) => {
    const A = en.BY[k.value]
    const x = en.S(k.value)
    x.on = true
    if (!x.date) x.date = en.today()
    if (en.RUNS(A) && !en.runsGet(A).length && runBegun(A, x)) fileRun(en, x.date)
  })
function setOn(event) {
  if (event.target.checked) check(earn)
  else edit((x) => (x.on = false))
  event.target.checked = !!s.value.on // while the question stands, the box shows what the record says
}

// What a card that was begun still lacks, asked about before it is filed. A card nobody filled in (an old accolade, only
// marked) is not asked about; nor is a later run on an earned card, beyond its own team and operations.
// Save current run (run) asks of every run begun, whatever is filled in (an empty one has its own question, saveAsked), and
// first of all names a report link not finished: filed with the run it could no longer be edited there.
// the rows of kills (opsWith: Warp Harvester's maps), whose reports go with the run
const killRows = computed(() => (a.value.req || []).flatMap((q, i) => (asReq(q).opsWith ? [i] : [])))
const killName = (i) => (a.value.verify?.maps ? MISSIONS[a.value.verify.maps[a.value.verify.rows.indexOf(i)]][0] : 'A mission')
// report links not finished, operations' and kills', each with the field that holds it (data-at)
const unfinished = () => [
  ...ops.value.filter((o) => typed(o.link) && !https(o.link)).map((o) => ({ label: o.label, at: `l-${o.i}` })),
  ...killRows.value.flatMap((i) =>
    opsIn(s.value.ll?.[i] || []).flatMap((o, n) =>
      https(o.u) ? [] : [{ label: `${killName(i)}, operation ${n + 1}`, at: `ll-${i}-${s.value.ll[i].findIndex((v) => (v || '').trim() === o.u)}` }],
    ),
  ),
]
const waitingKills = () =>
  killRows.value.flatMap((i) => (s.value.wk?.[i] ? [`${killName(i)}: ${s.value.wk[i]} kill${s.value.wk[i] > 1 ? 's' : ''} without a report`] : []))
// a run begun: what fileRun would file. Marking a card earned files it as run 1 (earn), so Save current run never adds an empty one before it
// kills on the card: reported or waiting for their report
const hasKills = (x) => killRows.value.some((i) => x.ll?.[i]?.some(typed) || x.wk?.[i])
const runBegun = (A, x) =>
  isNamed(x.team) ||
  count(x.m) ||
  typed(x.u) ||
  typed(x.note) ||
  (A.builds && typed(x.cls)) ||
  (A.req || []).some((q, i) => asReq(q).opsWith && (x.ll?.[i]?.some(typed) || x.wk?.[i]))
// what files the card's run: Save current run, and marking a card earned that keeps runs, has none and holds one begun (earn)
const filesRun = (act) => act === saveRun || (act === earn && !!runs.value && !runs.value.length && runBegun(a.value, s.value))
function lacks(act) {
  const run = act === saveRun
  const links = filesRun(act) ? [...unfinished().map((o) => `${o.label}: report link not finished`), ...waitingKills()] : []
  const x = s.value
  const n = opsDone(x)
  const needed = x.on ? [] : (a.value.ctr || []).filter((c) => c[3])
  if (!run && !n && !hasKills(x) && (x.on || !(isNamed(x.team) || count(x.r) || needed.some(([c]) => x[c])))) return links
  return [
    ...links,
    a.value.team && !isNamed(x.team) && 'Team members',
    ...(need.value < ms.value.length
      ? [n < need.value && `${need.value - n} more operation${need.value - n > 1 ? 's' : ''}`]
      : ops.value.filter((o) => !o.on || o.twin).map((o) => (o.on ? `${o.label}: same report as ${o.twin}` : o.label))), // proven by none of its own (opsOn)
    // a later run asks for what its operations must make up too: Warp Harvester's kills, the enemies' quotas (Enduring Shield Vigil)
    ...reqs.value.filter((q) => !q.on && (!x.on || killRows.value.includes(q.i) || asReq(a.value.req[q.i]).foe)).map((q) => q.label),
    ...needed.filter(([c, , max]) => (x[c] || 0) < max).map(([c, label, max]) => `${label}: ${x[c] || 0} / ${max}`),
  ].filter(Boolean)
}
const missing = computed(() => lacks(asked.value))
const asked = ref(null) // what waits for the answer: earn or saveRun
const askBox = ref(null)
const earnBox = ref(null)
async function check(act) {
  if (!lacks(act).length) return act()
  asked.value = act
  await nextTick()
  askBox.value?.focus() // it stands at the card's top: brings it into view and reads it out
}
function answer(yes) {
  const act = asked.value
  const card = askBox.value?.closest('article')
  const at = filesRun(act) && unfinished()[0] // Go back leads into the first report link not finished, opened
  asked.value = null
  if (yes) act()
  else if (!props.open) emit('toggle')
  earnBox.value?.focus()
  if (!yes && at)
    nextTick(() => {
      const place = [...(card?.querySelectorAll(`[data-at="${at.at}"]`) || [])].find((x) => x.closest('article') === card) // not the open tracker's
      const group = place?.closest('[data-group][hidden]')?.dataset.group
      if (group) card.querySelector(`[data-fold="${group}"]`)?.click() // a detail view's mission, folded: open it, then the field
      const into = () => {
        const field = place?.matches('input') ? place : place?.querySelector('input') // a kill report's field is the input itself
        if (field) field.focus()
        else place?.querySelector('.dk-rl-btn')?.click() // opening puts the focus in the field
      }
      if (group) nextTick(into)
      else into()
    })
}
watch(missing, (list) => !list.length && asked.value !== saveEmpty && (asked.value = null))
const setField = (field, value) =>
  edit((x) => {
    const v = typeof value === 'string' ? value.trim() : value
    if (v) x[field] = v
    else delete x[field]
  })
// The Build class takes no trials, reports or ticks with it. Which class they were done with is nowhere in the record, so the
// card asks to check them whenever there are any.
const hasTrials = computed(() => begun(a.value, { m: s.value.m, l: s.value.l, r: s.value.r, rl: s.value.rl }))
// Each class keeps its own operations (Every Operation Solo): switching files the ticks and links shown under the class
// left (byCls, '' for mixed classes) and brings back the chosen one's, so the rest of the card works on them as before.
const pickOpts = ['', ...CLASSES.map(([c]) => c)]
const picked = (x) => x.cls || ''
function pickClass(c) {
  edit((x) => {
    const was = picked(x)
    if (was === c) return
    const by = { ...x.byCls }
    const keep = {
      ...(count(x.m) && { m: x.m }),
      ...(x.l && Object.keys(x.l).length && { l: x.l }),
    }
    if (Object.keys(keep).length) by[was] = keep
    else delete by[was]
    const next = by[c] || {}
    delete by[c]
    for (const f of ['m', 'l']) next[f] ? (x[f] = next[f]) : delete x[f]
    c ? (x.cls = c) : delete x.cls
    Object.keys(by).length ? (x.byCls = by) : delete x.byCls
  })
}
// how many operations a class (or team) has ticked, the one shown or one filed away
const clsDone = (c) => opsDone(c === picked(s.value) ? s.value : s.value.byCls?.[c])
// The class row: one button each. The class Iraes and Numquams are records of their own (other cards ask for them), so a button there
// asks the page to show that one in this card's place (swap).
// Class Iraes opens on the class under way, else on the first
const familyTabs = computed(() => {
  const [main, ...byClass] = family.value
  const own = k.value === main.k
  const at = byClass.find((x) => r.value.status(x) === 'prog') || byClass[0]
  return [
    [main.n, own, main.k],
    [`Class ${main.n.split(' ')[0].replace(/[^i]$/, '$&s')}`, !own, at.k], // Class Iraes, Class Reliquii
  ]
})
const clsRow = computed(() => {
  if (family.value && k.value !== family.value[0].k)
    return family.value.slice(1).map((x, i) => {
      const y = r.value.S(x.k)
      const all = msOf(x)
      const n = all.filter((j) => y.m?.[j]).length
      return {
        c: CLASSES[i][0],
        on: x.k === k.value,
        // a class without operations (Reliquii) shows how far its rows are
        n: y.on ? 'Earned' : n ? `${n}/${all.length}` : !all.length && r.value.status(x) === 'prog' ? `${Math.round(r.value.prog(x) * 100)}%` : '',
        pick: () => x.k !== k.value && emit('swap', x.k),
      }
    })
  if (!a.value.pickCls) return []
  return pickOpts.map((c) => ({
    c,
    on: picked(s.value) === c,
    n: clsDone(c) ? `${clsDone(c)}/${ms.value.length}` : '',
    pick: () => pickClass(c),
  }))
})
// the card stays when another class takes its place: what was open or asked belonged to the one before
watch(k, () => {
  asked.value = null
  historyOpen.value = false
  openOnly(null)
  allRuns.value = false
  allLinks.value = new Set()
  reqOpen.value = false
  buildOpen.value = new Set()
  innerOpen.value = new Set()
})
// Stage 1's total time and points, Stage 2's rounds and the running total, from the rows' fields
// the rows of the tab shown (a company's own or the Legion's), as the stages stand there
const contest = computed(() =>
  contestOf(
    (a.value.req || []).map((x) => (coTabs.value && (asReq(x).only || 0) !== coShown.value ? {} : x)),
    s.value.rs,
    (i) => docket.confirmed(a.value, i),
  ),
)
function calcOf(blk) {
  const { one, two } = contest.value
  const { calc } = blk.rows[0]
  return { text: contestText(contest.value)[calc], out: one.out || (calc === 'rounds' && two.out) }
}
// the row's tick confirmed the value it stood beside: a changed value needs it again, and is provisional until then
// the Siege map a row was run on (user, 2026-12-22): either counts; pressed again, it is taken back
const pickMap = (i, name) =>
  edit((x) => {
    const o = (x.sm ||= {})
    if (o[i] === name) delete o[i]
    else o[i] = name
    if (!Object.keys(o).length) delete x.sm
  })
// the class a member played (tc, by their team entry; you are 'me'), for a report that names it (board)
// the channel a report is posted in (user, 2026-12-22): a True Solo run's in Reject Reports, other operations' in Operations
// Reports; an Eternal War row's, and every report of a Sergeant-at-Arms tracker, in Eternal War Reports; other rows say none
const opsFrom = computed(() => (/True Solo/.test((a.value.mhd || '') + ' ' + (a.value.s || '')) ? 'reject' : 'ops'))
// a counter's links posted in a channel of their own (its 5th entry: Servant of the Omnissiah's reviews), said when another, never refused
const elsewhere = (from, u) => !!REPORTS[from] && !!channelOf(u) && channelOf(u) !== REPORTS[from][1]
const rowFrom = (q) => {
  const x = asReq(a.value.req[q.i])
  if (x.armoury) return 'armoury' // a build's post, not a report
  return a.value.of === 'sgtArms' || /Eternal War/.test(x.t + ' ' + (x.hd || '')) ? 'ew' : ''
}
const pickPlayed = (key, cls) =>
  edit((x) => {
    const o = (x.tc ||= {})
    if (cls) o[key] = cls
    else delete o[key]
    if (!Object.keys(o).length) delete x.tc
  })
const setScore = (i, value) =>
  edit((x) => {
    const o = (x.rs ||= {})
    const v = value.trim()
    if (v !== (o[i] || '') && x.r?.[i]) {
      delete x.r[i]
      if (!Object.keys(x.r).length) delete x.r
    }
    if (v) o[i] = v
    else delete o[i]
    if (!Object.keys(o).length) delete x.rs
  })
const tick = (bag, i) =>
  edit((x) => {
    const o = (x[bag] ||= {})
    if (bag === 'm' && !o[i] && opFull(a.value, x, i)) return
    o[i] = !o[i]
    if (!o[i]) delete o[i]
  })
// What a field completes ticks its row, unless the rules tick it already (that tick would outlast what they go by) or only
// With proctor on an operation can.
const tickRow = (x, i) => a.value.req[i].proctor || r.value.autoOn(a.value, i) || ((x.r ||= {})[i] = true)
// A pasted report link counts the operation or requirement as done; an unfinished one is kept to go on with, and counts nothing.
// Reports kept from before a foe row was proven by operations (Storm Proven's two rows took report links): kept and shown
// until the member gives each to an operation of its enemy by hand, or empties it. None is ever given away by itself.
const earlier = computed(() =>
  (a.value.req || []).flatMap((raw, i) => {
    const x = asReq(raw)
    if (!x.foe) return []
    const at = s.value.ll?.[i] ? 'll' : 'rl'
    return e.value.rowLinks(k.value, i).flatMap((u, j) => {
      if (!typed(u)) return []
      const whole = https(u)
      const dup = whole ? ms.value.find((m) => s.value.l?.[m]?.trim() === u.trim()) : undefined
      // an operation of its enemy with no report yet, that is ticked or may still be
      const free = (m) => FOE[MISSIONS[m][0]] === x.foe && !typed(s.value.l?.[m]) && (s.value.m?.[m] || !opFull(a.value, s.value, m))
      return [
        {
          key: `${at}-${i}-${j}`,
          pick: `${at}-${i}-${u.trim()}`,
          i,
          j,
          at,
          u,
          foe: x.foe,
          label: `${x.foe} report ${j + 1}`,
          whole,
          dup: dup === undefined ? '' : MISSIONS[dup][0],
          to: whole && dup === undefined ? ms.value.filter(free) : [],
        },
      ]
    })
  }),
)
// takes it out of the list it was kept in (ll), or out of its row's one field (rl)
function dropEarlier(x, q) {
  if (q.at === 'rl') return delete x.rl?.[q.i]
  const list = x.ll[q.i].filter((_, j) => j !== q.j)
  x.ll = { ...x.ll, [q.i]: list }
  if (!list.length) delete x.ll[q.i]
  if (!Object.keys(x.ll).length) delete x.ll
}
// the operation picked for one, given only by its button: arrow keys on a closed select change it at once (Windows). By the
// report itself, never its place: one emptied or given away moves the next up, which was not picked for
const chosen = ref({})
const pickOf = (q) => ((chosen.value[q.pick] ?? '') !== '' && q.to.includes(+chosen.value[q.pick]) ? +chosen.value[q.pick] : null)
// given to an operation: it moves there and ticks it, one Undo step; never over a report the operation holds
function giveEarlier(q, m) {
  if (m === null || typed(s.value.l?.[m])) return
  chosen.value = {}
  edit((x) => {
    dropEarlier(x, q)
    x.l = { ...x.l, [m]: q.u.trim() }
    ;(x.m ||= {})[m] = true
  })
}
// an unfinished one stays to be finished; emptied, it goes
const setEarlier = (q, value) => {
  chosen.value = {}
  edit((x) => {
    const v = value.trim()
    if (!v) return dropEarlier(x, q)
    if (q.at === 'rl') x.rl = { ...x.rl, [q.i]: v }
    else x.ll = { ...x.ll, [q.i]: x.ll[q.i].map((u, j) => (j === q.j ? v : u)) }
  })
}
const setLink = (bag, tickBag, i, value) =>
  edit((x) => {
    const o = (x[bag] ||= {})
    const v = value.trim()
    // the proctor confirmed the run of that report: another report, or none, takes the mark back (Codex, 2026-12-25)
    if (tickBag === 'm' && x.pr?.[i] && typed(o[i]) && o[i].trim() !== v) delete x.pr[i]
    if (v) o[i] = v
    else delete o[i]
    if (!https(v)) {
      // no tick by hand there: the report alone holds it (user, 2026-12-24)
      if (tickBag === 'm' && linkTicks(a.value) && x.m?.[i]) delete x.m[i]
      if (tickBag === 'r' && asReq(a.value.req[i]).sub && x.r?.[i]) delete x.r[i]
      return
    }
    if (tickBag === 'r') tickRow(x, i)
    else if (x.m?.[i] || !opFull(a.value, x, i)) (x.m ||= {})[i] = true
  })
// One report of a row that asks for several; the last one it needs ticks the row.
const setRowLink = (q, j, value) =>
  edit((x) => {
    const v = value.trim()
    const list = [...q.links]
    if (q.per) {
      // grouped: every report keeps its place in its group; empty places in between stay ''
      while (list.length <= j) list.push('')
      list[j] = v
      while (list.length && !list.at(-1)) list.pop()
    } else list.splice(j, 1, ...(v ? [v] : []))
    x.ll = { ...x.ll, [q.i]: list }
    if (!list.length) delete x.ll[q.i]
    if (!Object.keys(x.ll).length) delete x.ll
    if (x.rl) delete x.rl[q.i] // now in the list
    if (postsIn(asReq(a.value.req[q.i]), list) >= q.need) tickRow(x, q.i)
  })
const valid = (list) => list.filter(https).length // what is no whole link is no report yet
// each post once (Praeceptor's builds: Codex, 2026-12-26; every row of several reports: Codex 17, 2026-12-28)
const posts = (q) => postsIn(asReq(a.value.req[q.i]), q.links)
// its fields: one more while short, and every one that holds something, past the need too (an import; Codex, 2026-12-27)
// a group's posts (countedAt: each once, within its places), and a twin named by its group and number there
const groupPosts = (q, gi) => {
  const n = q.need / q.per.length
  return countedAt(asReq(a.value.req[q.i]), q.links).filter((j) => Math.floor(j / n) === gi).length
}
const groupTwinNote = (q, j) => {
  const n = q.need / q.per.length
  return `${e.value.plain(q.per[Math.floor((j - 1) / n)] || '')} ${((j - 1) % n) + 1}: This report is already linked. Add a different report.`
}
const twinNote = (q, j) =>
  rowFrom(q) === 'armoury'
    ? `Build ${j}: This build post is already linked. Add a different build post.`
    : `Report ${j}: This report is already linked. Add a different report.`
const buildFields = (q) => Math.max(Math.min(q.links.length + 1, q.need), q.links.findLastIndex((u) => typed(u)) + 1)
// one group's places of a grouped row: its reports so far and one empty field after them, up to its share
const groupOf = (q, gi) => {
  const n = q.need / q.per.length
  const mine = q.links.slice(gi * n, gi * n + n)
  while (mine.length < n) mine.push('')
  const last = mine.findLastIndex(Boolean)
  return mine.slice(0, Math.min(n, last + 2))
}
// Who recommends the member (the last name the row needs ticks it), or who was the proctor.
// opsWith (Warp Harvester): a row's operations, one block each. The list still holds a report once per kill (what the post, the
// count and the next step read), so an operation is a text in it, once, with the place it first stands in and how often it stands.
// Its brothers are kept by its report (sq[row][report]).
// a row's help, once: rows that share it (the three maps) show it on the first
const helpAt = (i) => {
  const h = asReq(a.value.req[i]).help
  return h && a.value.req.findIndex((x) => asReq(x).help === h) === i ? h : ''
}
const opsIn = (list) => {
  const out = []
  for (const v of list) {
    const u = (v || '').trim()
    const o = u && out.find((x) => x.u === u)
    if (o) o.kills++
    else if (u) out.push({ u, kills: 1 })
  }
  return out
}
const opsAt = (q) => {
  return opsIn(q.links).map((o, n) => {
    const at = q.links.findIndex((v) => (v || '').trim() === o.u)
    return { ...o, n: n + 1, at, whole: https(o.u) }
  })
}
// the operations written back: each report as often as its kills (the kills alone meet the row: rOn)
const putOps = (x, q, ops) => {
  const list = ops.flatMap((o) => Array(o.kills).fill(o.u))
  x.ll = { ...x.ll, [q.i]: list }
  if (!list.length) delete x.ll[q.i]
  if (!Object.keys(x.ll).length) delete x.ll
  if (x.rl) delete x.rl[q.i]
  if (x.r) delete x.r[q.i] // an older tick of the row goes with any change of its kills
}
// operation n's report (n past the last: a new one). Emptied, the operation goes; one already there takes its kills
const setOpLink = (q, n, value) =>
  edit((x) => {
    const ops = opsIn(q.links),
      v = value.trim(),
      same = ops.findIndex((o, k) => k !== n && o.u === v)
    if (n >= ops.length) {
      // kills counted from the closed row before their report (wk) go with the report entered next
      const w = (v && x.wk?.[q.i]) || 1
      if (same >= 0) ops[same].kills += w
      else if (v) ops.push({ u: v, kills: w })
      if (v) dropWaiting(x, q.i)
    } else if (!v) ops.splice(n, 1)
    else if (same >= 0) ops[same].kills += ops.splice(n, 1)[0].kills
    else ops[n].u = v
    putOps(x, q, ops)
  })
const dropWaiting = (x, i) => {
  if (x.wk) delete x.wk[i]
  if (x.wk && !Object.keys(x.wk).length) delete x.wk
}
// a mission's kills from its closed row (verify, Warp Harvester; user, 2026-12-23): − and + act on its last operation; + with none,
// or while kills wait for their report, counts kills waiting for it (wk[row]), which the next report entered takes
const stepMission = (q, by) =>
  edit((x) => {
    const ops = opsIn(q.links),
      w = x.wk?.[q.i] || 0
    if (w || (by > 0 && !ops.length)) {
      x.wk = { ...x.wk, [q.i]: w + by }
      if (w + by <= 0) dropWaiting(x, q.i)
    } else if (ops.length) {
      ops.at(-1).kills = Math.max(1, ops.at(-1).kills + by) // its last kill goes only with its report, under Operation details
      putOps(x, q, ops)
    }
  })
const stepKills = (q, n, by) =>
  edit((x) => {
    const ops = opsIn(q.links)
    ops[n].kills = Math.max(1, ops[n].kills + by)
    putOps(x, q, ops)
  })
// opsWith (Warp Harvester, Custis Antiqui, Litany): the branches whose brothers join the operations. Only where the same brothers ran
// every one are they named, in the team field, which the post lists as Team Members (user, 2026-12-23); else the reports suffice.
const crewWant = computed(() => a.value.opsWith || (a.value.req || []).map(asReq).find((x) => x.opsWith)?.opsWith)
const sameCrew = computed(() => isNamed(s.value.team))
const setNames = (q, value) =>
  edit((x) => {
    x.rn = { ...x.rn, [q.i]: value }
    if (!value) delete x.rn[q.i]
    if (!Object.keys(x.rn).length) delete x.rn
    if (q.who && readTeam(value, docket.find).length >= q.who) tickRow(x, q.i)
  })
// the count alone: a link stays whatever the count does (a draft put back after a 409 may hold one past it), and its field with it
const step = (field, by, max) => edit((x) => (x[field] = Math.min(max, Math.max(0, (x[field] || 0) + by))))
// One link per counted entry; a link pasted past the count raises it.
const setCounterLink = (field, i, value) =>
  edit((x) => {
    const o = (x['cl_' + field] ||= {})
    const v = value.trim()
    if (v) o[i] = v
    else delete o[i]
    if (https(v) && i >= (x[field] || 0)) x[field] = i + 1
  })
// the operation a counted link reports (Master of the Warp: a Chaos mission; one for both factions counts too)
const ctrOps = computed(() => (a.value.ctrFoe ? MISSIONS.map((_, m) => m).filter((m) => [a.value.ctrFoe, undefined].includes(FOE[MISSIONS[m][0]])) : []))
const setCounterOp = (field, i, value) =>
  edit((x) => {
    const o = (x['op_' + field] ||= {})
    if (value === '') delete o[i]
    else o[i] = +value
  })
// a field per counted entry and one for the next, and every field that holds something, past the count too
const counterRows = (field, max) => {
  if (byHistory.value) return loose.value
  const last = Math.max(-1, ...slotsOf(s.value['cl_' + field], max))
  return [...Array(Math.max(Math.min((s.value[field] || 0) + 1, max), last + 1))].map((_, i) => i)
}
// tabs (Mechadendrite Expert: a build each): one under another, each folded until opened (user, 2026-12-26)
const tabRows = (ti) => reqs.value.filter((q) => q.tab === ti)
const buildOpen = ref(new Set())
const toggleBuild = (ti) => {
  const o = new Set(buildOpen.value)
  o.has(ti) ? o.delete(ti) : o.add(ti)
  buildOpen.value = o
}
// the build whose head stands over this row: its first row in the order shown
const foldOf = (q) => (a.value.tabs && q.tab != null && tabRows(q.tab).reduce((p, x) => (x.o < p.o ? x : p)).i === q.i ? q.tab : null)
// a long list (Master of the Warp: 60) shows its latest links and the field for the next; Show all the rest
const LINKS_SHOWN = 5
const allLinks = ref(new Set())
const shownRows = (field, max) => {
  const rows = counterRows(field, max)
  return allLinks.value.has(field) ? rows : rows.slice(-LINKS_SHOWN)
}
const toggleLinks = (field) => {
  const on = new Set(allLinks.value)
  on.has(field) ? on.delete(field) : on.add(field)
  allLinks.value = on
}
// a medal is counted from the history once that holds one: neither its count nor its months' posts are changed here (Codex 11, 2026-12-30)
const byHistory = computed(() => MEDAL_CARDS.has(k.value) && hasMedal(docket.record._dm?.h))
// but a post entered here before, which no month has, is shown until it is entered at its month or taken out (Codex 14)
const loose = computed(() => {
  const posts = monthPosts(docket.record._dm?.h)
  return byHistory.value ? slotsOf(s.value.cl_n).filter((i) => !posts.has(s.value.cl_n[i].trim())) : []
})
const linkedCounters = computed(() => (byHistory.value && !loose.value.length ? [] : counters.value.filter((c) => c[3] || c[0] === 'n')))
// a counter alone has nothing to unfold
const folds = computed(() => !a.value.nocheck || linkedCounters.value.length > 0)

// A run is named by its id, not by its place: the server's runs may come in while one is open (another device took one out
// and added another), and a field left afterwards must still go to its own run. An older run without an id goes by its
// place and all it holds, in any key order (the database may hand it back in another), until the first change gives every
// run one (runsSync): moved or changed meanwhile, it is not found, and nothing goes into another run.
const runKey = (run, i) => run.id || `at${i}:${JSON.stringify(run, sorted)}`
const editRun = (key, field, value) =>
  docket.mutate((en) => {
    const A = en.BY[k.value]
    const list = en.runsGet(A)
    const i = list.findIndex((run, j) => runKey(run, j) === key)
    if (i < 0) return // that run is gone (taken out on another device): there is nothing to put it in
    list[i] = { ...list[i], [field]: value }
    en.runsSync(A, list)
    if (!isOpen(key)) return
    // its id now, where it had none; until another opens, its old name too: a 409 brings the run back without the id
    if (!list[i].id) wasOpen.value = key
    openRun.value = en.S(k.value).runs[i].id
  })
// Files the team, the ticked operations and their links, the report link and the note as the next run, then clears them
// for a new one.
function fileRun(en, date) {
  const A = en.BY[k.value]
  const x = en.S(k.value)
  const list = en.runsGet(A)
  list.push({
    t: x.team || '',
    d: date,
    u: typed(x.u) ? x.u.trim() : '',
    m: x.m || {},
    l: x.l || {},
    ...(typed(x.note) ? { note: x.note.trim() } : {}),
    ...(x.sm?.c ? { map: x.sm.c } : {}),
    ...(A.builds && typed(x.cls) ? { cls: x.cls } : {}),
  })
  if (A.builds) delete x.cls // the build's class goes with it: the next build picks its own
  if (x.sm) delete x.sm.c // the run's map goes with it
  delete x.tc // and so do the classes, with the team
  if (x.sm && !Object.keys(x.sm).length) delete x.sm
  // the reports of the kills go with the run (a report once per kill), and so do kills that waited for one (asked about first)
  const kills = Object.fromEntries((A.req || []).flatMap((q, i) => (asReq(q).opsWith && x.ll?.[i]?.some(typed) ? [[i, x.ll[i]]] : [])))
  if (Object.keys(kills).length) {
    list.at(-1).ll = kills
    for (const i of Object.keys(kills)) delete x.ll[i]
    if (!Object.keys(x.ll).length) delete x.ll
  }
  if ((A.req || []).some((q) => asReq(q).opsWith)) delete x.wk
  delete x.m
  delete x.l
  delete x.u
  delete x.note
  delete x.pr // the proctor marks belong to the ticks just filed, and so do the proctors' names
  ;(A.req || []).forEach((row, i) => row.proctor && x.rn && delete x.rn[i])
  if (x.rn && !Object.keys(x.rn).length) delete x.rn
  x.team = ''
  en.runsSync(A, list)
}
// what Save current run takes from the card (fileRun), as far as the card shows it
const filed = computed(() =>
  [
    (a.value.team || (crewWant.value && isNamed(s.value.team))) && 'the team members',
    ops.value.length && 'the ticked operations and their links',
    ((!ops.value.length && !reqs.value.length && !a.value.info) || typed(s.value.u)) && 'the report link',
    (a.value.notes || typed(s.value.note)) && 'the note',
    a.value.siege && s.value.sm?.c && 'the Siege map',
    a.value.board && s.value.tc && 'the classes',
    a.value.builds && typed(s.value.cls) && 'the build class',
    killRows.value.length && 'the kill reports',
  ].filter(Boolean),
)
// runs read as one line each, newest first; the latest few show, and one opens at a time to edit
const RUNS_SHOWN = 4
const openRun = ref(null)
const wasOpen = ref(null)
const isOpen = (key) => !!key && (key === openRun.value || key === wasOpen.value)
const openOnly = (key) => ((openRun.value = key), (wasOpen.value = null))
const allRuns = ref(false)
const shownRuns = computed(() => {
  const list = (runs.value || []).map((run, i) => ({ run, i, key: runKey(run, i) })).reverse()
  if (allRuns.value) return list
  // the open run stays, though newer ones came in meanwhile (another device saved one): what is typed in it stays with it
  const shown = list.slice(0, RUNS_SHOWN)
  const open = list.find((x) => isOpen(x.key))
  return open && !shown.includes(open) ? [...shown, open] : shown
})
function saveRun() {
  docket.mutate((en) => {
    const A = en.BY[k.value]
    const x = en.S(k.value)
    // the run that earned it, which nobody filed (marked earned with nothing filled in, or earned by a role or a backup):
    // it stays run 1, so that the runs count every time and a post's "This is my …" counts on
    if (x.on && !en.runsGet(A).length) en.runsSync(A, [{ t: '', d: x.date || '', u: '', m: {}, l: {} }])
    fileRun(en, en.today())
  })
  openOnly(runs.value.at(-1).id) // just filed: open, to add its link
  historyOpen.value = true // and shown: the history it went into opens, the focus on its first field
  nextTick(() => historyBox.value?.querySelector('.dk-run.open input, .dk-run.open textarea')?.focus())
}
// a run of kills, as its line names it: "11 kills"
const runKills = (run) => {
  const n = Object.values(run.ll).reduce((t, list) => t + (Array.isArray(list) ? list.filter(https).length : 0), 0) // a stored null counts nothing
  return `${n} kill${n === 1 ? '' : 's'}`
}
const historyOpen = ref(false)
const historyBox = ref(null)
// nothing to file (no team, operation, link or note): saved by mistake it would count as one more time earned, so it asks
const emptyRun = computed(() => {
  const x = s.value
  return !hasKills(x) && !isNamed(x.team) && !ms.value.some((i) => x.m?.[i]) && !Object.values(x.l || {}).some(typed) && !typed(x.u) && !typed(x.note)
})
const saveEmpty = () => saveRun()
async function saveAsked() {
  if (!emptyRun.value) return check(saveRun)
  asked.value = saveEmpty
  await nextTick()
  askBox.value?.focus()
}
watch(emptyRun, (empty) => !empty && asked.value === saveEmpty && (asked.value = null))
const removeRun = (key) =>
  docket.mutate((en) => {
    openOnly(null)
    const A = en.BY[k.value]
    const list = en.runsGet(A)
    const i = list.findIndex((run, j) => runKey(run, j) === key)
    if (i < 0) return // gone already
    list.splice(i, 1)
    en.runsSync(A, list)
  })

// a saved run's mentions, shown as names once the roster is there: an open card with a mention in its runs asks for it
const teamNames = (t) =>
  readTeam(t, docket.find)
    // a mention with a note ("<@id> (1st Irae)") is named too; one not on the roster says @member, a bare id nothing
    .map((x) => x.name.replace(/<@!?\d{17,20}>/g, (m) => docket.find(m)?.name ?? '@member'))
    .join(' · ')
watch(
  () => props.open && runs.value?.some((r) => /<@!?\d/.test(r.t || '')),
  (want) => {
    const roster = useRoster()
    if (want && !roster.roster && roster.status !== 'loading') roster.load(useAuth().token)
  },
  { immediate: true },
)
// The roster names the team's companies and those who recommend. It is asked for only where the card names somebody; without it the
// names stand alone. One on its way already is waited for, not asked for again.
// A post waiting for it belongs to the card it was asked on: another press, another class or card in this place, another team or Build
// class picked on it (cls), closing it, leaving the page or another account drops it.
let asking = 0
watch([k, () => s.value.cls, () => props.open, () => useAuth().member?.id], () => asking++)
onBeforeUnmount(() => asking++)
async function write() {
  const mine = ++asking
  const roster = useRoster()
  const names = isNamed(s.value.team) || Object.values(s.value.rn || {}).some(isNamed)
  if (names && roster.status === 'loading')
    await new Promise((done) => {
      const stop = watch(
        () => roster.status,
        (now) => now !== 'loading' && (stop(), done()),
      )
    })
  else if (names && !roster.roster) await roster.load(useAuth().token)
  if (mine !== asking) return
  // the newest proof of a counted card (Xenosbane Sigil's Tour) unfinished: the application names none until it is whole
  const newest = a.value.nlink && docket.engine.newestProof(a.value)
  emit('post', {
    title: (writeLabel.value === 'application' ? 'Application · ' : 'Post · ') + a.value.n,
    hint:
      newest && !newest.u
        ? `${a.value.nlink} #${newest.i + 1} has no whole link yet: the application names no report until it has.`
        : 'Only ticked operations and requirements are listed. You can edit the text here before copying.',
    texts: [docket.engine.app(a.value, docket.find)],
  })
}
const copyRuns = () =>
  emit('post', {
    title: a.value.n + ' · Runs table',
    hint: 'One line per team with its link and members. Edit it here before copying.',
    texts: [docket.engine.runsTable(a.value)],
  })
</script>

<template>
  <article
    :id="'card-' + item.k"
    class="dk-card surface"
    :class="['is-' + status, { 'is-unfolded': open, 'is-inside': inside, 'is-one': oneRow }]"
    :aria-labelledby="id + '-n'"
  >
    <!-- a tracker inside its card has no head: its head row names it, Completed and the star stand by its Write -->
    <span v-if="inside" :id="id + '-n'" class="dk-name dk-vh">{{ name }}</span>
    <div v-if="!inside" class="dk-head" :class="{ 'has-hero': heroBg, 'has-cloth': heroBg && !hero }" :style="heroBg || undefined">
      <span class="dk-medal" aria-hidden="true">
        <img v-if="medal" :src="medal" alt="" loading="lazy" decoding="async" />
        <span v-else>{{ initials }}</span>
      </span>
      <!-- the name opens the card (its ::after covers the whole head); ribbon, tick and state stand under it (kit of 2026-12-23) -->
      <div class="dk-title">
        <button v-if="folds && !tabbed" type="button" class="dk-open" :aria-expanded="open" :aria-controls="id + '-body'" @click="$emit('toggle')">
          <span :id="id + '-n'" class="dk-name">{{ name }}</span>
        </button>
        <div v-else class="dk-open" :tabindex="tabbed ? -1 : undefined">
          <span :id="id + '-n'" class="dk-name">{{ name }}</span>
        </div>
        <div class="dk-end">
          <span v-if="e.RIBG[item.k] && hasRibbon(item)" class="dk-rib"><DocketRibbon :item="item" :dim="status !== 'earned'" /></span>
          <div v-if="item.nocheck" class="dk-count" role="group" :aria-label="`Times earned, ${item.n}`">
            <button v-if="!byHistory" type="button" class="btn-ghost btn-sm" aria-label="One fewer" :disabled="!s.n" @click="step('n', -1, 99)">−</button>
            <span class="dk-count-n" aria-live="polite">{{ s.n || 0 }}</span>
            <button v-if="!byHistory" type="button" class="btn-ghost btn-sm" aria-label="One more" @click="step('n', 1, 99)">+</button>
          </div>
          <!-- nothing where it is not held: "Not held" said only what the card shows anyway (user, 2026-12-28) -->
          <template v-else-if="roleOnly"
            ><span v-if="s.on || passed" class="dk-earn dk-role" title="Your Discord role sets this rank; the Docket reads it on every visit">{{
              s.on ? 'Current' : 'Former'
            }}</span></template
          >
          <label v-else class="dk-earn">
            <input
              ref="earnBox"
              type="checkbox"
              data-at="earned"
              :checked="!!s.on"
              :aria-label="`${item.n} ${item.track === 3 ? 'held' : item.of ? 'completed' : 'earned'}`"
              @change="setOn"
            />
            <!-- a tracker (a team's report, user 2026-12-22) is completed, not earned: it is no accolade of its own -->
            <span aria-hidden="true"
              >{{ item.track === 3 ? 'Held' : item.of ? 'Completed' : 'Earned'
              }}<span v-if="status === 'earned' && s.n > 1 && !item.nocheck" class="dk-times"> ×{{ s.n }}</span></span
            >
          </label>
          <!-- where the bars stand beside it, the counts they draw are read from here (the bars are hidden from screen readers) -->
          <span v-if="pill || verified" class="dk-state" :class="{ 'dk-vh': meters.length && !verified }"
            ><span v-if="verified" class="dk-verified" title="Your Discord roles hold this">Verified</span>{{ pill }}</span
          >
        </div>
      </div>
      <!-- one bar for each kind of goal: Operations and Requirements apart, as counted, no new weighting (one in all on a card with hero) -->
      <div class="dk-prog" aria-hidden="true">
        <div v-for="c in meters" :key="c.l" class="dk-mt">
          <span class="dk-mt-l">{{ c.l }}</span>
          <span class="dk-mt-n"
            ><b>{{ c.n }}</b> / {{ c.of }}</span
          >
          <div class="dk-segs" :class="{ solid: c.of > 20 }">
            <span v-for="j in Math.min(c.of, 20)" :key="j" :class="{ on: j <= (c.n * Math.min(c.of, 20)) / c.of }"></span>
          </div>
        </div>
      </div>
      <!-- star and chevron, behind a rule -->
      <button
        v-if="!item.nocheck && !item.plain"
        type="button"
        class="dk-pin"
        :class="{ on: s.pin }"
        :aria-pressed="!!s.pin"
        :aria-label="`Track ${item.n} in What's next`"
        :title="s.pin ? 'Tracked in What’s next' : 'Track in What’s next'"
        @click="edit((x) => (x.pin ? delete x.pin : (x.pin = true)))"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
        </svg>
      </button>
      <span v-if="folds && !tabbed" class="dk-chev" aria-hidden="true"></span>
    </div>

    <div v-if="asked" ref="askBox" class="dk-ask" role="group" tabindex="-1" :aria-labelledby="id + '-ask'">
      <!-- a card that files only the date asks to confirm the completion itself, not about what is not filled in -->
      <p v-if="asked === saveEmpty && dateOnly" :id="id + '-ask'">
        <b>Record another completion?</b> It is saved with today's date and counts as one more time earned.
      </p>
      <p v-else-if="asked === saveEmpty" :id="id + '-ask'">
        <b>Nothing is filled in for this run.</b> Saved, it counts as one more time earned. Save an empty run anyway (to add an earlier run)?
      </p>
      <p v-else :id="id + '-ask'"><b>Did you forget something?</b> This is still open:</p>
      <dl v-if="asked === saveRun" class="dk-ask-sum">
        <template v-if="ops.length">
          <dt>Operations</dt>
          <dd>{{ opsDone(s) }} / {{ need }}</dd>
          <dt>Reports</dt>
          <dd>{{ reported }}</dd>
        </template>
        <template v-if="a.team">
          <dt>Team</dt>
          <dd>{{ isNamed(s.team) ? s.team : 'none' }}</dd>
        </template>
      </dl>
      <ul v-if="asked !== saveEmpty">
        <li v-for="(x, i) in missing" :key="i">{{ x }}</li>
      </ul>
      <div class="dk-actions">
        <button type="button" class="btn-drake btn-sm" @click="answer(false)">Go back</button>
        <button type="button" class="btn-ghost btn-sm" @click="answer(true)">
          {{ asked === earn ? 'Mark as earned anyway' : asked === saveEmpty && dateOnly ? 'Record it' : 'Save anyway' }}
        </button>
      </div>
    </div>

    <div v-if="item.nocheck && folds && open" :id="id + '-body'" class="dk-body" :class="{ 'is-shell': shell }">
      <!-- a counted card in the new design: its banner, the requirements text unfolding under it (Codex, 2026-12-25) -->
      <!-- the banner holds only Read lore and the Discord link (user, 2026-12-25) -->
      <DetailHero v-if="shell" :item="item" :req-link="reqLink || ''" :uid="id" />
      <!-- a line of the card's own between its banner and its checks (the companies' own title requirements; user, 2026-12-28) -->
      <p v-if="shell && item.hero.intro" class="dt-intro">
        <svg aria-hidden="true"><use :href="sprite + '#info'" /></svg><span><DocketText :text="item.hero.intro" marks :links="false" /></span>
      </p>
      <!-- the post's words in the card (Xenosbane, Kill-Marine; user, 2026-12-25), as a curated card's -->
      <DetailPanel v-if="curated" :id="id + '-dnotes'" class="dt-p-notes" icon="shield" title="Requirements">
        <DetailNotes :lead="item.hero.lead" :notes="openNotes(item.hero.notes)" />
      </DetailPanel>
      <DetailVerify v-if="curated" :lines="foldedLines(item.hero.notes)" :uid="id" />
      <DetailPanel v-else-if="shell && hasText" :id="id + '-dtext'" class="dt-p-text" icon="book" :title="reqLabel" :fold="!textOpen">
        <DocketSourcePost :text="reqText" :fallback="SUMMARY[item.k]" :href="reqLink || undefined" :self="item.k" class="dk-src" />
      </DetailPanel>
      <div v-if="!shell && (reqLink || hasText)" class="dk-tabs">
        <div class="dk-tabs-end">
          <button v-if="hasText" type="button" class="dk-req-btn" :aria-expanded="reqOpen" :aria-controls="id + '-req'" @click="reqOpen = !reqOpen">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 5.5c3-1.4 6.2-1.4 9.5.6 3.3-2 6.5-2 9.5-.6v13c-3-1.4-6.2-1.4-9.5.6-3.3-2-6.5-2-9.5-.6zM12 6.1v13" />
            </svg>
            {{ reqLabel }}<span class="dk-caret" aria-hidden="true"></span>
          </button>
          <a v-if="reqLink" class="dk-full" :href="reqLink" target="_blank" rel="noopener">
            <svg class="dk-discord" viewBox="0 0 24 24" aria-hidden="true"><path :d="DISCORD_ICON" /></svg>
            Full requirements text on Discord
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="OUT_ICON" /></svg>
          </a>
        </div>
      </div>
      <div v-if="!shell && hasText && reqOpen" :id="id + '-req'" class="dk-req-panel">
        <DocketSourcePost :text="reqText" :fallback="SUMMARY[item.k]" :href="reqLink || undefined" :self="item.k" class="dk-src" />
      </div>
      <details v-for="[field, label, max, , from] in linkedCounters" :key="field" class="dk-panel dk-ctr-links" data-by-place>
        <summary class="dk-panel-bar">
          <svg class="dk-panel-ico" viewBox="0 0 24 24" aria-hidden="true"><path :d="LINK_ICON" /></svg
          ><span class="dk-panel-t">{{ field === 'n' ? item.nlink || 'Granted post' : label }} links</span>
        </summary>
        <p v-if="REPORTS[from]" class="dk-from">
          From <a :href="REPORTS[from][2]" target="_blank" rel="noopener">{{ REPORTS[from][0] }} ↗</a>
        </p>
        <p v-if="byHistory" class="dk-from">In no month of your medal history. Enter it at its month there, or empty it here.</p>
        <component :is="item.ctrFoe ? 'div' : 'label'" v-for="i in shownRows(field, max)" :key="i" class="dk-field">
          <span>{{ field === 'n' ? item.nlink || 'Granted post' : label }} #{{ i + 1 }}</span>
          <span :class="{ 'dk-ctr-op': item.ctrFoe }">
            <select
              v-if="item.ctrFoe"
              class="field-forge"
              :aria-label="`${label} #${i + 1}: operation`"
              :value="s['op_' + field]?.[i] ?? ''"
              @change="setCounterOp(field, i, $event.target.value)"
            >
              <option value="">Operation…</option>
              <option v-for="m in ctrOps" :key="m" :value="m">{{ MISSIONS[m][0] }}</option>
            </select>
            <DocketUrl
              :value="s['cl_' + field]?.[i] || ''"
              placeholder="Discord message link"
              :aria-label="item.ctrFoe ? `${label} #${i + 1}: report link` : undefined"
              @change="setCounterLink(field, i, $event)"
            />
            <small v-if="elsewhere(from, s['cl_' + field]?.[i])" class="dk-from-warn">Not in {{ REPORTS[from][0] }}</small>
          </span>
        </component>
        <button v-if="counterRows(field, max).length > LINKS_SHOWN" type="button" class="dk-run-more" @click="toggleLinks(field)">
          {{ allLinks.has(field) ? `Show the latest ${LINKS_SHOWN}` : `Show all ${counterRows(field, max).length}` }}
        </button>
      </details>
      <!-- a counted card writes no post, unless it has one to apply with (write: Xenosbane Sigil) -->
      <div v-if="item.write" class="dk-bar">
        <button type="button" class="btn-ember btn-md" aria-haspopup="dialog" @click="write">Write {{ writeLabel }}</button>
      </div>
    </div>

    <div v-else-if="open && folds" :id="id + '-body'" class="dk-body" :class="{ 'is-shell': shell }">
      <!-- the detail view's banner; the requirements text unfolds under it -->
      <!-- the banner holds only Read lore and the Discord link (user, 2026-12-25): the post's text stands in the card -->
      <DetailHero v-if="shell" :item="item" :req-link="reqLink || ''" :uid="id" />
      <!-- a line of the card's own between its banner and its checks (the companies' own title requirements; user, 2026-12-28) -->
      <p v-if="shell && item.hero.intro" class="dt-intro">
        <svg aria-hidden="true"><use :href="sprite + '#info'" /></svg><span><DocketText :text="item.hero.intro" marks :links="false" /></span>
      </p>
      <!-- the card's bar: Irae Draconis (Numquam Amicus) itself or its classes as two tabs, the classes' row only in the
           second; at its end the requirements text, folded, and the whole post on Discord (the card only tracks) -->
      <div v-if="!item.verify && !inside && (family || coTabs || (!shell && (hasText || reqLink)))" class="dk-tabs">
        <div v-if="coTabs" class="dk-family" role="group" :aria-label="item.n + ' by company'">
          <button
            v-for="[n, label] in coTabs"
            :key="n"
            type="button"
            class="dk-tab"
            :class="{ on: n === coShown }"
            :aria-pressed="n === coShown"
            :data-co-tab="n"
            @click="coPicked = n"
          >
            {{ label }}
          </button>
        </div>
        <p v-if="coTabs && coShown !== coCounts" class="dk-co-note">
          These do not count for you: the {{ coTabs.find(([n]) => n === coCounts)[1] }} requirements do.
        </p>
        <div v-if="family" class="dk-family" role="group" :aria-label="family[0].n">
          <button
            v-for="[label, on, key] in familyTabs"
            :key="label"
            type="button"
            class="dk-tab"
            :class="{ on }"
            :aria-pressed="on"
            @click="on || $emit('swap', key)"
          >
            {{ label }}
          </button>
        </div>
        <div v-if="!shell" class="dk-tabs-end">
          <button
            v-if="hasText && !textOpen"
            type="button"
            class="dk-req-btn"
            :aria-expanded="reqOpen"
            :aria-controls="id + '-req'"
            @click="reqOpen = !reqOpen"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2.5 5.5c3-1.4 6.2-1.4 9.5.6 3.3-2 6.5-2 9.5-.6v13c-3-1.4-6.2-1.4-9.5.6-3.3-2-6.5-2-9.5-.6zM12 6.1v13" />
            </svg>
            {{ reqLabel }}<span class="dk-caret" aria-hidden="true"></span>
          </button>
          <!-- spelt out, as a drake text link beside Requirements: the whole post is one click away on every card (user, 2026-12-20) -->
          <a v-if="reqLink" class="dk-full" :href="reqLink" target="_blank" rel="noopener">
            <svg class="dk-discord" viewBox="0 0 24 24" aria-hidden="true"><path :d="DISCORD_ICON" /></svg>
            {{ item.plain ? 'Discord post' : 'Full requirements text on Discord' }}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="OUT_ICON" /></svg>
          </a>
        </div>
      </div>
      <div v-if="!shell && !item.verify && !inside && hasText && (reqOpen || textOpen)" :id="id + '-req'" class="dk-req-panel">
        <DocketSourcePost :text="reqText" :fallback="SUMMARY[item.k]" :href="reqLink || undefined" :self="item.k" class="dk-src" />
      </div>

      <p v-if="sup" class="dk-tag">Superseded by {{ sup.n }}: the higher accolade replaces this one.</p>
      <p v-if="passed" class="dk-tag">Former: you hold {{ passed.n }}, which comes after it.</p>
      <p v-if="item.legacy" class="dk-tag">Legacy: no longer awarded. What you record here stays.</p>
      <p v-if="expires" class="dk-tag warn">Expires no earlier than {{ expires }} (60 days, or 2 weeks after the next major patch, whichever is later)</p>

      <Teleport defer :to="ctrSlot" :disabled="!shell || !ctrSlot">
        <section v-if="counters.length" class="dk-sec">
          <h3 class="dk-sec-title"><span class="stud" aria-hidden="true"></span>Counters</h3>
          <div class="dk-counters">
            <div v-for="[field, label, max] in counters" :key="field" class="dk-count" role="group" :aria-label="label">
              <span class="dk-count-label">{{ label }}</span>
              <button type="button" class="btn-ghost btn-sm" aria-label="One fewer" :disabled="!s[field]" @click="step(field, -1, max)">−</button>
              <span class="dk-count-n" aria-live="polite">{{ s[field] || 0 }}</span>
              <button type="button" class="btn-ghost btn-sm" aria-label="One more" :data-at="'c-' + field" @click="step(field, 1, max)">+</button>
            </div>
          </div>
          <details v-for="[field, label, max, , from] in linkedCounters" :key="field" class="dk-panel dk-ctr-links" data-by-place>
            <summary class="dk-panel-bar">
              <svg class="dk-panel-ico" viewBox="0 0 24 24" aria-hidden="true"><path :d="LINK_ICON" /></svg
              ><span class="dk-panel-t">{{ field === 'n' ? item.nlink || 'Granted post' : label }} links</span>
            </summary>
            <p v-if="REPORTS[from]" class="dk-from">
              From <a :href="REPORTS[from][2]" target="_blank" rel="noopener">{{ REPORTS[from][0] }} ↗</a>
            </p>
            <component :is="item.ctrFoe ? 'div' : 'label'" v-for="i in shownRows(field, max)" :key="i" class="dk-field">
              <span>{{ field === 'n' ? item.nlink || 'Granted post' : label }} #{{ i + 1 }}</span>
              <span :class="{ 'dk-ctr-op': item.ctrFoe }">
                <select
                  v-if="item.ctrFoe"
                  class="field-forge"
                  :aria-label="`${label} #${i + 1}: operation`"
                  :value="s['op_' + field]?.[i] ?? ''"
                  @change="setCounterOp(field, i, $event.target.value)"
                >
                  <option value="">Operation…</option>
                  <option v-for="m in ctrOps" :key="m" :value="m">{{ MISSIONS[m][0] }}</option>
                </select>
                <DocketUrl
                  :value="s['cl_' + field]?.[i] || ''"
                  placeholder="Discord message link"
                  :aria-label="item.ctrFoe ? `${label} #${i + 1}: report link` : undefined"
                  @change="setCounterLink(field, i, $event)"
                />
                <small v-if="elsewhere(from, s['cl_' + field]?.[i])" class="dk-from-warn">Not in {{ REPORTS[from][0] }}</small>
              </span>
            </component>
            <button v-if="counterRows(field, max).length > LINKS_SHOWN" type="button" class="dk-run-more" @click="toggleLinks(field)">
              {{ allLinks.has(field) ? `Show the latest ${LINKS_SHOWN}` : `Show all ${counterRows(field, max).length}` }}
            </button>
          </details>
        </section>
      </Teleport>

      <p v-if="granted && !item.legacy" class="dk-tag ok">
        {{
          dateOnly
            ? 'Granted. You can record additional completions in your run history.'
            : runs
              ? 'Granted. Done it again? Fill in the next run here, then press Save current run.'
              : 'Granted. Nothing left to fill in: the requirements only matter for the application.'
        }}
      </p>

      <!-- a deed done with one class throughout, as the class Irae are: each class keeps its own operations, the post names it -->
      <div v-if="clsRow.length" class="dk-cls">
        <h3 :id="id + '-cls'" class="dk-sec-title"><span class="stud" aria-hidden="true"></span>Class</h3>
        <div class="dk-cls-row" role="radiogroup" :aria-labelledby="id + '-cls'">
          <button v-for="{ c, on, n, pick } in clsRow" :key="c" type="button" role="radio" class="dk-cls-btn" :class="{ on }" :aria-checked="on" @click="pick">
            <DocketText v-if="c" :text="`{zclass${c.toLowerCase()}}`" />{{ c || 'Mixed classes' }}
            <span v-if="n" class="dk-cls-n">{{ n }}</span>
          </button>
        </div>
        <p v-if="family" class="dk-hint">
          One class throughout: each keeps its own record and post. Other accolades ask for them; they don't count in your totals.
        </p>
      </div>

      <!-- the team, where no checks stand to carry it in their head (the shell names it under Current run) -->
      <div v-if="item.team && !hasChecks && !shell" class="dk-field" data-at="team">
        <h3 class="dk-sec-title"><span class="stud" aria-hidden="true"></span>Team members</h3>
        <DocketTeam :value="s.team" :max="item.teamMax" :ask="teamAsk(undefined)" @change="setField('team', $event)" />
      </div>
      <DocketMaps
        v-if="item.siege && (!hasChecks || (shell && !panels.length))"
        class="dk-run-maps"
        :value="s.sm?.c"
        :label="item.n"
        at="sm-c"
        @pick="pickMap('c', $event)"
      />
      <DocketClasses
        v-if="item.board && (!hasChecks || (shell && !panels.length))"
        class="dk-run-maps"
        :team="s.team"
        :value="s.tc"
        :find="docket.find"
        @pick="pickPlayed"
      />

      <section v-if="(item.req || []).some((x) => x.mb)" class="dk-sec" data-at="mb">
        <h3 class="dk-sec-title"><span class="stud" aria-hidden="true"></span>Brothers helped</h3>
        <DocketBrothers :k="item.k" />
      </section>

      <p v-if="prevRank && !rankPath?.prev.length" class="dk-prev">
        Previous rank: <strong>{{ prevRank[1] }}</strong>
      </p>

      <!-- what to tick: the current run on a card that keeps runs, else the progress; folded once the card is granted,
           unless another run is under way (mock of 2026-12-20) -->
      <!-- a card drawn as a detail view (verify; Warp Harvester first, user 2026-12-23): its own layout, the same fields -->
      <DocketDetail
        v-if="item.verify"
        :item="item"
        :rows="reqs"
        :ops-at="opsAt"
        :write-label="writeLabel"
        :write-hint="writeHint"
        :hint-link="hintLink"
        :req-link="reqLink || ''"
        :crew="crewWant || null"
        :same-crew="sameCrew"
        :runs="!!runs"
        :uid="id"
        :from="opsFrom"
        @step="stepMission"
        @link="setOpLink"
        @kills="stepKills"
        @write="write"
        @save="saveAsked"
        @team="setField('team', $event)"
        @since="setRankDate"
        @oplink="(i, v) => setLink('l', 'm', i, v)"
      />
      <template v-else-if="hasChecks">
        <!-- the shell: the Requirements in the guild post's words, as the detail views show them -->
        <DetailReqs
          v-if="shellReqs || (shell && item.hero.reqLines?.length)"
          :rows="reqs.filter((q) => q.sec).sort((p, q) => p.o - q.o)"
          :texts="item.hero.reqs"
          :lines="item.hero.reqLines"
          :uid="id"
          @since="setRankDate"
        >
          <!-- a Requirements row of links (Mechadendrite Praeceptor's builds): its fields under it, as in the checks -->
          <template #fields="{ q }">
            <details v-if="q.need && !q.fixed" class="dk-links dk-req-links" :open="posts(q) < q.need || undefined">
              <summary>
                {{ asReq(item.req[q.i]).reports || { ew: 'Eternal War reports', armoury: 'Builds' }[rowFrom(q)] || 'Reports' }}
                <span class="dk-sec-n" :class="{ full: posts(q) >= q.need }">{{ posts(q) }} / {{ q.need }}</span>
              </summary>
              <p v-if="rowFrom(q)" class="dk-from">
                From <a :href="REPORTS[rowFrom(q)][2]" target="_blank" rel="noopener">{{ REPORTS[rowFrom(q)][0] }} ↗</a>
              </p>
              <div class="dk-row-links" data-by-place>
                <DocketUrl
                  v-for="j in buildFields(q)"
                  :key="j"
                  :value="q.links[j - 1] || ''"
                  :placeholder="`${rowFrom(q) === 'armoury' ? 'Build' : 'Report'} ${j}: Discord message link`"
                  :aria-label="`${q.label}: ${rowFrom(q) === 'armoury' ? 'build' : 'report'} ${j}`"
                  :data-at="`ll-${q.i}-${j - 1}`"
                  :aria-describedby="twinsOf(q.links).includes(j - 1) ? `${id}-twin-${q.i}-${j}` : undefined"
                  @change="setRowLink(q, j - 1, $event)"
                />
                <p v-for="j in twinsOf(q.links).map((t) => t + 1)" :id="`${id}-twin-${q.i}-${j}`" :key="'t' + j" class="dk-from dk-twin-note">
                  {{ twinNote(q, j) }}
                </p>
              </div>
            </details>
          </template>
        </DetailReqs>
        <component
          :is="checksFold ? 'details' : 'section'"
          v-for="([ptitle, parts, pcount], pn) in panels"
          :key="pn"
          class="dk-checks"
          :class="{ 'dk-panel': checksFold }"
          :aria-labelledby="checksFold ? undefined : id + '-checks' + (pn || '')"
        >
          <summary v-if="checksFold" class="dk-panel-bar">
            <svg class="dk-panel-ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6.5l1.8 1.8L9 5M4 12.5l1.8 1.8L9 11M4 18.5l1.8 1.8L9 17M12 7h8M12 13h8M12 19h8" />
            </svg>
            <span class="dk-panel-t">{{ ptitle || checksTitle }}</span>
          </summary>
          <div class="dk-checks-head">
            <h3 v-if="!checksFold" :id="id + '-checks' + (pn || '')" class="dk-run-title" :class="{ 'dk-vh': checksTitle === 'Progress' && !shell }">
              <svg v-if="shell" class="dk-shell-ico" aria-hidden="true"><use :href="sprite + (ptitle === 'Requirements' ? '#shield' : '#target')" /></svg>
              <span v-else class="dk-diamond" aria-hidden="true"></span>{{ ptitle || checksTitle }}
              <span v-if="pcount" class="dk-sec-n">{{ pcount }}</span>
            </h3>
            <!-- before the checks, where it is not overlooked -->
            <!-- the shell names them under Current run, as the Apothecarion its brothers (user, 2026-12-24) -->
            <div v-if="item.team && !shell && pn === panels.length - 1" class="dk-crew-field" data-at="team">
              <svg class="dk-team-ico" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M12 12a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zm-6.5.6a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zm13 0a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM12 13.4c-3 0-5.6 1.6-5.6 3.8V19h11.2v-1.8c0-2.2-2.6-3.8-5.6-3.8zm-6.9.6C2.6 14.1 1 15.3 1 16.8V19h3.9v-1.8c0-1.2.4-2.3 1.2-3.2zm13.8 0c.8.9 1.2 2 1.2 3.2V19H23v-2.2c0-1.5-1.6-2.7-4.1-2.8z"
                />
              </svg>
              <DocketTeam :value="s.team" :max="item.teamMax" :ask="teamAsk('Add team members')" @change="setField('team', $event)" />
            </div>
            <!-- opsWith: the brothers who joined the operations, named only where the same ran them all (user, 2026-12-23) -->
            <div v-if="crewWant && !shell" class="dk-same">
              <div class="dk-crew-field" data-at="team">
                <DocketTeam
                  :value="s.team"
                  :label="`${item.n}: team members`"
                  :ask="teamAsk('Add team members')"
                  :max="crewWant.length"
                  @change="setField('team', $event)"
                />
              </div>
            </div>
          </div>
          <DetailNotes v-if="shell && item.hero.lead" :lead="item.hero.lead" :lead-lines="item.hero.leadLines" />
          <!-- a Siege card's run: on Fortress or Hive (user, 2026-12-22), filed with it; under the post's lead -->
          <DocketMaps
            v-if="item.siege && pn === panels.length - 1"
            class="dk-run-maps"
            :value="s.sm?.c"
            :label="item.n"
            at="sm-c"
            @pick="pickMap('c', $event)"
          />
          <!-- a report that names each member's class (Ardens, Cineres): you and the team -->
          <DocketClasses
            v-if="item.board && pn === panels.length - 1"
            class="dk-run-maps"
            :team="s.team"
            :value="s.tc"
            :find="docket.find"
            @pick="pickPlayed"
          />
          <div v-if="shellCtrs && pn === panels.length - 1" :ref="(el) => (ctrSlot = el)" class="dk-shell-ctrs"></div>
          <div v-if="ops.length || reqs.length" class="dk-route">
            <!-- in the application's order (user, 2026-12-22): Requirements, then the Gameplay Requirements with the operations first -->
            <template v-for="part in parts" :key="part">
              <h4 v-if="part === 'ops' && routeParts[0] === 'req' && !shell" class="dk-req-h dk-game-h">
                Gameplay Requirements <span class="dk-sec-n">{{ gameDone }} / {{ gameAll }}</span>
              </h4>
              <section v-if="part === 'ops'" class="dk-sec dk-st-ops">
                <div class="dk-ops-head">
                  <span class="dk-node" :class="{ done: opsDone(s) >= need, now: nowAt === 'ops' }" aria-hidden="true"></span>
                  <h4 class="dk-ops-t">{{ item.trial || 'Operations' }}</h4>
                  <span class="dk-ops-n"
                    ><span class="dk-sec-n">{{ opsDone(s) }} / {{ need }}</span> completed<template v-if="reported">
                      · <span class="dk-ops-rep">{{ reported }} {{ reported === 1 ? 'report' : 'reports' }}</span></template
                    ><template v-for="q in foeHead" :key="q.i">
                      ·
                      <span class="dk-op-grp dk-op-foe" :class="{ on: q.on }" tabindex="-1" :data-at="'r-' + q.i"
                        ><DocketText :text="`{${q.foe}} ${q.foe}`" /> <span class="dk-sec-n">{{ q.count }}</span></span
                      ></template
                    ></span
                  >
                </div>
                <!-- one segment for each operation the card needs (a plain bar past twenty) -->
                <div class="dk-segs" :class="{ solid: need > 20 }" aria-hidden="true">
                  <span v-for="j in Math.min(need, 20)" :key="j" :class="{ on: j <= Math.min(opsDone(s), need) * (Math.min(need, 20) / need) }"></span>
                </div>
                <!-- what every operation must meet (mhd), as a block heading over the rows, like a requirement block's -->
                <!-- the operations' short line, unless the post's lead says it over them (Storm Proven; a trial keeps its heading) -->
                <p v-if="item.mhd && !(shell && item.hero.lead && !item.trial)" class="dk-blk-hd dk-ops-hd" :class="{ 'is-quote': item.trial }">
                  <DocketText :text="item.mhd" marks />
                </p>
                <template v-for="g in opGroups" :key="g.q ? g.q.i : 'all'">
                  <!-- the foe row as the heading of its operations; jumps to the row land here -->
                  <p v-if="g.q" class="dk-op-grp" :class="{ on: g.q.on }" tabindex="-1" :data-at="'r-' + g.q.i">
                    <DocketText :text="g.q.text" /> <span class="dk-sec-n">{{ g.q.count }}</span>
                  </p>
                  <!-- the operations of both enemies after the foe rows' (Mechadendrite Praeceptor's ninth), under no enemy's heading (user, 2026-12-26) -->
                  <p v-else-if="opGroups.length > 1" class="dk-op-grp"><DocketText text="{Chaos}{Tyranid} Mixed operations" /></p>
                  <div class="dk-ops">
                    <div v-for="o in g.ops" :key="o.i" class="dk-row" :class="{ on: o.on }">
                      <!-- in the new design its report alone ticks it (user, 2026-12-24): the box shows it and takes no click -->
                      <button
                        type="button"
                        class="dk-tick"
                        :aria-pressed="o.on"
                        :aria-label="o.label"
                        :disabled="o.full"
                        :aria-disabled="byLink || undefined"
                        :title="
                          o.full
                            ? byLink
                              ? 'Enough of these: remove another report first'
                              : 'Enough of these ticked: untick one first'
                            : byLink
                              ? 'Ticks itself from its report link'
                              : undefined
                        "
                        :data-at="'m-' + o.i"
                        @click="byLink || tick('m', o.i)"
                      >
                        <span class="dk-box" aria-hidden="true"></span>
                        <span><DocketText :text="o.text" /></span>
                      </button>
                      <!-- in the row, not under it: the row keeps its height, and so does its neighbour across -->
                      <button
                        v-if="o.proctor !== null"
                        type="button"
                        class="dk-proctor"
                        :class="{ on: o.proctor }"
                        :aria-pressed="o.proctor"
                        :aria-label="`${o.label}: witnessed by a proctor`"
                        title="Witnessed by a proctor"
                        :data-at="'pr-' + o.i"
                        @click="tick('pr', o.i)"
                      >
                        <span class="dk-proctor-box" aria-hidden="true">{{ o.proctor ? '✓' : '' }}</span> Proctor
                      </button>
                      <DocketRowLink
                        :value="o.link"
                        :label="o.label"
                        :from="opsFrom"
                        :full="byLink && o.full"
                        :data-at="'l-' + o.i"
                        @change="setLink('l', 'm', o.i, $event)"
                      />
                      <span v-if="o.twin" class="dk-auto waits dk-twin">Same report as {{ o.twin }}: replace or remove it on one</span>
                      <span v-else-if="byLink && o.full && https(o.link)" class="dk-auto waits dk-twin"
                        >Not counted: enough of these already, remove another's report first</span
                      >
                    </div>
                  </div>
                </template>
                <!-- reports kept from before operations proved the foe rows: each goes to its operation only by hand -->
                <div v-if="earlier.length" class="dk-earlier">
                  <p class="dk-blk-hd">Earlier reports: pick the operation each reports, then Give</p>
                  <div v-for="q in earlier" :key="q.key" class="dk-row" :data-by-place="q.at === 'll' || null">
                    <span class="dk-earlier-name">{{ q.label }}</span>
                    <DocketRowLink :value="q.u" :label="q.label" @change="setEarlier(q, $event)" />
                    <span v-if="q.dup" class="dk-auto">Also the report of {{ q.dup }}</span>
                    <template v-else-if="q.to.length">
                      <select
                        class="field-forge dk-give"
                        :aria-label="`${q.label}: the operation it reports`"
                        :value="chosen[q.pick] ?? ''"
                        @change="chosen[q.pick] = $event.target.value"
                      >
                        <option value="" disabled>Operation…</option>
                        <option v-for="m in q.to" :key="m" :value="m">{{ MISSIONS[m][0] }}</option>
                      </select>
                      <button type="button" class="btn-ghost btn-sm" :disabled="pickOf(q) === null" @click="giveEarlier(q, pickOf(q))">Give</button>
                    </template>
                    <span v-else-if="q.whole" class="dk-auto">No {{ q.foe }} operation free: untick one first</span>
                  </div>
                </div>
                <!-- what the operations still lack, under them -->
                <p class="dk-attach" :class="{ waits: noReport.length }">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="LINK_ICON" /></svg>
                  <template v-if="noReport.length">{{ listOf(noReport) }} {{ noReport.length === 1 ? 'has' : 'have' }} no report link.</template>
                  <template v-else>Attach each operation's report with + Report link.</template>
                </p>
              </section>
              <section v-else class="dk-sec dk-st-reqs">
                <template v-if="part === routeParts.find((p) => p !== 'ops') && !pcount && !inside">
                  <div class="dk-ops-head dk-ful">
                    <h4 class="dk-ops-t">Fulfilled</h4>
                    <span class="dk-ops-n"
                      ><span class="dk-sec-n">{{ r.rCnt(item) }} / {{ r.rAll(item) }}</span> requirements</span
                    >
                  </div>
                  <div class="dk-segs dk-ful-segs" :class="{ solid: r.rAll(item) > 20 }" aria-hidden="true">
                    <span
                      v-for="j in Math.min(r.rAll(item), 20)"
                      :key="j"
                      :class="{ on: j <= (r.rCnt(item) * Math.min(r.rAll(item), 20)) / r.rAll(item) }"
                    ></span>
                  </div>
                </template>
                <template v-for="[title, blocks] in groupsOf(part)" :key="title">
                  <h4 v-if="title" class="dk-req-h">
                    <button
                      v-if="foldable.has(title) && metAll(blocks)"
                      type="button"
                      class="dk-req-fold"
                      :aria-expanded="!folded(title, blocks)"
                      :data-fold="title"
                      @click="toggleFold(title)"
                    >
                      {{ title }}
                      <span class="dk-sec-n full">{{ done(blocks.flatMap((x) => x.rows)) }} / {{ blocks.flatMap((x) => x.rows).length }}</span
                      ><span class="dk-req-met">All met</span><span class="dk-caret" aria-hidden="true"></span>
                    </button>
                    <template v-else>
                      {{ title }}
                      <span class="dk-sec-n">{{ done(blocks.flatMap((x) => x.rows)) }} / {{ blocks.flatMap((x) => x.rows).length }}</span>
                    </template>
                  </h4>
                  <div
                    v-for="blk in blocks"
                    :key="blk.rows[0].i"
                    :class="blk.hd ? 'dk-blk' : 'dk-solo'"
                    :data-group="title || undefined"
                    :hidden="folded(title, blocks)"
                  >
                    <!-- a build (Mechadendrite Expert): its head folds its rows, met once all of them are (user, 2026-12-26) -->
                    <div v-if="foldOf(blk.rows[0]) != null" class="dk-trk dk-build-fold" :class="{ open: buildOpen.has(blk.rows[0].tab) }">
                      <button
                        type="button"
                        class="dk-trk-head"
                        :aria-expanded="buildOpen.has(blk.rows[0].tab)"
                        :data-tab-btn="blk.rows[0].tab"
                        @click="toggleBuild(blk.rows[0].tab)"
                      >
                        <span
                          class="dk-node"
                          :class="{
                            done: done(tabRows(blk.rows[0].tab)) === tabRows(blk.rows[0].tab).length,
                            now: tabRows(blk.rows[0].tab).some((q) => q.i === nowAt),
                          }"
                          aria-hidden="true"
                        ></span>
                        <span class="dk-trk-name">{{ item.tabs[blk.rows[0].tab] }}</span>
                        <span class="dk-sec-n" :class="{ full: done(tabRows(blk.rows[0].tab)) === tabRows(blk.rows[0].tab).length }"
                          >{{ done(tabRows(blk.rows[0].tab)) }} / {{ tabRows(blk.rows[0].tab).length }}</span
                        >
                        <span class="dk-trk-act" aria-hidden="true">{{ buildOpen.has(blk.rows[0].tab) ? 'Hide' : 'Open' }}</span><span
                          class="dk-caret"
                          aria-hidden="true"
                        ></span>
                      </button>
                    </div>
                    <p
                      v-if="blk.hd"
                      class="dk-blk-hd"
                      :class="{ 'is-lead': !!heroHd[blk.rows[0].i], 'is-stage': !heroHd[blk.rows[0].i] && !!(blk.rows[0].calc || blk.rows[0].hdLines.length) }"
                    >
                      <DocketText :text="blk.hd" marks />
                      <span class="dk-blk-aside">
                        <span class="dk-sec-n" :class="{ full: done(blk.rows) === blk.rows.length }">{{ done(blk.rows) }} / {{ blk.rows.length }}</span>
                        <span v-if="blk.rows[0].calc" class="dk-calc" :class="{ out: calcOf(blk).out }">{{ calcOf(blk).text }}</span>
                      </span>
                    </p>
                    <ul v-if="blk.hd && blk.rows[0].hdLines.length" class="dk-blk-lines">
                      <li v-for="(t, j) in blk.rows[0].hdLines" :key="j"><DocketText :text="t" marks /></li>
                    </ul>
                    <div
                      v-for="q in blk.rows"
                      :key="q.i"
                      class="dk-row"
                      :class="{ on: q.on, 'has-sc': q.sc, now: nowAt === q.i, 'is-trk': isTrk(q), 'is-sub': q.sub, 'is-trial': q.trial }"
                      :data-tab="q.tab"
                      :hidden="item.tabs && q.tab != null && !buildOpen.has(q.tab)"
                    >
                      <span class="dk-lead">
                        <button
                          type="button"
                          class="dk-tick"
                          :aria-pressed="q.on"
                          :aria-label="q.label + (q.note ? '. Note: ' + q.note : '')"
                          :title="q.why"
                          :aria-disabled="q.locked || undefined"
                          :data-at="'r-' + q.i"
                          @click="$event.target.closest('a') || q.locked || tick('r', q.i)"
                        >
                          <span class="dk-box" aria-hidden="true"></span>
                          <span
                            ><DocketText :text="q.trial || linkedText(q)" marks :tabs="false" :skip="linkedBefore[q.i]" /><small v-if="q.note">
                              Note: {{ q.note }}</small
                            ></span
                          >
                        </button>
                        <RouterLink
                          v-for="c in trkOf(q).length ? [] : q.cards.filter((c) => !inText(q, c))"
                          :key="c.k"
                          class="dk-goto"
                          :to="{ hash: '#' + c.k }"
                          :aria-label="`Open the ${c.n} card`"
                          :title="`Open the ${c.n} card`"
                          >{{ q.cards.length > 1 ? 'Open ' + c.n : 'Open card' }}</RouterLink
                        >
                        <!-- why it is ticked, also where no title shows; to read it never presses the tick -->
                        <details v-if="q.why && !q.aside" :key="k" class="dk-why">
                          <summary :aria-label="`${q.label}: Automatic, why`">Automatic</summary>
                          {{ q.why }}
                        </details>
                      </span>
                      <label v-if="q.sc" class="dk-score">
                        <span>{{ q.sc }}</span>
                        <input
                          class="field-forge"
                          :value="q.score"
                          :placeholder="q.sc === 'Time' ? '25:30' : '3–2'"
                          :data-at="'rs-' + q.i"
                          @change="setScore(q.i, $event.target.value)"
                        />
                      </label>
                      <span v-if="q.since" class="dk-since">
                        <label class="dk-score">
                          <span>Since</span>
                          <input
                            type="date"
                            class="field-forge"
                            :value="q.since.date"
                            :aria-label="`${q.since.n}: held since`"
                            @change="setRankDate(q.since.k, $event.target.value)"
                          />
                        </label>
                        <b v-if="q.since.days !== null" :class="{ short: q.since.days < q.since.need }">{{ q.since.days }} days</b>
                      </span>
                      <span v-else-if="q.discord" class="dk-auto" :class="{ waits: !q.ops?.met }">
                        <b v-if="q.ops?.met">Automatic</b><template v-else>Checked in Discord</template>
                        <details v-if="q.ops" :key="k + '-ops'" class="dk-more dk-ops">
                          <summary :aria-label="`${q.label}: ${q.ops.n} of ${q.ops.need} on your cards`">
                            {{ q.ops.n }} / {{ q.ops.need }} on your cards
                          </summary>
                          <span v-if="q.ops.by" class="dk-ops-how">{{ q.ops.by }}</span>
                          <span v-if="q.ops.undated" class="dk-ops-how"
                            >No {{ q.ops.sinceName }} date on its card yet: every report counts, and none ticks the row.</span
                          >
                          <span v-if="q.ops.unknown" class="dk-ops-how">{{ q.ops.unknown }} on cards without a difficulty left out.</span>
                          <ul v-if="q.ops.list.length" class="dk-ops-list">
                            <li v-for="o in q.ops.list" :key="o.u">
                              <a class="dk-link" :href="o.u" target="_blank" rel="noopener">{{ o.op }} ↗</a>
                              <span>{{ o.card }}</span><span v-if="o.day">{{ o.day }}</span>
                            </li>
                          </ul>
                        </details>
                        <details v-if="q.ops?.doubt.length" :key="k + '-doubt'" class="dk-more dk-ops dk-doubt">
                          <summary>{{ q.ops.doubt.length }} {{ q.ops.doubt.length === 1 ? 'report needs' : 'reports need' }} your attention</summary>
                          <span class="dk-ops-how"
                            >{{ q.ops.doubt.length === 1 ? 'This report is' : 'These reports are' }} linked to different operations.
                            {{ q.ops.doubt.length === 1 ? 'It' : 'They' }} won't count towards your progress until the conflict is resolved. Select an entry
                            below to review it.</span
                          >
                          <ul v-for="(at, j) in q.ops.doubt" :key="j" class="dk-ops-list">
                            <li v-for="p in at" :key="p.label">
                              <a class="dk-link" :href="p.href">{{ p.label }}</a>
                            </li>
                          </ul>
                        </details>
                      </span>
                      <!-- a link pasted before the row asked for a screenshot stays to be seen -->
                      <span v-else-if="q.proof && (q.fixed || !q.link || q.tick)" class="dk-auto">Attach a screenshot when posting</span>
                      <span v-else-if="q.aside" class="dk-auto" :class="{ waits: !q.fixed && !q.on }">
                        <b v-if="q.count" class="dk-count">{{ q.count }}</b>
                        <details v-if="q.why" :key="k" class="dk-why">
                          <summary :aria-label="`${q.label}: Automatic, why`">Automatic</summary>
                          {{ q.why }}
                        </details>
                        <b v-else-if="q.fixed">Automatic</b>
                        <template v-else>Fills in automatically</template>
                        <template v-for="[n, u] in (q.fixed || []).slice(0, AUTO_SHOWN)" :key="n">
                          <a v-if="https(u)" class="dk-link" :href="u" target="_blank" rel="noopener">{{ n }} ↗</a>
                          <span v-else>{{ n }}</span>
                        </template>
                        <!-- the post that proves it, where no accolade does (a Dragonguard team's Siege report) -->
                        <a v-if="!q.fixed && q.fromPost" class="dk-link" :href="q.fromPost[1]" target="_blank" rel="noopener">{{ q.fromPost[0] }} ↗</a>
                        <details v-if="q.more" :key="k + '+'" class="dk-more">
                          <summary :aria-label="`${q.label}: +${q.fixed.length - AUTO_SHOWN} more`">+{{ q.fixed.length - AUTO_SHOWN }} more</summary>
                          {{ q.more }}
                        </details>
                      </span>
                      <!-- a row the rules meet takes no report: the post that proves it stands there (the nth Tour, the Draconis Medals) -->
                      <span v-else-if="q.auto && q.fromPost" class="dk-auto">
                        <a class="dk-link" :href="q.fromPost[1]" target="_blank" rel="noopener">{{ q.fromPost[0] }} ↗</a>
                      </span>
                      <DocketRowLink
                        v-else-if="!q.need && (!q.who || q.link) && item.track !== 5 && (!q.byOps || q.link) && !q.tick && !q.auto"
                        :value="q.link"
                        :label="q.label"
                        :from-post="q.fromPost || null"
                        :from="rowFrom(q)"
                        :what="rowFrom(q) === 'armoury' ? 'build' : 'report'"
                        :data-at="'rl-' + q.i"
                        @change="setLink('rl', 'r', q.i, $event)"
                      />
                      <ul v-if="q.over.length && !isTrk(q)" class="dk-over">
                        <li v-for="(t, j) in q.over" :key="j"><DocketText :text="t" marks :links="false" /></li>
                      </ul>
                      <div v-if="q.build" class="dk-row-who dk-build">
                        <label class="dk-score">
                          <span>Build class</span>
                          <select
                            class="field-forge"
                            data-at="cls"
                            :value="q.build.cls"
                            :aria-describedby="id + '-build'"
                            @change="setField('cls', $event.target.value)"
                          >
                            <option value="">Select a class</option>
                            <option v-for="[c] in CLASSES" :key="c" :value="c">{{ c }}</option>
                          </select>
                        </label>
                        <div :id="id + '-build'">
                          <p class="dk-hint">{{ q.build.says }}</p>
                          <p v-if="hasTrials" class="dk-hint">
                            Changing the build class keeps your existing trials and reports. Check that they apply to this build.
                          </p>
                        </div>
                      </div>
                      <div v-if="q.who" class="dk-row-who" :data-at="'rn-' + q.i">
                        <span class="dk-sec-n" :class="{ full: readTeam(q.names, docket.find).length >= q.who }"
                          >Recommended by {{ readTeam(q.names, docket.find).length }} / {{ q.who }}</span
                        >
                        <DocketTeam
                          :value="q.names"
                          :label="`${q.label}: recommended by`"
                          ask="Who recommends you? Type a name"
                          @change="setNames(q, $event)"
                        />
                      </div>
                      <div v-if="q.name" class="dk-row-who" :data-at="'rn-' + q.i">
                        <DocketTeam :value="q.names" :label="`${q.label}: ${q.name}`" :ask="`Name ${q.name}`" single @change="setNames(q, $event)" />
                      </div>
                      <div v-if="q.proctor" class="dk-row-who">
                        <DocketTeam :value="q.names" :label="`${q.label}: the proctor`" ask="Who was the proctor?" single @change="setNames(q, $event)" />
                      </div>
                      <!-- a Siege row: run on Fortress or Hive, either counts; its picture as an operation's -->
                      <DocketMaps v-if="siegeRow(asReq(item.req[q.i]))" :value="s.sm?.[q.i]" :label="q.label" :at="'sm-' + q.i" @pick="pickMap(q.i, $event)" />
                      <!-- the trackers that meet this row, one under another, folded until opened -->
                      <div v-if="trkOf(q).length" class="dk-trks">
                        <div v-for="x in trkOf(q)" :key="x.k" class="dk-trk" :class="{ open: innerOpen.has(x.k), 'is-sub': lines(q) }">
                          <button
                            type="button"
                            class="dk-trk-head"
                            :aria-expanded="innerOpen.has(x.k)"
                            :aria-controls="id + '-trk-' + x.k"
                            :data-tab-btn="x.k"
                            @click="toggleInner(x.k)"
                          >
                            <span class="dk-node" :class="{ done: r.S(x.k).on, now: innerNext === x.k }" aria-hidden="true"></span>
                            <span class="dk-trk-name" :class="{ 'is-text': asReq(item.req[q.i]).trk }"
                              ><DocketText v-if="asReq(item.req[q.i]).trk" :text="q.text" marks :links="false" /><DocketText
                                v-else-if="lines(q) && x.e"
                                :text="`{${x.e}} ${innerName(x)}`"
                              /><template v-else>{{ innerName(x) }}</template></span
                            >
                            <span v-if="r.S(x.k).on" class="dk-sec-n full">Completed</span>
                            <span v-else class="dk-sec-n">{{ trkN(x) }}</span>
                            <span class="dk-trk-act" aria-hidden="true">{{ innerOpen.has(x.k) ? 'Hide' : 'Open' }}</span><span
                              class="dk-caret"
                              aria-hidden="true"
                            ></span>
                          </button>
                          <ul v-if="isTrk(q) && q.over.length" class="dk-over">
                            <li v-for="(t, j) in q.over" :key="j"><DocketText :text="t" marks :links="false" /></li>
                          </ul>
                          <div v-if="innerOpen.has(x.k)" :id="id + '-trk-' + x.k" class="dk-trk-body">
                            <DocketCard :item="x" inside open tabbed @post="emit('post', $event)" />
                          </div>
                        </div>
                      </div>
                      <!-- a build's trials (Mechadendrite Expert): each with its mission, report and squad, open -->
                      <DocketTrials v-if="q.need && !q.fixed && q.squad && q.per" :k="item.k" :q="q" />
                      <details v-else-if="q.need && !q.fixed" class="dk-links" :open="oneRow || undefined">
                        <summary>
                          {{ asReq(item.req[q.i]).reports || { ew: 'Eternal War reports', armoury: 'Builds' }[rowFrom(q)] || 'Operation reports' }}
                          <span class="dk-sec-n" :class="{ full: posts(q) >= q.need }">{{ posts(q) }} / {{ q.need }}</span>
                        </summary>
                        <!-- help: how to fill the fields in (Warp Harvester: a kill each, one report may stand twice); on the card only -->
                        <p v-if="helpAt(q.i)" class="dk-hint">{{ helpAt(q.i) }}</p>
                        <p v-if="rowFrom(q)" class="dk-from">
                          From <a :href="REPORTS[rowFrom(q)][2]" target="_blank" rel="noopener">{{ REPORTS[rowFrom(q)][0] }} ↗</a>
                        </p>
                        <div v-if="q.per" class="dk-row-groups">
                          <div v-for="(g, gi) in q.per" :key="g" class="dk-row-group">
                            <p class="dk-row-group-name">
                              <DocketText :text="g" />
                              <span class="dk-sec-n">{{ groupPosts(q, gi) }} / {{ q.need / q.per.length }}</span>
                            </p>
                            <div class="dk-row-links">
                              <DocketUrl
                                v-for="(u, j) in groupOf(q, gi)"
                                :key="j"
                                :value="u"
                                :placeholder="`Report ${j + 1}: Discord message link`"
                                :aria-label="`${q.label}: ${e.plain(g)} report ${j + 1}`"
                                :data-at="`ll-${q.i}-${gi * (q.need / q.per.length) + j}`"
                                :aria-describedby="
                                  twinsIn(asReq(item.req[q.i]), q.links).includes(gi * (q.need / q.per.length) + j)
                                    ? `${id}-twin-${q.i}-${gi * (q.need / q.per.length) + j + 1}`
                                    : undefined
                                "
                                @change="setRowLink(q, gi * (q.need / q.per.length) + j, $event)"
                              />
                            </div>
                          </div>
                          <!-- a post linked twice counts once, in its group too (Codex 25) -->
                          <p
                            v-for="j in twinsIn(asReq(item.req[q.i]), q.links).map((t) => t + 1)"
                            :id="`${id}-twin-${q.i}-${j}`"
                            :key="'t' + j"
                            class="dk-from dk-twin-note"
                          >
                            {{ groupTwinNote(q, j) }}
                          </p>
                        </div>
                        <!-- opsWith (Warp Harvester): one block per operation, its report, its kills and its brothers; an open one for the next -->
                        <div v-else-if="asReq(item.req[q.i]).opsWith" class="dk-opx-list">
                          <div v-for="(o, n) in opsAt(q)" :key="o.u" class="dk-opx">
                            <div class="dk-opx-head">
                              <span class="dk-opx-n">Operation {{ o.n }}</span>
                              <div class="dk-count" role="group" :aria-label="`Operation ${o.n}: Terminus kills`">
                                <span class="dk-count-label">Kills</span>
                                <button type="button" class="btn-ghost btn-sm" aria-label="One kill fewer" :disabled="o.kills < 2" @click="stepKills(q, n, -1)">
                                  −
                                </button>
                                <span class="dk-count-n" aria-live="polite">{{ o.kills }}</span>
                                <button
                                  type="button"
                                  class="btn-ghost btn-sm"
                                  aria-label="One kill more"
                                  :disabled="!o.whole || valid(q.links) >= q.need"
                                  @click="stepKills(q, n, 1)"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                            <DocketUrl
                              :value="o.u"
                              placeholder="Report link of this operation"
                              :aria-label="`${q.label}: operation ${o.n} report`"
                              :data-at="`ll-${q.i}-${o.at}`"
                              @change="setOpLink(q, n, $event)"
                            />
                          </div>
                          <div v-if="valid(q.links) < q.need" class="dk-opx is-new">
                            <span class="dk-opx-n">Operation {{ opsAt(q).length + 1 }}</span>
                            <DocketUrl
                              value=""
                              placeholder="Report link of the next operation"
                              :aria-label="`${q.label}: operation ${opsAt(q).length + 1} report`"
                              :data-at="`ll-${q.i}-${q.links.length}`"
                              @change="setOpLink(q, opsAt(q).length, $event)"
                            />
                          </div>
                        </div>
                        <div v-else class="dk-row-links" data-by-place>
                          <!-- every place that holds something has its field, past the need too (an import; Codex 19) -->
                          <DocketUrl
                            v-for="j in buildFields(q)"
                            :key="j"
                            :value="q.links[j - 1] || ''"
                            :placeholder="`${rowFrom(q) === 'armoury' ? 'Build' : 'Report'} ${j}: Discord message link`"
                            :aria-label="`${q.label}: ${rowFrom(q) === 'armoury' ? 'build' : 'report'} ${j}`"
                            :data-at="`ll-${q.i}-${j - 1}`"
                            :aria-describedby="twinsOf(q.links).includes(j - 1) ? `${id}-twin-${q.i}-${j}` : undefined"
                            @change="setRowLink(q, j - 1, $event)"
                          />
                          <p v-for="j in twinsOf(q.links).map((t) => t + 1)" :id="`${id}-twin-${q.i}-${j}`" :key="'t' + j" class="dk-from dk-twin-note">
                            {{ twinNote(q, j) }}
                          </p>
                        </div>
                      </details>
                    </div>
                  </div>
                </template>
              </section>
            </template>
          </div>
          <DetailNotes v-if="shell && item.hero.notes" :notes="openNotes(item.hero.notes)" />
          <div v-if="(runs || writeEnds) && !shell" class="dk-checks-foot">
            <!-- the route's end: the application -->
            <div v-if="writeEnds" class="dk-bar dk-end-bar">
              <button
                type="button"
                :class="inside ? 'btn-drake btn-sm' : 'btn-ember btn-md'"
                aria-haspopup="dialog"
                data-at="write"
                :disabled="!!coveredBy"
                :aria-describedby="id + (coveredBy ? '-covered' : '-write')"
                @click="write"
              >
                Write {{ writeLabel }}
              </button>
              <p v-if="coveredBy" :id="id + '-covered'" class="dk-hint">You hold {{ coveredBy.n }}: it covers this class, so no post is needed.</p>
              <p v-else :id="id + '-write'" class="dk-hint">
                {{ writeHint }} <a class="dk-link" :href="hintLink[0]" target="_blank" rel="noopener">{{ hintLink[1] }} ↗</a>
              </p>
            </div>
            <!-- on a card that keeps runs: write the post first, then save the run (it clears the card and counts on) -->
            <div v-if="runs" class="dk-bar dk-bar-run">
              <button
                v-if="!item.info && !item.legacy"
                type="button"
                :class="[inside ? 'btn-drake' : 'btn-ember', 'btn-sm']"
                aria-haspopup="dialog"
                data-at="write"
                :disabled="!!coveredBy"
                :aria-describedby="id + (coveredBy ? '-covered' : '-write')"
                @click="write"
              >
                Write {{ writeLabel }}
              </button>
              <button type="button" class="btn-drake btn-sm dk-save" @click="saveAsked">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm2 0v5h8V3M7 21v-7h10v7" />
                </svg>
                Save current run
              </button>
              <template v-if="!item.info && !item.legacy">
                <p v-if="coveredBy" :id="id + '-covered'" class="dk-hint">You hold {{ coveredBy.n }}: it covers this class, so no post is needed.</p>
                <p v-else :id="id + '-write'" class="dk-hint">
                  {{ writeHint }} <a class="dk-link" :href="hintLink[0]" target="_blank" rel="noopener">{{ hintLink[1] }} ↗</a>
                </p>
              </template>
            </div>
            <p v-if="runs" class="dk-hint dk-save-hint">
              Save current run files
              {{ filed.join(', ') || "today's date" }}
              as the next {{ e.runL(item).toLowerCase() }}{{ filed.length ? ', then clears them for a new run' : '' }}.
              <template v-if="item.run && s.on">Write the post first: it counts the runs saved before it.</template>
            </p>
          </div>
        </component>
      </template>

      <!-- the post's text where the card has not its words written in (curated): a panel of its own, open where nothing is to
           tick, never behind a button in the banner (user, 2026-12-25) -->
      <DetailPanel v-if="shell && !curated && hasText" :id="id + '-dtext'" class="dt-p-text" icon="book" :title="reqLabel" :fold="!textOpen">
        <DocketSourcePost :text="reqText" :fallback="SUMMARY[item.k]" :href="reqLink || undefined" :self="item.k" class="dk-src" />
      </DetailPanel>
      <DetailVerify v-if="shell" :lines="foldedLines(item.hero.notes)" :uid="id" :from="opsFrom" />
      <DetailMods v-if="shell" :item="item" :uid="id" :text="modSrc" />
      <!-- a rank's way on, after all it asks (user, 2026-12-27: under the modifiers) -->
      <DetailPath v-if="rankPath" :item="item" :path="rankPath" :uid="id" />
      <!-- the shell's current run, last of what is tracked: it rides along at the foot of the screen while the card is wide -->
      <DetailRun
        v-if="shell"
        :item="item"
        :met="shellMet"
        :total="shellTotal"
        :write-label="writeLabel"
        :write-hint="writeHint"
        :hint-link="hintLink"
        :save-hint="saveHint"
        :crew="crewWant || null"
        :team-ask="teamAsk('Add team members')"
        :runs="!!runs"
        :covered="coveredBy?.n || ''"
        :uid="id"
        @write="write"
        @save="saveAsked"
        @team="setField('team', $event)"
      />

      <!-- a tracker inside its card ends in one line: write its report, post it, mark it completed; the star beside -->
      <div v-if="inside" class="dk-bar dk-in-bar">
        <div class="dk-in-acts">
          <button
            v-if="!item.info && !item.legacy"
            type="button"
            class="btn-drake btn-sm"
            aria-haspopup="dialog"
            data-at="write"
            :aria-describedby="id + '-write'"
            @click="write"
          >
            Write {{ writeLabel }}
          </button>
          <label class="dk-earn">
            <input
              ref="earnBox"
              type="checkbox"
              data-at="earned"
              :checked="!!s.on"
              :aria-label="`${item.n} ${item.of ? 'completed' : 'earned'}`"
              @change="setOn"
            />
            <span aria-hidden="true">{{ item.of ? 'Completed' : 'Earned' }}</span>
          </label>
          <button
            type="button"
            class="dk-pin"
            :class="{ on: s.pin }"
            :aria-pressed="!!s.pin"
            :aria-label="`Track ${item.n} in What's next`"
            :title="s.pin ? 'Tracked in What’s next' : 'Track in What’s next'"
            @click="edit((x) => (x.pin ? delete x.pin : (x.pin = true)))"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
            </svg>
          </button>
        </div>
        <p v-if="!item.info && !item.legacy" :id="id + '-write'" class="dk-hint">
          {{ writeHint }} <a class="dk-link" :href="hintLink[0]" target="_blank" rel="noopener">{{ hintLink[1] }} ↗</a>
        </p>
      </div>

      <!-- plain (High Command): a post to read, nothing to track or record; norecord (Legion Command): appointed by
           Discord role, so no date or granted post to keep -->
      <!-- folded, its date in the bar; open where it is all the card holds -->
      <details
        v-if="!item.plain && !item.norecord && (s.on || s.note || (!ops.length && !reqs.length && !item.info))"
        class="dk-panel dk-record"
        :open="!hasChecks || undefined"
      >
        <summary class="dk-panel-bar">
          <svg class="dk-panel-ico" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm-3.6 11.3L6.5 21.5l5.5-2.6 5.5 2.6-1.9-7.7" />
          </svg>
          <span class="dk-panel-t">Your record</span>
          <span v-if="s.on && s.date" class="dk-panel-n">{{ e.fmtDate(s.date) }}</span>
        </summary>
        <div class="dk-grid">
          <label v-if="s.on" class="dk-field">
            <span>{{ item.track === 3 ? 'Held since' : 'Date earned' }}</span>
            <input type="date" class="field-forge" :value="s.date || ''" @change="setField('date', $event.target.value)" />
          </label>
          <label v-if="s.on" class="dk-field">
            <!-- track 5: a personal deed, granted by no one; its post proves it on other cards -->
            <span>{{ item.track === 5 || item.of ? 'Post link' : 'Granted post link' }}</span>
            <DocketUrl
              :value="s.post || ''"
              :placeholder="item.track === 5 ? 'Link to your post' : 'Link to your application post'"
              data-at="post"
              @change="setField('post', $event)"
            />
          </label>
          <label v-if="!ops.length && !reqs.length && !item.info" class="dk-field">
            <span>Report link</span>
            <DocketUrl :value="s.u || ''" placeholder="Discord message link" @change="setField('u', $event)" />
          </label>
          <!-- on a card with notes (a siege: which class it was run with), else only for a note an older record brought
               along: the post ends with it -->
          <label v-if="item.notes || s.note" class="dk-field wide">
            <span>Notes</span>
            <DocketNote :value="s.note || ''" :placeholder="item.notes ? 'e.g. Run with the Tactical' : undefined" @change="setField('note', $event)" />
          </label>
        </div>
      </details>

      <details v-if="runs" ref="historyBox" class="dk-panel dk-runs" :open="historyOpen" @toggle="historyOpen = $event.target.open">
        <summary class="dk-panel-bar">
          <svg class="dk-panel-ico" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 3.5V8H8M12 7.5V12l3 2" />
          </svg>
          <span class="dk-panel-t">Run history</span>
          <span class="dk-panel-n">{{ runs.length }} {{ runs.length === 1 ? 'run' : 'runs' }}</span>
        </summary>
        <p v-if="!runs.length" class="dk-hint">
          None saved yet: save one {{ item.legacy ? 'for each time you completed it' : 'each time you complete it again' }}.
        </p>
        <div v-for="{ run, i, key } in shownRuns" :key="key" class="dk-run" :class="{ open: isOpen(key) }">
          <div class="dk-run-line">
            <b>{{ e.runL(item) }} {{ i + 1 }}</b>
            <span class="dk-run-date">{{ run.d ? e.fmtDate(run.d) : 'No date' }}</span>
            <span v-if="item.team || (crewWant && isNamed(run.t))" class="dk-run-team">{{ teamNames(run.t) || 'No team' }}</span>
            <span v-if="run.map" class="dk-run-team">Siege {{ run.map }}</span>
            <span v-if="item.builds" class="dk-run-team">{{ run.cls || 'No build class' }}</span>
            <span v-if="run.ll" class="dk-run-team">{{ runKills(run) }}</span>
            <a v-if="https(run.u)" class="dk-link" :href="run.u.trim()" target="_blank" rel="noopener">Report ↗</a>
            <button
              type="button"
              class="dk-run-edit"
              :aria-expanded="isOpen(key)"
              :aria-label="`${isOpen(key) ? 'Close' : 'Edit'} ${e.runL(item).toLowerCase()} ${i + 1}`"
              @click="openOnly(isOpen(key) ? null : key)"
            >
              {{ isOpen(key) ? 'Done' : 'Edit' }}
            </button>
          </div>
          <div v-if="isOpen(key)" class="dk-run-form">
            <div v-if="item.team" class="dk-field">
              <span>Team members</span>
              <DocketTeam :value="run.t" :label="`Team members, ${e.runL(item).toLowerCase()} ${i + 1}`" @change="editRun(key, 't', $event)" />
            </div>
            <label class="dk-field">
              <span>Date</span>
              <input type="date" class="field-forge" :value="run.d || ''" @change="editRun(key, 'd', $event.target.value)" />
            </label>
            <label v-if="item.builds" class="dk-field">
              <span>Build class</span>
              <select class="field-forge" :value="run.cls || ''" @change="editRun(key, 'cls', $event.target.value)">
                <option value="">Select a class</option>
                <option v-for="[c] in CLASSES" :key="c" :value="c">{{ c }}</option>
              </select>
            </label>
            <label class="dk-field">
              <span>Link</span>
              <DocketUrl :value="run.u || ''" placeholder="Discord message link" @change="editRun(key, 'u', $event)" />
            </label>
            <label v-if="item.notes || run.note" class="dk-field wide">
              <span>Notes</span>
              <DocketNote :value="run.note || ''" @change="editRun(key, 'note', $event)" />
            </label>
            <DocketHold :aria-label="`Hold to remove ${e.runL(item).toLowerCase()} ${i + 1}`" @done="removeRun(key)">Hold to remove</DocketHold>
          </div>
        </div>
        <button v-if="runs.length > RUNS_SHOWN" type="button" class="dk-run-more" @click="allRuns = !allRuns">
          {{ allRuns ? `Show the latest ${RUNS_SHOWN}` : `Show all ${runs.length} ${e.runL(item).toLowerCase()}s` }}
        </button>
        <div v-if="runs.length" class="dk-actions">
          <button type="button" class="btn-ghost btn-sm" aria-haspopup="dialog" @click="copyRuns">Copy runs table</button>
        </div>
      </details>

      <div v-if="!item.info && !item.legacy && !runs && !(hasChecks && writeEnds) && !shell && !inside" class="dk-bar">
        <button
          type="button"
          :class="inside ? 'btn-drake btn-sm' : 'btn-ember btn-md'"
          aria-haspopup="dialog"
          data-at="write"
          :disabled="!!coveredBy"
          :aria-describedby="id + (coveredBy ? '-covered' : '-write')"
          @click="write"
        >
          Write {{ writeLabel }}
        </button>
        <p v-if="coveredBy" :id="id + '-covered'" class="dk-hint">You hold {{ coveredBy.n }}: it covers this class, so no post is needed.</p>
        <p v-else :id="id + '-write'" class="dk-hint">
          {{ writeHint }} <a class="dk-link" :href="hintLink[0]" target="_blank" rel="noopener">{{ hintLink[1] }} ↗</a>
        </p>
      </div>
    </div>
  </article>
</template>

<style scoped>
.dk-co-note {
  flex-basis: 100%;
  margin: 6px 0 0;
  font-size: var(--text-sm);
  color: var(--color-ember);
}
.dt-intro {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  margin: 0;
  padding: 12px 16px;
  font-size: var(--text-sm);
  line-height: 1.5;
  color: var(--color-bone);
  background: var(--color-basalt);
  border: 1px solid var(--color-ash);
  border-left: 3px solid var(--color-gold);
  border-radius: var(--radius-lg);
}
.dt-intro svg {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 1px;
  color: var(--color-gold);
}
.dk-card {
  scroll-margin-top: 5rem; /* clear of the sticky bar */
  border-radius: var(--radius-md);
  padding: 0.9rem 1rem;
}
.dk-card.is-earned {
  border-color: color-mix(in srgb, var(--color-gold) 55%, var(--color-ash));
}
/* open, the card holds reading text and fields: dense enough that the lava never shows through (Dense Panel Rule) */
.dk-card.is-unfolded {
  background: color-mix(in srgb, var(--color-basalt-2) 96%, transparent);
}
.dk-head {
  position: relative;
  isolation: isolate; /* the hover picture lies under the text */
  display: flex;
  align-items: center;
  gap: 1.1rem;
}
.dk-medal {
  flex: none;
  display: grid;
  place-items: center;
  width: 3.75rem;
  height: 3.75rem;
  border-radius: 50%;
  background: var(--color-obsidian);
  border: 1px solid var(--color-ash);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  color: var(--color-smoke);
}
.dk-medal img {
  width: 2.85rem;
  height: 2.85rem;
  object-fit: contain;
}
.dk-card:not(.is-earned) > .dk-head .dk-medal img {
  filter: grayscale(0.6) brightness(0.8);
}
.dk-title {
  flex: 1;
  min-width: 0;
  display: grid;
  justify-items: start;
  gap: 0.3rem;
}
.dk-open {
  display: block;
  max-width: 100%;
  padding: 0;
  background: none;
  border: 0;
  color: inherit;
  font: inherit;
  text-align: left;
}
button.dk-open {
  cursor: pointer;
}
/* the whole head opens the card; the star, the tick and the counter lie above it */
button.dk-open::after {
  content: '';
  position: absolute;
  inset: 0;
}
.dk-pin,
.dk-end .dk-count,
.dk-earn {
  position: relative;
  z-index: 1;
}
.dk-name {
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.02em;
  font-size: 1.35rem;
  line-height: 1.15;
  color: var(--color-bone);
}
.is-earned > .dk-head .dk-name {
  color: var(--color-gold);
}
.dk-prev {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-prev strong {
  color: var(--color-bone);
  font-weight: 600;
}
.dk-rib {
  display: block;
  flex: none;
  width: 6.5rem;
  height: 1.1rem;
  overflow: hidden;
}
/* under the name: ribbon, the earned tick, the state */
.dk-end {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 1.1rem;
}
/* the bars, the same width on every card so the rules after them line up */
.dk-prog {
  flex: none;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: minmax(0, 1fr);
  gap: 1.4rem;
  width: 20.5rem;
  padding-right: 0.4rem;
}
.dk-mt {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas: 'l n' 's s';
  align-items: center;
  column-gap: 0.6rem;
}
.dk-mt-l {
  grid-area: l;
  font-size: var(--text-md);
  color: var(--color-pewter);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dk-mt-n {
  grid-area: n;
  font-size: var(--text-md);
  font-variant-numeric: tabular-nums;
  color: var(--color-smoke);
  white-space: nowrap;
}
.dk-mt-n b {
  font-weight: 700;
  color: var(--color-drake);
}
.dk-mt > .dk-segs {
  grid-area: s;
  margin: 0.45rem 0 0;
}
/* a card with a picture shows it, darkened, behind the head while pointed at or focused; never on a phone */
@media (hover: hover) and (pointer: fine) {
  @media (min-width: 601px) {
    .dk-head.has-hero::before {
      content: '';
      position: absolute;
      z-index: -1;
      /* the picture's own width, its subject in the free middle between name and bars, both edges faded out (user, 2026-12-23) */
      top: -0.9rem;
      bottom: -0.9rem;
      left: 39%;
      translate: -50% 0;
      /* the window is 60 % of the picture's height (22 % from the top holds every symbol, 11-68 %): 800 × 339 × 1.65 */
      aspect-ratio: 3.9;
      /* longhands: --hero may be several layers (a ribbon's cloth and its tone), each placed alike */
      background-image: var(--hero);
      background-position: 50% 22%;
      background-size: 100% auto;
      background-repeat: no-repeat;
      background-blend-mode: var(--hero-blend, normal);
      mask-image: linear-gradient(90deg, transparent, #000 28%, #000 72%, transparent);
      opacity: 0;
      transition: opacity var(--dur-state) var(--ease-forge);
      pointer-events: none;
    }
    .dk-card:not(.is-unfolded) > .dk-head.has-hero:hover::before,
    .dk-card:not(.is-unfolded) > .dk-head.has-hero:has(.dk-open:focus-visible)::before {
      opacity: 0.85;
    }
    /* a ribbon's cloth is louder than a picture: quieter behind the name */
    .dk-card:not(.is-unfolded) > .dk-head.has-cloth:hover::before,
    .dk-card:not(.is-unfolded) > .dk-head.has-cloth:has(.dk-open:focus-visible)::before {
      opacity: 0.45;
    }
    .dk-card:not(.is-unfolded):has(> .dk-head:hover) {
      border-color: color-mix(in srgb, var(--color-gold) 70%, var(--color-ash));
    }
  }
}
.dk-card:has(> .dk-head .dk-open:focus-visible) {
  border-color: var(--color-gold);
}
.dk-chev {
  pointer-events: none; /* the click falls through to the head */
  flex: none;
  width: 0.55rem;
  height: 0.55rem;
  margin-right: 0.4rem;
  border-right: 2px solid var(--color-pewter);
  border-bottom: 2px solid var(--color-pewter);
  transform: rotate(-45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.is-unfolded .dk-chev {
  transform: rotate(45deg);
}
.dk-state {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-faint);
}
/* Verified has its own line; the date (or ×n) stands under it, as on a card without it */
.dk-verified {
  display: block;
  position: relative;
  z-index: 1;
  color: var(--color-drake);
}
.is-earned > .dk-head .dk-state,
.is-prog > .dk-head .dk-state {
  color: var(--color-drake);
}
.dk-link {
  color: var(--color-cobalt);
  font-size: var(--text-sm);
  white-space: nowrap;
}
.dk-pin {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  font-size: 1.25rem;
  color: var(--color-faint);
  cursor: pointer;
}
.dk-pin.on {
  color: var(--color-gold);
}
@media (hover: hover) and (pointer: fine) {
  .dk-pin:hover {
    color: var(--color-gold);
  }
}
.dk-earn {
  flex: none;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2rem;
  cursor: pointer;
  font-size: var(--text-md);
  color: var(--color-smoke);
}
.is-earned > .dk-head .dk-earn {
  color: var(--color-drake);
}
.dk-role {
  cursor: default;
}
/* a finger needs the full height to hit the tick */
@media (pointer: coarse) {
  .dk-earn {
    min-height: var(--tap);
  }
}
.dk-earn input {
  width: 1.15rem;
  height: 1.15rem;
  accent-color: var(--color-drake);
}
.dk-body {
  display: grid;
  gap: 1.25rem;
  margin-top: 1rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--color-ash);
}
/* the shell (hero, no verify): banner and current run follow the card's width; its checks stand in a panel as the detail view's */
.dk-body.is-shell {
  container: dt / inline-size;
  gap: 20px;
}
.is-shell > .dk-checks:not(.dk-panel) {
  padding: 6px 21px 14px 24px;
  background: linear-gradient(117deg, color-mix(in srgb, var(--color-ash) 38%, var(--color-basalt)), var(--color-basalt) 55%);
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-lg);
  box-shadow: 0 3px 14px #0002;
}
/* its panels' heads as the detail view's: the title large, the count at the right */
.is-shell > .dk-checks .dk-run-title {
  display: flex;
  align-items: center;
  gap: 11px;
  width: 100%;
  min-height: 3rem;
  font-size: var(--text-xl);
  font-weight: 700;
  letter-spacing: 0.03em;
}
@media (max-width: 600px) {
  .is-shell > .dk-checks .dk-run-title {
    font-size: 1.265rem;
  }
}
.dk-shell-ico {
  flex: none;
  width: 23px;
  height: 23px;
  color: var(--color-gold);
}
.is-shell > .dk-checks .dk-run-title .dk-sec-n {
  margin-left: auto;
  white-space: nowrap;
  font-family: var(--font-display);
  font-size: var(--text-lg);
}
.is-shell .dt-btn .dk-caret {
  margin-left: 2px;
}
/* each section after the first starts under a hairline, with more room above its title than below */
.dk-body > .dk-sec + .dk-sec,
.dk-body > .dk-sec + details.dk-sec {
  padding-top: 1.25rem;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
}
.dk-tag {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-tag.ok {
  color: var(--color-drake);
}
.dk-ask {
  display: grid;
  gap: 0.6rem;
  margin-top: 0.8rem;
  padding: 0.8rem 1rem;
  border: 1px solid color-mix(in srgb, var(--color-averland) 55%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-averland) 8%, var(--color-obsidian));
  color: var(--color-bone);
  font-size: var(--text-sm);
  scroll-margin-top: 6rem;
}
.dk-ask b {
  color: var(--color-averland);
}
.dk-ask ul {
  margin: 0;
  padding-left: 1.2rem;
  list-style: disc;
}
.dk-tag.warn {
  color: var(--color-averland);
}
.dk-sec {
  display: grid;
  gap: 0.35rem;
}
.dk-src {
  display: grid;
  gap: 1rem;
}
.dk-links > summary {
  cursor: pointer;
  min-height: var(--tap);
  display: flex;
  align-items: center;
  gap: 0.6rem;
  list-style: none;
  color: var(--color-pewter);
  font-size: var(--text-sm);
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-links > summary::-webkit-details-marker {
  display: none;
}
/* a drawn chevron: points right, turns down when open */
.dk-links > summary::before {
  content: '';
  flex: none;
  width: 0.4rem;
  height: 0.4rem;
  margin: 0 0.1rem 0 0.15rem;
  border-right: 1.5px solid var(--color-drake);
  border-bottom: 1.5px solid var(--color-drake);
  transform: rotate(-45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dk-links[open] > summary::before {
  transform: rotate(45deg);
}
.dk-links[open] > summary {
  color: var(--color-bone);
}
.dk-sec-title {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--color-pewter);
  margin: 0 0 0.3rem;
}
.dk-sec-title .stud {
  color: var(--color-drake);
}
.dk-sec-n {
  color: var(--color-faint);
  letter-spacing: 0.08em;
}
/* the class a deed was done with: one button per class, the chosen one lit */
.dk-cls {
  margin-bottom: 1rem;
}
.dk-cls-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.dk-cls-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: var(--tap);
  padding: 0.3rem 0.85rem;
  border: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.25);
  color: var(--color-smoke);
  font-family: var(--font-display);
  letter-spacing: 0.04em;
  cursor: pointer;
  transition:
    transform var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge),
    color var(--dur-state) var(--ease-forge);
}
.dk-cls-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.04em;
  color: var(--color-faint);
}
.dk-cls-btn.on .dk-cls-n {
  color: var(--color-drake);
}
.dk-cls-btn :deep(.dk-emoji) {
  width: 1.6rem;
  height: 1.6rem;
}
.dk-cls-btn:active {
  transform: scale(0.97);
}
.dk-cls-btn.on {
  border-color: var(--color-drake);
  background: color-mix(in srgb, var(--color-drake) 14%, transparent);
  color: var(--color-bone);
}
@media (hover: hover) and (pointer: fine) {
  .dk-cls-btn:hover {
    border-color: color-mix(in srgb, var(--color-drake) 60%, transparent);
    color: var(--color-bone);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dk-cls-btn {
    transition: none;
  }
}
/* a checklist row: what to do, and a small link chip at its end */
.dk-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) fit-content(50%);
  align-items: start;
  column-gap: 0.75rem;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
.dk-row > :not(.dk-tick, .dk-lead) {
  align-self: center;
}
.dk-row[hidden] {
  display: none;
}
.dk-row-tabs {
  margin-bottom: 0.3rem;
}
.dk-row-tabs.many {
  justify-content: flex-start;
}
.dk-row-tabs .dk-sec-n {
  margin-left: 0.35rem;
}
/* a build's trials (Mechadendrite Expert) under the whole row: the two enemies side by side */
.dk-row > .dk-trials {
  grid-column: 1 / -1;
  margin-bottom: 0.75rem;
}
/* the member's own report beside what ticks the row: on a line of its own, at the right like every other */
.dk-row > .dk-auto + .dk-rl {
  grid-column: 1 / -1;
}
/* the tick, and under its text (not under the box) links to the cards it asks for. The box hangs in the padding:
   1.7rem = box 1.1rem + its gap 0.6rem */
.dk-lead {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  column-gap: 0.9rem;
  min-width: 0;
  padding-left: 1.7rem;
}
.dk-lead > .dk-tick {
  flex: 1 0 100%; /* the links always start a line of their own */
  margin-left: calc(-0.6rem - 1.7rem);
}
/* not --tap tall: under the text a full tap height would open a gap; the line is still easy to hit */
.dk-goto {
  flex: none;
  display: inline-flex;
  align-items: flex-start;
  min-height: 1.6rem;
  margin-bottom: 0.3rem;
  color: var(--color-cobalt);
  font-size: var(--text-sm);
  white-space: nowrap;
  text-decoration: none;
}
.dk-goto:focus-visible {
  color: var(--color-bone);
}
/* beside a ticked operation: a small second tick, "witnessed by a proctor" */
.dk-proctor {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: var(--tap);
  padding: 0 0.2rem;
  border: 0;
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  color: var(--color-faint);
  cursor: pointer;
}
.dk-proctor-box {
  display: grid;
  place-items: center;
  width: 0.85rem;
  height: 0.85rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  font-size: max(0.65rem, var(--text-floor));
  line-height: 1;
}
.dk-proctor.on {
  color: var(--color-drake);
}
.dk-proctor.on .dk-proctor-box {
  border-color: var(--color-drake);
  background: var(--color-drake);
  color: var(--color-obsidian);
}
@media (hover: hover) and (pointer: fine) {
  .dk-goto:hover,
  .dk-proctor:hover {
    color: var(--color-bone);
  }
}
.dk-sec-title + .dk-row,
.dk-blk-hd + .dk-row,
.dk-req-h + .dk-solo > .dk-row,
.dk-req-h + .dk-blk {
  border-top: 0;
}
.dk-req-h {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  margin: 1rem 0 0.2rem;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-averland);
}
.dk-req-h:first-of-type {
  margin-top: 0.1rem;
}
.dk-req-h .dk-sec-n {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: max(var(--text-xs), var(--text-floor));
}
/* a post's paragraph and the rows it asks for: one inset plate */
.dk-blk {
  margin-block: 0.45rem;
  padding: 0 0.9rem;
  border: 1px solid color-mix(in srgb, var(--color-ash) 50%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-basalt-2) 32%, transparent);
}
.dk-blk-hd {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1.2rem;
  margin: 0;
  padding: 0.7rem 0 0.6rem;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
  color: var(--color-smoke);
  font-size: var(--text-sm);
  line-height: 1.55;
}
/* the block's count, and under it its sum (the contest's time and points) */
.dk-blk-aside {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.45rem;
}
.dk-blk-aside > .dk-sec-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
}
.dk-blk + .dk-solo > .dk-row {
  border-top: 0;
}
/* a round's score or a stage's time: a short field beside the row's link */
.dk-row.has-sc {
  grid-template-columns: minmax(0, 1fr) auto auto;
}
/* a row's several reports: under its text, in two columns where there is room */
/* Warp Harvester's operations: a block each (report, kills, brothers), the next one dashed */
.dk-opx-list {
  display: grid;
  gap: 0.6rem;
  max-width: 38rem;
  padding: 0.3rem 0 0.8rem;
}
.dk-opx {
  display: grid;
  gap: 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 1px solid color-mix(in srgb, var(--color-gold) 22%, transparent);
  border-radius: 0.4rem;
}
.dk-opx.is-new {
  border-style: dashed;
}
.dk-opx-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.8rem;
}
.dk-opx-head > .dk-count > .dk-count-label {
  align-self: center; /* the count wraps under the name on a phone, its buttons kept tap-sized */
}
.dk-opx-n {
  font-size: var(--text-sm);
  letter-spacing: 0.04em;
  color: var(--color-bone);
}
.dk-row > .dk-row-who {
  grid-column: 1 / -1;
  display: grid;
  gap: 0.4rem;
  font-size: var(--text-sm);
  padding: 0.2rem 0 0.8rem 1.7rem;
}
.dk-row > .dk-links {
  grid-column: 1 / -1;
  padding-left: 1.7rem;
}
.dk-row-groups {
  display: grid;
  gap: 0.25rem;
}
.dk-row-group-name {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0.3rem 0 0.35rem;
  font-size: var(--text-sm);
  color: var(--color-pewter);
}
.dk-row-links {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
  gap: 0.5rem 1rem;
  padding: 0.2rem 0 0.8rem;
}
.dk-score {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-faint);
}
.dk-score input::placeholder {
  color: color-mix(in srgb, var(--color-faint) 55%, transparent);
}
.dk-score input {
  width: 5.5rem;
  padding-block: 0.3rem;
  min-height: 2.25rem;
  font-family: var(--font-mono);
  font-size: max(16px, var(--text-sm));
  text-align: center;
  background: transparent;
  border-color: color-mix(in srgb, var(--color-ash) 70%, transparent);
}
/* the Build class, read like the text around it; 16px, or a phone zooms in on it */
.dk-build select {
  padding-block: 0.3rem;
  font-family: var(--font-sans);
  font-size: max(16px, var(--text-sm));
  letter-spacing: normal;
  text-transform: none;
}
.dk-build .dk-score {
  white-space: nowrap;
}
/* the block's sum: total time and points, or rounds and the running total */
.dk-calc {
  padding: 0.2rem 0.55rem;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-averland) 12%, transparent);
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-averland);
  white-space: nowrap;
}
.dk-calc.out {
  background: color-mix(in srgb, var(--color-ember) 14%, transparent);
  color: var(--color-ember);
}
/* the date a rank is held since, edited where the time it asks for is checked */
.dk-since {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.8rem;
}
.dk-since .dk-score input {
  width: auto;
  text-align: left;
}
.dk-since b {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: var(--text-sm);
  color: var(--color-drake);
  white-space: nowrap;
}
.dk-since b.short {
  color: var(--color-averland);
}
.dk-sec-n.full {
  color: var(--color-drake);
}
/* the operations run in two columns where there is room: one short line each */
.dk-ops {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
  column-gap: 2.2rem;
}
.dk-ops > .dk-row {
  border-top: 0;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
/* tick, Proctor (only some rows), report link at the end; the link goes under the name where both do not fit (as columns it took the
   name's room and lay over its picture, on phones and in two narrow columns) */
.dk-ops > .dk-row {
  display: flex;
  flex-wrap: wrap;
}
.dk-ops > .dk-row > .dk-tick {
  flex: 1 1 auto;
}
.dk-ops > .dk-row > .dk-rl {
  margin-left: auto;
}
/* else Proctor stood beside a short name and under a long one */
@media (max-width: 600px) {
  .dk-ops > .dk-row > .dk-tick:has(+ .dk-proctor) {
    flex-basis: 100%;
  }
}
.dk-ops > .dk-row > :is(.dk-rl.editing, .dk-twin) {
  flex-basis: 100%;
}
.dk-ops > .dk-row > .dk-twin {
  justify-content: flex-start;
}
.dk-tick {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  min-height: var(--tap);
  background: none;
  border: 0;
  color: var(--color-pewter);
  font: inherit;
  font-size: var(--text-md);
  line-height: 1.45;
  text-align: left;
  /* a little room left of the box still hits it */
  margin-left: -0.6rem;
  padding: 0.45rem 0 0.45rem 0.6rem;
  cursor: pointer;
}
/* only the box gives way: the whole row shrinking would move its edge out from under the pointer and lose the click */
.dk-tick:active .dk-box {
  transform: scale(0.88);
}
/* enough operations of this kind ticked: the rest wait, dimmed */
/* ticked from elsewhere, or only from there (With proctor): looks as usual, but a click does nothing */
.dk-tick[aria-disabled='true'] {
  cursor: default;
}
.dk-tick[aria-disabled='true']:active .dk-box {
  transform: none;
}
.dk-tick:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dk-tick:disabled:active .dk-box {
  transform: none;
}
.dk-tick small {
  display: block;
  color: var(--color-faint);
}
.dk-box {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  margin-top: 0.12rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  background: var(--color-obsidian);
  transition:
    transform var(--dur-press) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge);
}
.on .dk-box {
  background: var(--color-drake);
  border-color: var(--color-drake);
  box-shadow: inset 0 0 0 3px var(--color-obsidian);
}
.on .dk-tick {
  color: var(--color-bone);
}
.dk-count {
  font-family: var(--font-mono);
  font-weight: 400;
  color: var(--color-pewter);
}
.dk-earlier > .dk-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 0.8rem;
}
.dk-earlier-name {
  flex: 1 1 8rem;
  color: var(--color-pewter);
}
.dk-give {
  font-size: max(16px, var(--text-sm)); /* no zoom on a phone */
}
.dk-auto {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.25rem 0.6rem;
  align-items: center;
  text-align: right;
  font-size: var(--text-sm);
  color: var(--color-drake);
}
.dk-auto.waits {
  color: var(--color-smoke);
}
/* Automatic and "+3 more" unfold: the reason, and the other names. Open, each takes a line of its own. */
.dk-why,
.dk-more {
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-why[open],
.dk-more[open] {
  flex: 1 0 100%;
}
.dk-ops-how {
  display: block;
  margin: 0.1rem 0 0.4rem;
  max-width: 60ch;
}
.dk-ops-list {
  display: grid;
  gap: 0.2rem;
  max-height: 14rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.dk-doubt > summary {
  color: var(--color-ember);
}
.dk-doubt .dk-ops-list + .dk-ops-list {
  margin-top: 0.4rem;
}
.dk-ops-list li {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.8rem;
  align-items: baseline;
}
.dk-why > summary,
.dk-more > summary {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: var(--tap);
  list-style: none;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-why > summary {
  font-weight: 700;
  color: var(--color-drake);
}
.dk-why > summary::-webkit-details-marker,
.dk-more > summary::-webkit-details-marker {
  display: none;
}
.dk-why > summary::after,
.dk-more > summary::after {
  content: '';
  width: 0.35rem;
  height: 0.35rem;
  margin: -0.15rem 0.15rem 0 0;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: rotate(45deg);
}
.dk-why[open] > summary::after,
.dk-more[open] > summary::after {
  margin-top: 0.15rem;
  transform: rotate(-135deg);
}
/* under the row's text: in line with its card links */
.dk-lead > .dk-why {
  margin-bottom: 0.3rem;
}
.dk-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: 0.8rem;
}
.dk-field {
  display: grid;
  gap: 0.35rem;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-field.wide {
  grid-column: 1 / -1;
}
.dk-field input {
  font-size: max(16px, var(--text-base));
}
/* a run: one line, newest first; its fields open under it */
.dk-run {
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
.dk-run-line {
  display: grid;
  grid-template-columns: 4.5rem 7.5rem minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: 1rem;
  min-height: var(--tap);
  font-size: var(--text-sm);
}
.dk-run-line b {
  font-family: var(--font-mono);
  font-weight: 400;
  color: var(--color-pewter);
  white-space: nowrap;
}
.dk-run-date {
  font-family: var(--font-mono);
  color: var(--color-smoke);
  white-space: nowrap;
}
.dk-run-team {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-bone);
}
.dk-run-line > .dk-link {
  grid-column: 4;
}
.dk-run-edit {
  grid-column: 5;
}
.dk-run-edit,
.dk-run-more {
  min-height: var(--tap);
  padding: 0 0.55rem;
  border: 0;
  background: none;
  color: var(--color-faint);
  font: inherit;
  font-size: var(--text-sm);
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-run.open .dk-run-edit {
  color: var(--color-drake);
}
.dk-run-form {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)) auto;
  align-items: end;
  gap: 0.6rem;
  margin: 0 0 0.8rem;
  padding: 0.8rem 0.9rem;
  border: 1px solid color-mix(in srgb, var(--color-ash) 50%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-basalt-2) 32%, transparent);
}
.dk-run-more {
  justify-self: start;
  padding: 0;
  color: var(--color-drake);
}
.dk-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 1.2rem;
  padding-top: 1.1rem;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
}
.dk-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.dk-hint {
  margin: 0;
  color: var(--color-faint);
  font-size: var(--text-sm);
}
.dk-counters {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}
.dk-count {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.dk-count-label {
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-count-n {
  min-width: 2ch;
  text-align: center;
  font-family: var(--font-mono);
  color: var(--color-bone);
}
/* − count +: one control, as the Monthly report's, the three parts sharing their borders */
.dk-count:has(> .dk-count-n) {
  gap: 0;
  align-items: stretch;
}
.dk-count > button {
  display: grid;
  place-items: center;
  width: 2.5rem;
  min-width: var(--tap);
  padding: 0;
  font-family: var(--font-mono);
  font-size: var(--text-lg);
  line-height: 1;
}
.dk-count > button:first-of-type {
  border-radius: 2px 0 0 2px;
}
.dk-count > button:last-of-type {
  border-radius: 0 2px 2px 0;
}
.dk-count > .dk-count-n {
  align-self: stretch;
  display: grid;
  place-items: center;
  min-width: 3rem;
  padding: 0 0.4rem;
  border-block: 1px solid var(--color-ash);
  background: rgba(14, 28, 22, 0.6);
  font-variant-numeric: tabular-nums;
}
.dk-count > .dk-count-label {
  margin-right: 0.5rem;
}
/* ── The card as in the mock of 2026-12-20: a forged head, a bar of tabs, the current run, folded panels ── */
/* opening a card changes colour, never a size: the head stays where it was */
.dk-card.is-unfolded {
  border-color: color-mix(in srgb, var(--color-gold) 55%, var(--color-ash));
}
/* the medal keeps its size (the emoji is drawn small; larger it blurs), a thin gold ring once earned */
.is-unfolded.is-earned > .dk-head .dk-medal {
  border-color: color-mix(in srgb, var(--color-gold) 65%, transparent);
}
/* tick | star | chevron, each behind a rule */
.dk-head > .dk-pin {
  align-self: stretch;
  height: auto;
  min-height: var(--tap);
  width: 3.4rem;
  border-left: 1px solid var(--color-ash);
}
.dk-pin svg {
  width: 1.45rem;
  height: 1.45rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.dk-pin.on svg {
  fill: currentColor;
}
.dk-head > .dk-pin + .dk-chev {
  margin-left: 0.6rem;
}
.dk-times {
  font-family: var(--font-display);
  color: var(--color-averland);
  letter-spacing: 0.02em;
}
/* the earned tick as a shield: green and struck through with a check once it is earned */
.dk-earn input {
  appearance: none;
  -webkit-appearance: none;
  display: grid;
  place-items: center;
  margin: 0;
  width: 1.15rem;
  height: 1.3rem;
  background: var(--color-ash-2);
  clip-path: polygon(50% 0, 100% 16%, 100% 52%, 86% 78%, 50% 100%, 14% 78%, 0 52%, 0 16%);
  cursor: pointer;
  transition: background-color var(--dur-state) var(--ease-forge);
}
.dk-earn input::after {
  content: '';
  width: 0.32rem;
  height: 0.58rem;
  margin-top: -0.15rem;
  border-right: 2px solid transparent;
  border-bottom: 2px solid transparent;
  transform: rotate(45deg);
}
.dk-earn input:checked {
  background: var(--color-drake);
}
.dk-earn input:checked::after {
  border-color: var(--color-obsidian);
}
.dk-earn:has(input:focus-visible) {
  outline: 2px solid var(--color-drake);
  outline-offset: 3px;
  border-radius: var(--radius-sm);
}
/* the bar under the head: tabs at the start, the requirements and Discord at the end */
.dk-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  justify-content: space-between;
  gap: 0 1rem;
  margin: -0.4rem 0 0.2rem;
}
/* the line the active tab's underline sits on: only where there are tabs (a family's), not under the Discord button alone */
.dk-tabs:has(> .dk-family) {
  border-bottom: 1px solid var(--color-ash);
}
.dk-tabs .dk-family {
  display: flex;
  gap: 0.4rem;
  margin: 0;
}
.dk-tab {
  position: relative;
  min-height: 2.6rem;
  padding: 0 0.9rem;
  background: none;
  border: 0;
  color: var(--color-smoke);
  font-family: var(--font-display);
  font-size: var(--text-base);
  letter-spacing: 0.03em;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-tab.on {
  color: var(--color-bone);
}
.dk-tab.on::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 3px;
  background: linear-gradient(90deg, var(--color-ember-light), var(--color-ember));
}
.dk-tabs-end {
  display: flex;
  align-items: center;
  gap: 0.2rem;
  margin-left: auto;
}
.dk-req-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: var(--tap);
  padding: 0 0.7rem;
  background: none;
  border: 0;
  color: var(--color-pewter);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.02em;
  text-decoration: none;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
/* a text link in drake, the size of Requirements beside it: spelt out, without a box */
.dk-full {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: var(--tap);
  padding: 0 0.2rem 0 0.7rem;
  color: var(--color-drake);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.02em;
  text-decoration: none;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-full svg {
  flex: none;
}
.dk-req-btn svg,
.dk-full svg {
  width: 1.15rem;
  height: 1.15rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.dk-full .dk-discord {
  width: 1.45rem;
  height: 1.45rem;
  fill: currentColor;
  stroke: none;
}
.dk-caret {
  width: 0.45rem;
  height: 0.45rem;
  margin: -0.2rem 0 0 0.2rem;
  border-right: 1.6px solid currentColor;
  border-bottom: 1.6px solid currentColor;
  transform: rotate(45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dk-req-btn[aria-expanded='true'] {
  color: var(--color-bone);
}
.dk-req-btn[aria-expanded='true'] .dk-caret {
  transform: rotate(-135deg);
  margin-top: 0.25rem;
}
.dk-req-panel {
  padding: 0.9rem 1rem;
  border: 1px solid color-mix(in srgb, var(--color-ash) 80%, transparent);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.22);
}
/* the current run (or the progress): a title with its gold lozenge, the team beside it */
.dk-checks {
  display: grid;
  gap: 0.9rem;
}
.dk-checks-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.6rem 1.2rem;
}
.dk-checks.dk-panel {
  display: block;
}
.dk-checks.dk-panel > .dk-checks-head:not(:has(*)) {
  display: none;
}
.dk-checks-head:empty {
  display: none;
}
/* under the card's name, never louder than it */
.dk-run-title {
  display: flex;
  align-items: center;
  min-height: 2.25rem;
  gap: 0.65rem;
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-base);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dk-diamond {
  flex: none;
  width: 0.45rem;
  height: 0.45rem;
  background: var(--color-averland);
  transform: rotate(45deg);
}
.dk-same {
  flex: 1 1 18rem;
  max-width: 34rem;
  display: grid;
  gap: 0.45rem;
}
.dk-same > .dk-crew-field {
  max-width: none;
}
.dk-crew-field {
  flex: 1 1 18rem;
  max-width: 34rem;
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
}
.dk-crew-field > :last-child {
  flex: 1;
  min-width: 0;
}
/* the team beside the run's title as one field: the names as small chips, the input after them, all wrapping inside */
.dk-crew-field :deep(.dk-team) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  min-height: 2.75rem;
  padding: 0.3rem 0.4rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  background: rgba(0, 0, 0, 0.25);
}
.dk-crew-field :deep(.dk-team:focus-within) {
  border-color: color-mix(in srgb, var(--color-drake) 60%, transparent);
}
.dk-crew-field :deep(.dk-team-list) {
  display: contents;
}
.dk-crew-field :deep(.dk-team-list > li) {
  min-height: 1.9rem;
  padding-left: 0.55rem;
  font-size: var(--text-sm);
}
/* a small x, its tap area larger than it looks */
.dk-crew-field :deep(.dk-team-list button) {
  position: relative;
  width: 1.8rem;
  min-width: 1.8rem;
  height: 1.8rem;
  min-height: 1.8rem;
}
.dk-crew-field :deep(.dk-team-list button)::after {
  content: '';
  position: absolute;
  inset: -0.45rem -0.15rem;
}
.dk-crew-field :deep(.dk-team-field) {
  flex: 1 1 9rem;
  min-width: 9rem;
}
.dk-crew-field :deep(.dk-team-field input) {
  min-height: 1.9rem;
  padding: 0.2rem 0.4rem;
  border: 0;
  background: transparent;
  box-shadow: none;
  outline: none;
}
.dk-team-ico {
  flex: none;
  margin-top: 0.55rem;
  width: 1.7rem;
  height: 1.7rem;
  fill: var(--color-pewter);
}
.dk-ops-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
}
.dk-ops-t {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dk-ops-n {
  font-size: var(--text-sm);
  color: var(--color-pewter);
}
.dk-ops-n .dk-sec-n {
  color: var(--color-bone);
  letter-spacing: 0;
}
.dk-segs {
  display: flex;
  gap: 0.3rem;
  margin: 0.45rem 0 0.6rem;
}
.dk-segs > span {
  flex: 1;
  height: 0.35rem;
  border-radius: 1px;
  background: color-mix(in srgb, var(--color-ash-2) 70%, transparent);
  transition: background-color var(--dur-state) var(--ease-forge);
}
.dk-segs > span.on {
  background: var(--color-drake);
  box-shadow: 0 0 6px rgba(89, 214, 108, 0.45);
}
.dk-segs.solid {
  gap: 0;
}
/* an operation: tick, its picture, its name, its report link at the end */
.dk-ops > .dk-row {
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 60%, transparent);
}
.dk-ops .dk-tick {
  align-items: center;
  font-family: var(--font-display);
  font-size: var(--text-md);
  letter-spacing: 0.02em;
  color: var(--color-bone);
  padding-top: 0.35rem;
  padding-bottom: 0.35rem;
}
.dk-ops .dk-box {
  width: 1.15rem;
  height: 1.15rem;
  margin: 0 0.4rem 0 0;
  border-color: var(--color-ash-2);
}
.dk-ops .dk-tick :deep(.dk-emoji) {
  width: 1.7rem;
  height: 1.7rem;
  margin-right: 0.6rem;
  vertical-align: middle;
  object-fit: cover;
  border-radius: var(--radius-sm);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
}
.dk-checks-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
  padding: 0.9rem 0 0.2rem;
  border-top: 1px solid var(--color-ash);
}
.dk-attach {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  margin: 0;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dk-attach.waits {
  color: var(--color-ember);
}
.dk-attach.waits svg {
  stroke: currentColor;
}
.dk-ops-rep {
  color: var(--color-drake);
}
.dk-ask-sum {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.15rem 1rem;
  margin: 0 0 0.4rem;
  font-size: var(--text-sm);
}
.dk-ask-sum dt {
  color: var(--color-smoke);
}
.dk-ask-sum dd {
  margin: 0;
  color: var(--color-bone);
  overflow-wrap: anywhere;
}
.dk-attach svg {
  width: 1.3rem;
  height: 1.3rem;
  fill: none;
  stroke: var(--color-pewter);
  stroke-width: 1.8;
  stroke-linecap: round;
}
.dk-bar-run {
  flex-basis: 100%;
  padding-top: 0;
  border-top: 0;
}
.dk-save svg {
  width: 1.2rem;
  height: 1.2rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linejoin: round;
}
.dk-checks .dk-req-h {
  margin-top: 0.9rem;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 500;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-pewter);
}
.dk-ctr-op {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.dk-ctr-op > select {
  flex: 0 1 12rem;
}
.dk-ctr-op > :last-child {
  flex: 1 1 14rem;
}
.dk-ctr-links > .dk-run-more,
.dk-ctr-links > .dk-field + .dk-field {
  margin-top: 0.6rem;
}

.dk-save-hint {
  flex-basis: 100%;
  margin: 0;
}
/* the folded panels: Your record, Run history (and the checks of a card once granted) */
.dk-panel {
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.18);
}
.dk-panel > :not(summary) {
  margin: 0 1rem;
}
.dk-panel[open] > :last-child {
  margin-bottom: 1rem;
}
.dk-panel-bar {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  min-height: 2.9rem;
  padding: 0 1rem;
  list-style: none;
  cursor: pointer;
}
.dk-panel-bar::-webkit-details-marker {
  display: none;
}
.dk-panel-bar::after {
  content: '';
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  margin: -0.25rem 0.2rem 0 0;
  border-right: 2px solid var(--color-pewter);
  border-bottom: 2px solid var(--color-pewter);
  transform: rotate(45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dk-panel[open] > .dk-panel-bar::after {
  transform: rotate(-135deg);
  margin-top: 0.3rem;
}
.dk-panel-ico {
  flex: none;
  width: 1.35rem;
  height: 1.35rem;
  fill: none;
  stroke: var(--color-averland);
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.dk-panel-t {
  flex: 1;
  font-family: var(--font-display);
  font-size: var(--text-base);
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dk-panel-n {
  color: var(--color-bone);
  font-size: var(--text-sm);
}
.dk-panel[open] > .dk-panel-bar {
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
  margin-bottom: 0.9rem;
}
.dk-body > .dk-panel + .dk-panel {
  margin-top: -0.6rem;
}
@media (hover: hover) and (pointer: fine) {
  .dk-tab:hover,
  .dk-req-btn:hover,
  .dk-full:hover {
    color: var(--color-bone);
  }
  .dk-ops :deep(.dk-rl-btn.add):hover {
    color: var(--color-bone);
  }
  .dk-panel-bar:hover .dk-panel-t {
    color: var(--color-whitehot);
  }
}
@media (max-width: 600px) {
  .dk-head > .dk-pin {
    border-left: 0;
    width: var(--tap);
  }
  .dk-tab {
    padding: 0 0.7rem;
  }
  .dk-tabs-end {
    flex-wrap: wrap;
    margin-left: 0;
  }
  .dk-crew-field {
    max-width: none;
  }
  .dk-bar-run > button {
    flex: 1 1 auto;
    justify-content: center;
  }
  .dk-panel-t {
    font-size: var(--text-md);
    letter-spacing: 0.08em;
  }
  .dk-panel-bar {
    gap: 0.6rem;
    padding: 0 0.8rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dk-segs > span,
  .dk-earn input,
  .dk-caret,
  .dk-panel-bar::after {
    transition: none;
  }
}
@media (max-width: 600px) {
  /* the bars go on a line of their own under medal and name; one kind is label, bar, count on one line */
  .dk-head {
    flex-wrap: wrap;
    row-gap: 0.7rem;
  }
  .dk-prog {
    order: 1;
    flex: 1 1 100%;
    width: auto;
    padding: 0;
  }
  .dk-prog:empty {
    display: none;
  }
  .dk-mt:only-child {
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'l s n';
    column-gap: 1.1rem;
  }
  .dk-mt:only-child > .dk-segs {
    margin: 0;
  }
  .dk-name {
    font-size: 1.1rem;
  }
  .dk-rib {
    width: 5.15rem;
    height: 0.9rem;
  }
  .dk-run-form {
    grid-template-columns: 1fr;
  }
  /* number, date and actions on one line; the team under them */
  .dk-run-line {
    grid-template-columns: auto auto 1fr auto auto;
    row-gap: 0;
  }
  .dk-run-team {
    grid-row: 2;
    grid-column: 1 / -1;
    padding-bottom: 0.5rem;
  }
  /* the automatic note and a rank's date go under their text, in line with it */
  .dk-auto {
    justify-content: flex-start;
    text-align: left;
  }
  .dk-since,
  .dk-auto {
    grid-column: 1 / -1;
    padding: 0 0 0.5rem 1.7rem;
  }
  .dk-blk {
    padding: 0 0.7rem;
  }
  /* a round's score goes under its text; the link stays at the end of the line */
  .dk-row.has-sc {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .dk-row.has-sc .dk-score {
    grid-column: 1;
    grid-row: 2;
    padding: 0 0 0.55rem 1.7rem;
  }
  .dk-blk-hd {
    flex-wrap: wrap;
  }
  .dk-head {
    gap: 0.6rem;
  }
  .dk-medal {
    width: 3rem;
    height: 3rem;
  }
  .dk-medal img {
    width: 2.3rem;
    height: 2.3rem;
  }
}
@media (hover: hover) and (pointer: fine) {
  .dk-run-edit:hover,
  .dk-run-more:hover {
    color: var(--color-bone);
  }
  .dk-links > summary:hover,
  .dk-why > summary:hover,
  .dk-more > summary:hover {
    color: var(--color-bone);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dk-tick:active .dk-box {
    transform: none;
  }
}
/* ---- the card, reworked (user, 2026-12-21) ---- */
/* a tracker inside its card is a tab panel under the tabs, not a card in a card: no frame, no medal (the card shows it) */
.dk-card.is-inside {
  padding: 0;
  border: 0;
  background: none;
  backdrop-filter: none;
}
.dk-card.is-inside > .dk-body {
  margin-top: 0;
  padding-top: 0.2rem;
  border-top: 0;
}
/* a checks head holding only its hidden title takes no gap */
.dk-card.is-inside .dk-checks-head:not(:has(> :not(.dk-run-title))) {
  display: contents;
}
/* one report row: its words stand in the head row above, the fields open under it; the row stays for screen readers */
.dk-card.is-one .dk-row > .dk-lead {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.dk-card.is-one .dk-row::before {
  display: none;
}
/* the end of a tracker: Write, Completed and the star in one line, at the rows' text edge, the hint under them */
.dk-in-bar {
  display: grid;
  gap: 0.5rem;
  padding: 0.9rem 0 0 1.7rem;
  border-top: 0;
}
.is-shell .dk-in-bar {
  padding-left: 2.3rem;
}
/* label, fields and Write on one edge, the text edge of the notes above */
.dk-card.is-one .dk-route .dk-row > .dk-links {
  padding-left: 0;
}
.dk-card.is-one .dk-route .dk-row > .dk-links > .dk-row-links {
  padding-bottom: 0;
}
.is-shell .dk-card.is-one .dk-in-bar {
  padding: 0.5rem 0 0;
}
@media (max-width: 600px) {
  /* the phone's row lays its lead out as contents: hidden, it needs a box of its own again */
  .dk-card.is-one :is(.dk-solo, .dk-blk) > .dk-row {
    padding-left: 0;
  }
  .dk-card.is-one :is(.dk-solo, .dk-blk) > .dk-row > .dk-lead {
    display: block;
  }
  .dk-card.is-one :is(.dk-solo, .dk-blk) > .dk-row > .dk-links {
    margin-top: 0;
  }
}
.dk-in-acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem 1.2rem;
}
.dk-in-acts > .dk-pin {
  margin-left: -0.6rem;
}
.dk-in-acts > .dk-pin svg {
  width: 1.3rem;
  height: 1.3rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linejoin: round;
}
.dk-in-acts > .dk-pin.on svg {
  fill: currentColor;
}
.is-earned .dk-in-acts .dk-earn {
  color: var(--color-drake);
}
/* its title over its checks is gone too */
.dk-card.is-inside .dk-checks-head > .dk-run-title {
  display: none;
}
/* the counters as rows of Gameplay Requirements in the shell: the label at the rows' text, the control at the end */
.dk-shell-ctrs > .dk-sec {
  display: grid;
  gap: 0.6rem;
}
.dk-shell-ctrs .dk-sec-title {
  display: none;
}
.dk-shell-ctrs .dk-counters {
  display: grid;
  gap: 0;
}
.dk-shell-ctrs .dk-count {
  justify-content: space-between;
  min-height: 2.8rem;
  padding: 0.4rem 0 0.4rem 2.3rem;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
.dk-shell-ctrs .dk-count-label {
  margin-right: auto;
  font-family: var(--font-sans);
  font-size: var(--text-base);
  color: var(--color-bone);
}
.dk-shell-ctrs .dk-ctr-links {
  margin-left: 2.3rem;
}
/* hidden by a fold or a tab, whatever display the element has */
.dk-sec [hidden] {
  display: none !important;
}
/* a group met in full: its head is the button that unfolds it */
.dk-req-fold {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  min-height: var(--tap);
  margin: -0.4rem 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-req-fold .dk-sec-n {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: max(var(--text-xs), var(--text-floor));
}
.dk-req-met {
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  font-weight: 400;
  letter-spacing: normal;
  text-transform: none;
  color: var(--color-drake);
}
.dk-req-fold[aria-expanded='true'] .dk-caret {
  margin-top: 0.2rem;
  transform: rotate(-135deg);
}
/* Automatic and +n more inside a row: as tall as a line of its text, the hit area still a full tap */
.dk-row .dk-why > summary,
.dk-row .dk-more > summary {
  position: relative;
  min-height: 1.3rem;
}
.dk-row .dk-why > summary::before,
.dk-row .dk-more > summary::before {
  content: '';
  position: absolute;
  inset: -0.75rem -0.35rem;
}
/* what ticks a row stands level with the row's first line, not in the middle of its two */
.dk-row > .dk-auto {
  align-self: start;
  padding-top: 0.5rem;
}
@media (hover: hover) and (pointer: fine) {
  .dk-req-fold:hover {
    color: var(--color-bone);
  }
}
@media (max-width: 600px) {
  /* a requirement on a phone: its text across the whole width, then one line with everything about it (its cards,
     Automatic and what proves it, its report), where three lines stood */
  :is(.dk-solo, .dk-blk) > .dk-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 0.9rem;
    padding-left: 1.7rem;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-lead {
    display: contents;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-lead > .dk-tick {
    flex: 1 0 100%;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > :is(.dk-auto, .dk-since, .dk-score) {
    flex: 0 1 auto;
    justify-content: flex-start;
    padding: 0 0 0.45rem;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-lead > :is(.dk-goto, .dk-why) {
    margin-bottom: 0.45rem;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > :is(.dk-row-who, .dk-links) {
    flex: 1 0 100%;
    padding-left: 0;
  }
  .is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row > .dk-over {
    margin-left: 0;
  }
  /* the reports' fold sits close under its text: its summary is a full tap tall already */
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-links {
    margin-top: -0.55rem;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-trials {
    flex: 1 0 100%;
    margin-left: -1.7rem;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-trks {
    flex: 1 0 100%;
    margin-left: 0;
  }
  :is(.dk-solo, .dk-blk) > .dk-row.is-trk {
    padding-left: 0;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-maps {
    flex: 1 0 100%;
    margin-left: 0;
  }
  :is(.dk-solo, .dk-blk) > .dk-row > .dk-rl {
    margin-bottom: 0.45rem;
  }
  /* many tabs (Sergeant-at-Arms' nine trackers): one strip that scrolls sideways, edge to edge, not five rows */
  .dk-row-tabs.many {
    flex-wrap: nowrap;
    justify-content: flex-start;
    margin-inline: -1rem;
    padding-inline: 0.5rem;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
  }
  .dk-row-tabs.many > .dk-tab {
    flex: none;
    white-space: nowrap;
  }
  .dk-row-tabs.many > .dk-tab.on::after {
    bottom: 0;
  }
}
/* ---- the route (user, 2026-12-22): every requirement a station on one rail that ends at Write ---- */
/* the rail runs through the tick boxes' centre (0.55rem in), from the first station down; everything else stands right of it */
.dk-route {
  --rail: color-mix(in srgb, var(--color-ash-2) 80%, transparent);
  position: relative;
  display: grid;
  gap: 1.1rem;
}
.dk-route::before {
  content: '';
  position: absolute;
  left: calc(0.55rem - 1px);
  top: 1rem;
  bottom: 0;
  width: 2px;
  background: var(--rail);
}
/* a station's node: hollow while open, gold once met, an ember ring on the one that is next */
.dk-node,
.dk-route :is(.dk-solo, .dk-blk) > .dk-row .dk-lead > .dk-tick > .dk-box {
  position: relative;
  z-index: 1;
  width: 1.1rem;
  height: 1.1rem;
  border: 2px solid var(--color-ash-2);
  border-radius: 50%;
  background: var(--color-basalt-2);
}
.dk-node.done,
.dk-route :is(.dk-solo, .dk-blk) > .dk-row.on .dk-lead > .dk-tick > .dk-box {
  border-color: var(--color-gold);
  background: var(--color-gold);
  box-shadow: inset 0 0 0 3px var(--color-basalt-2);
}
.dk-node.now,
.dk-route :is(.dk-solo, .dk-blk) > .dk-row.now:not(.on) .dk-lead > .dk-tick > .dk-box {
  border-color: var(--color-ember);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-ember) 22%, transparent);
}
/* the station heads: the operations, and a group of requirements; their count beside them, no bar under them */
.dk-route .dk-st-ops > .dk-ops-head,
.dk-route .dk-req-h {
  position: relative;
  align-items: center;
  justify-content: flex-start;
  gap: 0.8rem;
  min-height: 2rem;
  margin: 0;
  padding-left: 1.7rem;
}
.dk-route .dk-ops-head > .dk-node {
  position: absolute;
  left: 0;
  top: calc(50% - 0.55rem);
}
.dk-route .dk-st-ops .dk-ops-t,
.dk-route .dk-req-h {
  font-family: var(--font-display);
  font-size: var(--text-base);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dk-route .dk-st-ops .dk-ops-n {
  margin-left: auto;
}
.dk-route .dk-ful,
.dk-route .dk-ful-segs {
  margin-left: 1.7rem;
}
.dk-route .dk-ful-segs {
  margin-bottom: 0.4rem;
}
/* the trackers one under another on their own line: a head each, folded until opened */
/* under the row they meet, right of the card's rail, on a line of their own */
.dk-row > .dk-trks {
  grid-column: 1 / -1;
  margin: 0 0 0.6rem 1.7rem;
}
.dk-row.is-trk > :not(.dk-trks) {
  display: none;
}
.dk-row.is-trk > .dk-trks {
  margin: 0;
}
/* a Siege row's maps: two choices under its text, drawn as operations are (picture, name in the display face) */
.dk-row > .dk-maps {
  grid-column: 1 / -1;
  margin: 0 0 0.5rem 1.7rem;
}
.dk-from {
  margin: 0.3rem 0 0.4rem;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
/* a build post linked twice (Praeceptor): counted once */
.dk-from.dk-twin-note {
  grid-column: 1 / -1; /* under the fields, the whole width */
  margin: 0;
  color: var(--color-ember);
}
.dk-from a {
  color: var(--color-drake);
}
.dk-from-warn {
  color: var(--color-ember-light);
  font-size: max(var(--text-xs), var(--text-floor));
}
.dk-run-maps {
  margin: 0.6rem 0 0.2rem;
}
.dk-row.is-trk::before {
  display: none;
}
/* hairlines part the points only, never a point's own lines: they stand in its frame (user, 2026-12-25) */
.dk-route :is(.dk-solo, .dk-blk) > .dk-row.is-sub::before {
  display: none;
}
.dk-trk.is-sub > .dk-trk-head {
  min-height: 2.4rem;
  border-bottom-color: transparent;
}
/* in the new design a row that heads its tracker keeps its hairline, as any row (user, 2026-12-25) */
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row.is-trk::before {
  display: block;
}
.dk-trk {
  position: relative;
}
.dk-trk::before {
  content: '';
  position: absolute;
  left: calc(0.55rem - 1px);
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--rail);
}
.dk-trk:first-of-type::before {
  top: 1.4rem;
}
.dk-trk:last-of-type::before {
  bottom: auto;
  height: 1.4rem;
}
.dk-trk:only-of-type::before {
  display: none;
}
.dk-trk-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
  min-height: 2.8rem;
  padding: 0 0.2rem 0 1.7rem;
  border: 0;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
  background: none;
  color: var(--color-bone);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-trk-head > .dk-node {
  position: absolute;
  left: 0;
  top: calc(50% - 0.55rem);
}
.dk-trk-name {
  font-family: var(--font-display);
  font-size: var(--text-base);
  letter-spacing: 0.04em;
}
/* a row's own words as its tracker's head (trk): the rows' type, not a tracker's name */
.dk-trk-name.is-text {
  flex: 1;
  min-width: 0;
  padding: 0.55rem 0;
  font-family: inherit;
  letter-spacing: normal;
}
.dk-trk-head > :is(.dk-sec-n, .dk-trk-act) {
  flex: none;
  white-space: nowrap;
}
.dk-trk-head > .dk-sec-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-smoke);
}
.dk-trk-head > .dk-sec-n.full {
  color: var(--color-gold);
}
/* folded, and saying so: Open and a caret at the end of every head */
.dk-trk-act {
  margin-left: auto;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--color-drake);
}
.dk-trk-head > .dk-caret {
  margin-right: 0.3rem;
  color: var(--color-drake);
}
.dk-trk-head[aria-expanded='true'] > .dk-caret {
  margin-top: 0.2rem;
  transform: rotate(-135deg);
}
.dk-trk-head[aria-expanded='true'] .dk-trk-act {
  color: var(--color-smoke);
}
.dk-trk-body {
  padding: 0.9rem 0 1.2rem 1.7rem;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
/* in the new design under its head as its notes stand (user, 2026-12-25): on their side line, at their indent */
.is-shell .dk-trk-body {
  margin: 0 0 0 2.3rem;
  padding: 0.2rem 0 0.9rem 1.1rem;
  border-bottom: 0;
  border-left: 1px solid var(--color-ash);
}
/* its notes and its fields on one side line, unbroken (user, 2026-12-25: two pieces looked offset) */
.is-shell .dk-trk.open > .dk-over {
  margin-bottom: 0;
  padding-bottom: 0.6rem;
}
/* a company's tracker stands 1.7rem further in, as a line of its row: its side line where every other stands */
.is-shell .dk-trk.is-sub .dk-trk-body {
  margin-left: 0.6rem;
}
/* open, its head runs into the side line: no rule across it */
.is-shell .dk-trk.open > .dk-trk-head {
  border-bottom-color: transparent;
}
@media (hover: hover) and (pointer: fine) {
  .dk-trk-head:hover .dk-trk-name {
    color: var(--color-whitehot);
  }
}
/* a group met in full is one gold station */
.dk-route .dk-req-h:has(> .dk-req-fold)::before {
  content: '';
  position: absolute;
  z-index: 1;
  left: 0;
  top: calc(50% - 0.55rem);
  width: 1.1rem;
  height: 1.1rem;
  box-sizing: border-box;
  border: 2px solid var(--color-gold);
  border-radius: 50%;
  background: var(--color-gold);
  box-shadow: inset 0 0 0 3px var(--color-basalt-2);
}
.dk-route .dk-req-h:has(> .dk-req-fold) {
  color: var(--color-gold);
}
.dk-route .dk-req-h:has(> .dk-req-fold[aria-expanded='false']) + * {
  margin-top: 0;
}
/* what the operations ask, the operations, and what they lack: inside their station, right of the rail */
.dk-route .dk-st-ops > :not(.dk-ops-head) {
  margin-left: 1.7rem;
}
.dk-route .dk-st-ops > .dk-attach {
  margin-top: 0.4rem;
}
/* a post's paragraph and its rows: no plate on the route, the paragraph a quiet line over its stations */
.dk-route .dk-blk {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
}
.dk-route .dk-blk-hd {
  padding: 0.7rem 0 0.35rem 1.7rem;
  border-bottom: 0;
}
.dk-route .dk-row-tabs,
.dk-route .dk-row > .dk-trials {
  margin-left: 1.7rem;
}
/* a row's hairline starts right of the rail */
.dk-route :is(.dk-solo, .dk-blk) > .dk-row {
  position: relative;
  border-top: 0;
}
.dk-route :is(.dk-solo, .dk-blk) > .dk-row::before {
  content: '';
  position: absolute;
  left: 1.7rem;
  right: 0;
  top: 0;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
.dk-route :is(.dk-req-h, .dk-blk-hd) + .dk-row::before,
.dk-route .dk-req-h + .dk-solo > .dk-row::before,
.dk-route .dk-st-reqs > .dk-solo:first-child > .dk-row::before {
  border-top: 0;
}
/* the shell (the Apothecarion cards without verify, user 2026-12-23): its route as the detail views draw their lines: no rail, a
   status circle (grey ring, green with a tick once met) and their size of text */
.is-shell .dk-route::before,
.is-shell .dk-trk::before {
  display: none;
}
.is-shell .dk-node,
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row .dk-lead > .dk-tick > .dk-box {
  display: grid;
  place-items: center;
  flex: none;
  width: 22px;
  height: 22px;
  border: 1.7px solid var(--color-faint);
  background: none;
  box-shadow: none;
}
.is-shell .dk-node.done,
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row.on .dk-lead > .dk-tick > .dk-box {
  border-color: var(--color-drake);
  background: var(--color-drake);
  box-shadow: none;
}
.is-shell .dk-node.done::after,
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row.on .dk-lead > .dk-tick > .dk-box::after {
  content: '';
  width: 5px;
  height: 10px;
  margin-top: -2px;
  border: solid var(--color-drake-deep);
  border-width: 0 2.5px 2.5px 0;
  transform: rotate(45deg);
}
.is-shell .dk-node.now,
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row.now:not(.on) .dk-lead > .dk-tick > .dk-box {
  border-color: var(--color-faint);
  box-shadow: none;
}
.is-shell .dk-route .dk-tick {
  gap: 0.9rem;
  font-size: var(--text-base);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.is-shell .dk-route .dk-lead {
  padding-left: 2.3rem;
}
/* what the post says of a row, under its line and over its fields (user, 2026-12-24): read only, at the rows' size */
.dk-row > .dk-over,
.dk-trk > .dk-over {
  grid-column: 1 / -1;
  flex: 1 0 calc(100% - 2.3rem); /* a line of its own on a phone; it grows to what its indent leaves */
  min-width: 0;
  margin: 0 0 0.6rem 1.7rem;
  padding: 0 0 0 1.1rem;
  border-left: 1px solid var(--color-ash);
  list-style: none;
  font-size: var(--text-base);
  line-height: 1.5;
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.dk-over li + li {
  margin-top: 0.3rem;
}
.dk-over :deep(b) {
  color: var(--color-bone);
}
.is-shell .dk-route .dk-row > .dk-over,
.is-shell .dk-route .dk-trk > .dk-over {
  margin-left: 2.3rem;
}
/* a group of operations under its foe row (user, 2026-12-24): the heading a little apart from the group before it */
/* as large as the requirement rows, not a small block heading (user, 2026-12-24) */
.dk-op-grp {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin: 0.9rem 0 0.15rem;
  font-size: var(--text-base);
  line-height: 1.45;
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.is-shell .dk-blk-hd {
  font-size: var(--text-base);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
/* a stage of a contest or a trial with its rules under it (Company Champion, Ancient): a heading of its own, a step under the panel's (user, 2026-12-28) */
.is-shell .dk-route .dk-blk-hd.is-stage {
  margin-top: 0.9rem;
  padding-top: 0.5rem;
  padding-bottom: 0.5rem;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--color-bone);
}
/* a mode's lead over its rows (the Deathwatch's Siege Mode), as the Custom Stratagems lead over the operations: one flow */
.is-shell .dk-route .dk-blk-hd.is-lead {
  margin: 1.2rem 0 0.4rem;
  padding: 2px 0 2px 16px;
  border-left: 3px solid var(--color-gold);
}
.is-shell .dk-route .dk-blk-hd.is-lead:has(+ .dk-blk-lines) {
  margin-bottom: 0;
}
/* its lines, in the same quote, as the lead's under the Custom Stratagems line */
.dk-blk-lines {
  display: grid;
  gap: 6px;
  margin: 0 0 0.6rem;
  padding: 8px 0 4px 34px;
  border-left: 3px solid var(--color-gold);
  list-style: none;
  font-size: var(--text-md);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.dk-blk-lines li {
  position: relative;
}
.dk-blk-lines li::before {
  content: '';
  position: absolute;
  left: -16px;
  top: 0.62em;
  width: 6px;
  height: 6px;
  background: var(--color-gold);
  transform: rotate(45deg);
}
.dk-blk-lines :deep(b) {
  color: var(--color-bone);
}
.dk-route .dk-blk-lines + .dk-row::before {
  border-top: 0;
}
/* notes under a tracker's head: its rule would cut across their side line */
.dk-trk-head:has(+ .dk-over) {
  border-bottom-color: transparent;
}
.dk-trk.is-sub .dk-node {
  display: none;
}
.dk-trk.is-sub .dk-trk-name {
  flex: 1;
  min-width: 0;
  white-space: nowrap; /* a company's name is short: one line, even on a phone */
}
.dk-trk.is-sub .dk-trk-name :deep(.dk-text) {
  white-space: nowrap;
}
/* no circle: the name in line with the rows' text */
.dk-trk.is-sub .dk-trk-head {
  padding-left: 0.6rem;
}
/* a line of the row above it: no circle, its text in line with that row's */
.dk-row.is-sub .dk-lead > .dk-tick > .dk-box,
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row.is-sub .dk-lead > .dk-tick > .dk-box {
  visibility: hidden;
}
.dk-row.is-sub .dk-tick {
  cursor: default;
}
.dk-op-grp > .dk-sec-n {
  flex: none;
}
/* a trial's foe counts in its head, in line with its count */
.dk-op-grp.dk-op-foe {
  display: inline;
  margin: 0;
  font-size: inherit;
  color: inherit;
  white-space: nowrap;
}
.dk-route .dk-st-ops .dk-ops-t {
  white-space: nowrap; /* "Trial 1" stays one word on a phone */
}
.dk-op-foe :deep(.dk-text) {
  white-space: nowrap;
}
/* a trial's words under its heading, with the gold line of a lead (user, 2026-12-26) */
.dk-route .dk-st-ops > .dk-ops-hd.is-quote,
.dk-route .dk-row.is-trial > .dk-over {
  display: block;
  margin: 14px 0 6px;
  padding: 2px 0 2px 16px;
  border-left: 3px solid var(--color-gold);
  border-bottom: 0;
}
.dk-route .dk-row.is-trial > .dk-over {
  margin-left: 2.3rem;
}
/* Trial 2 as large as Trial 1's head */
.dk-row.is-trial .dk-tick > span:last-child {
  font-family: var(--font-display);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dk-op-grp.on .dk-sec-n {
  color: var(--color-drake);
}
/* the shell's operations set off from the rows after them (user, 2026-12-24) */
.is-shell .dk-route .dk-st-ops:not(:last-child) {
  padding-bottom: 0.9rem;
  border-bottom: 1px solid var(--color-ash);
}
.is-shell .dk-route .dk-lead > .dk-tick {
  margin-left: calc(-0.6rem - 2.3rem);
}
.is-shell .dk-route .dk-st-ops > .dk-ops-head,
.is-shell .dk-route .dk-req-h,
.is-shell .dk-route .dk-blk-hd,
.is-shell .dk-trk-head {
  padding-left: 2.3rem;
}
.is-shell .dk-route :is(.dk-solo, .dk-blk) > .dk-row::before {
  left: 2.3rem;
}
.is-shell .dk-route .dk-st-ops > :not(.dk-ops-head),
.is-shell .dk-route .dk-ful,
.is-shell .dk-route .dk-ful-segs,
.is-shell .dk-route .dk-row-tabs {
  margin-left: 2.3rem;
}
.is-shell .dk-route .dk-ops-head > .dk-node,
.is-shell .dk-trk-head > .dk-node {
  top: calc(50% - 11px);
}
/* the end of the route: Write, on a diamond, joined to the rail */
.dk-route + .dk-checks-foot {
  border-top: 0;
  padding-top: 0;
}
.dk-route + .dk-checks-foot > .dk-bar {
  position: relative;
  padding-top: 0;
  padding-left: 1.7rem;
  border-top: 0;
}
.dk-route + .dk-checks-foot > .dk-bar::before {
  content: '';
  position: absolute;
  z-index: 1;
  left: 0.2rem;
  top: 1rem;
  width: 0.7rem;
  height: 0.7rem;
  border: 2px solid var(--color-ember);
  background: var(--color-ember-ink);
  transform: rotate(45deg);
}
.dk-route + .dk-checks-foot > .dk-bar::after {
  content: '';
  position: absolute;
  left: calc(0.55rem - 1px);
  top: -1rem;
  height: 2.3rem;
  width: 2px;
  background: var(--color-ash-2);
}
.dk-route + .dk-checks-foot > .dk-save-hint {
  padding-left: 1.7rem;
}
.dk-vh {
  position: absolute !important;
  width: 1px;
  height: 1px;
  min-height: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 600px) {
  .dk-route .dk-row > .dk-trials {
    margin-left: 0;
  }
  .dk-route + .dk-checks-foot > .dk-bar::before {
    top: 1.03rem;
  }
}
</style>
