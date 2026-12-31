<script setup>
// The Personal Docket: a Legion member's own service record. The page shows and edits; the store saves to the
// server, which checks every read and write against Discord again (server/src/docketHandler.js).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../stores/auth'
import { placeOf } from '../lib/docket/backup'
import { isScored, placesOf } from '../lib/docket/draft'
import { useDocket } from '../stores/docket'
import { useRoster } from '../stores/roster'
import { needsRoster } from '../lib/docket/team'
import { CATS, NAVG, RANK_TIER } from '../lib/docket/catalogue'
import { nextMissing, readyToSubmit, stepsOf } from '../lib/docket/next'
import { ALL, BY, BY_CLASS, familyOf, ownCompany } from '../lib/docket/rules'
import { search } from '../lib/docket/search'
import { scrollBehavior } from '../lib/motion'
import PageHeader from '../components/PageHeader.vue'
import SectionTitle from '../components/SectionTitle.vue'
import StatePanel from '../components/StatePanel.vue'
import DocketCard from '../components/docket/DocketCard.vue'
import DocketChart from '../components/docket/DocketChart.vue'
import legionHierarchy from '../assets/docket/legion-hierarchy.jpg'
import DocketGuide from '../components/docket/DocketGuide.vue'
import DocketProfile from '../components/docket/DocketProfile.vue'
import DocketRack from '../components/docket/DocketRack.vue'
import DocketPost from '../components/docket/DocketPost.vue'
import DocketSettings from '../components/docket/DocketSettings.vue'
import DocketDraconis from '../components/docket/DocketDraconis.vue'
import DocketOverview from '../components/docket/DocketOverview.vue'
import DocketSearch from '../components/docket/DocketSearch.vue'

const auth = useAuth()
const docket = useDocket()
const route = useRoute()
const router = useRouter()

// places in the record in the page's words: "Irae Draconis (note)", a contest row "Company Ancient (Heldrake slain)"
const say = (places) => [
  ...new Set(
    places.map((place) => {
      const [name, what] = placeOf(...place)
      return what ? `${name} (${what})` : name
    }),
  ),
]
const SHOWN = 8 // a backup may have changed every card
const changed = computed(() => {
  const all = say(placesOf(docket.draft?.changes ?? {}))
  return all.slice(0, SHOWN).join(', ') + (all.length > SHOWN ? ` and ${all.length - SHOWN} more` : '')
})
// what another device changed too: a contest row asks for its tick again, anything else is replaced
const isRow = ([k, field, row]) => field === 'rs' && isScored(k, row)
const clashes = computed(() => say(docket.clashes.filter((c) => !isRow(c))))
const rowClashes = computed(() => say(docket.clashes.filter(isRow)))

// the account, not only whether there is one: another one's record is loaded afresh (the store keeps them apart)
watch(
  () => auth.member?.id,
  () => docket.load(),
  { immediate: true },
)
// Names kept as typed may hold a comma themselves ("Brother X, 4th Co."): only the roster tells how many recommend the member, or
// make a tracker's pair (members), so it is asked for once, before the Overview counts them wrong. Mentions need none.
const unsure = computed(
  () =>
    docket.status === 'ready' &&
    Object.entries(docket.record).some(([k, x]) => Object.values(x?.rn ?? {}).some(needsRoster) || (!!BY[k]?.members && needsRoster(x?.team))),
)
watch(unsure, (want) => {
  const roster = useRoster()
  if (want && !roster.roster && roster.status !== 'loading') roster.load(auth.token)
})
// Hiding or leaving the page saves what is still waiting.
const flushIfHidden = () => document.visibilityState === 'hidden' && docket.flush(true)
// Ctrl+Z (Cmd+Z) outside a text field undoes the last change, like the Undo button.
function onKey(ev) {
  const t = ev.target
  if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 'z' || ev.shiftKey) return
  if (t.closest?.('input, textarea, select, [contenteditable]')) return
  if (docket.undoLast()) ev.preventDefault()
}
onMounted(() => {
  document.addEventListener('visibilitychange', flushIfHidden)
  document.addEventListener('keydown', onKey)
  for (const type of ['keydown', 'pointerdown']) document.addEventListener(type, act, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', flushIfHidden)
  document.removeEventListener('keydown', onKey)
  for (const type of ['keydown', 'pointerdown']) document.removeEventListener(type, act, true)
  docket.flush(true)
})

const CAT_BY = Object.fromEntries(CATS.map((c) => [c[0], c]))
// Guide, Overview and the Draconis Medals sit in a bar over the page, like the Armoury's categories; the
// honour groups run down the side, Ranks first.
const TOP = ['Guide', 'Overview', 'Draconis Medals']
const SIDE_FIRST = ['Ranks']
const TOP_TABS = TOP.map((g) => NAVG.find((x) => x[0] === g)).map(([g, tabs]) => [tabs[0][0], g])
// on a phone the three share one row: a long name shows a short one there (the full one stays for screen readers)
const BRIEF = { 'Draconis Medals': 'Medals' }
// every honour group sits under one "Accolades" row, a group of several tabs as a nest in it
// (the personal deeds are no honours: they stand on their own after it)
const SIDE_LAST = ['Personal Deeds']
const HONOURS = NAVG.filter(([g]) => ![...TOP, ...SIDE_FIRST, ...SIDE_LAST, 'Settings'].includes(g))
const SIDE = [
  ...SIDE_FIRST.map((g) => NAVG.find((x) => x[0] === g)).filter(Boolean),
  ['Accolades', HONOURS.flatMap(([, tabs]) => tabs)],
  ...SIDE_LAST.map((g) => NAVG.find((x) => x[0] === g)).filter(Boolean),
]
// Tabs gathered one level deeper in the side list: the specialty ranks sit under "Specialties" in Ranks.
const NESTS = [
  ['Specialties', ['rkreclusiam', 'rkapothecarion', 'rkarmoury', 'rklibrarium']],
  ...HONOURS.filter(([, tabs]) => tabs.length > 1).map(([g, tabs]) => [g, tabs.map(([id]) => id)]),
]
const SIDE_OF = Object.fromEntries(SIDE.flatMap(([g, tabs]) => tabs.map(([id]) => [id, g])))
// A group's tabs as side-list rows: a tab, or a nest (at its first tab's place) that opens while one of its tabs is shown.
const subRows = (tabs) =>
  tabs.flatMap(([id, label]) => {
    const nest = NESTS.find(([, ids]) => ids.includes(id))
    if (!nest) return [{ id, label }]
    if (nest[1][0] !== id) return []
    const inner = tabs.filter(([t]) => nest[1].includes(t))
    return [{ nest: nest[0], tabs: inner, open: nest[1].includes(tab.value) && !q.value }]
  })
const TABS = NAVG.flatMap(([, tabs]) => tabs.map(([id]) => id))
const GROUP_OF = Object.fromEntries(NAVG.flatMap(([g, tabs]) => tabs.map(([id]) => [id, g])))
const CAT_OF = Object.fromEntries(CATS.flatMap(([id, , secs]) => secs.flatMap((s) => s[2]).map((a) => [a.k, id])))
const tab = computed(() => (TABS.includes(route.params.tab) ? route.params.tab : 'overview'))
const group = computed(() => SIDE_OF[tab.value])
// push: an entry of its own in the history, for Back (Phase 10.1); every other change of tab takes the place of the last
const go = (id, push) => router[push ? 'push' : 'replace']({ name: 'docket', params: { tab: id === 'overview' ? undefined : id } })

const FILTERS = [
  ['all', 'All'],
  ['earned', 'Earned'],
  ['prog', 'In progress'],
  ['open', 'Open'],
  ['ready', 'Ready to submit'],
]
const filter = ref('all')
// A tab of six cards or fewer is seen at a glance: no filter bar there, and none applied (user, 2026-12-20; the Draconis medals,
// counted and never earned or begun, among them). The one picked stays for the tabs that have the bar, and the search uses it.
// Nor on a tab of ranks: the line you hold is seen there anyway, and the Overview has Ready and Tracked (user, 2026-12-28).
const FILTER_FROM = 7
const filterable = computed(() => {
  const items = CAT_BY[tab.value]?.[2].flatMap((s) => s[2]) ?? []
  return !!q.value || (items.length >= FILTER_FROM && !items.every((a) => a.track === 3))
})
const by = computed(() => (filterable.value ? filter.value : 'all'))
// Not a status of its own: worked out from the next step. Each of these cards stands by itself, a class or a tracker too, as
// each has its own post to write.
const ready = computed(() => by.value === 'ready' && new Set(readyToSubmit(stepsOf(docket)).map((x) => x.a.k)))
const q = ref('')
const open = ref('') // one card at a time
// Irae Draconis and Numquam Amicus by class have no cards of their own: an open one stands in its accolade's place (the
// card's class row swaps them)
const BY_MAIN = Object.fromEntries(BY_CLASS.map((f) => [f[0].k, f]))
const shownIn = (a) => (!ready.value && BY_MAIN[a.k]?.find((x) => x.k === open.value)) || a
// the class row of a card under Ready to submit: the class asked for stands among all cards
const swap = (k) => (ready.value ? gotoCard(k) : (open.value = k))
async function toggle(k) {
  const a = (!ready.value && familyOf(k)?.[0]) || { k }
  const top = () => document.getElementById('card-' + shownIn(a).k)?.getBoundingClientRect().top ?? 0
  const before = top()
  open.value = open.value === k ? '' : k
  await nextTick()
  window.scrollBy({ top: top() - before, behavior: 'instant' }) // a card closing above must not move this one away
}
// alone: by its own state, not by one of its classes (search: a hit on the accolade's own operation goes to it only so)
const matches = (a, alone = false) => {
  if (ownCompany(a, docket.rules.S)) return false // Sergeant-at-Arms: no tracker for your own company
  if (by.value === 'all') return true
  if (!alone && BY_MAIN[a.k]?.slice(1).some((x) => matches(x))) return true // one of its classes
  if (by.value === 'prog' && ALL.some((x) => x.in === a.k && matches(x))) return true // a begun tracker inside it
  const s = docket.rules.status(a)
  return s === by.value || (by.value === 'open' && (s === 'sup' || s === 'passed'))
}
// A ribbon in the rack opens its card on its tab.
// A tab from the bar, the side list or the overview: the page stays where it is (the router leaves Docket tabs alone),
// unless the list's top has scrolled away, then it comes back to the top of the list.
const layout = ref(null)
async function pick(id) {
  q.value = ''
  links.value = null
  // to the Overview from a card of the mission plan: the entry that card took is given back, so that Back leaves in one step
  if (id === 'overview' && plan.value && router.options.history.state.back === router.resolve({ name: 'docket' }).fullPath) return router.back()
  await go(id) // the new tab is drawn once the route has changed
  await nextTick()
  if (layout.value && layout.value.getBoundingClientRect().top < 0) layout.value.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
}
// at: a field of the card (its data-at), or the notice about changes that wait ('conflict').
const notice = ref(null)
// flow: the place in the missing links it leads to; any other way to a card ends going through them.
// the Draconis tab's view (DocketDraconis): its medal cards stand under Medals earned only
const dmView = ref('report')
async function gotoCard(k, at, push, flow = null) {
  if (at === 'conflict' && notice.value) return show(notice.value)
  const tracker = /^in:(\w+):(.+)$/.exec(at || '') // a field in a tracker inside the card (nextStep: a report the card lists)
  if (tracker) return gotoCard(tracker[1], tracker[2], push, flow)
  links.value = flow
  q.value = ''
  filter.value = 'all' // it may hide the card
  const { in: parent } = BY[k] // a tracker stands inside this card, folded
  open.value = parent || k
  if (CAT_OF[k] === 'draconis') dmView.value = 'medals'
  await go(CAT_OF[k], push) // the new tab is drawn once the route has changed
  await nextTick()
  return into(k, at, parent)
}
// Into an open card k (a tracker inside its parent, which opens it): the field at, else its head.
async function into(k, at, parent) {
  // a tracker inside its card stands folded there: open it (a second click would fold it again)
  const host = BY[k]?.in // the search hands only whether the card stands in another (a class in its accolade's too)
  if (host) {
    const head = document.getElementById('card-' + host)?.querySelector(`[data-tab-btn="${k}"]`)
    const group = head?.closest('[data-group][hidden]')?.dataset.group
    if (group)
      document
        .getElementById('card-' + host)
        .querySelector(`[data-fold="${group}"]`)
        ?.click()
    if (head?.getAttribute('aria-expanded') === 'false') head.click()
    await nextTick()
  }
  const el = document.getElementById('card-' + k)
  if (!el) return
  if (parent) el.querySelector('button.dk-open[aria-expanded="false"]')?.click()
  await nextTick()
  // a row of a card by company (Company Champion, Ancient) stands only under its own tab: that tab first (Codex 20)
  const row = /^(?:r|rl|rs|rn|sm|ll)-(\d+)/.exec(at || '')?.[1] // a row's field, not an operation's (m-, l-)
  const co = row != null && BY[k]?.req?.some((x) => x?.only) ? el.querySelector(`[data-co-tab="${BY[k].req[row]?.only || 0}"][aria-pressed="false"]`) : null
  if (co) {
    co.click()
    await nextTick()
  }
  // the card's own field, not one of the same name in the tracker open inside it (Sergeant-at-Arms, Company Dragonguard)
  const place = at && [...el.querySelectorAll(`[data-at="${at}"]`)].find((x) => x.closest('.dk-card') === el)
  if (place) {
    for (let d = place.closest('details'); d; d = d.parentElement.closest('details')) d.open = true
    // a row in a tab not shown (Mechadendrite Expert's builds): that tab first
    const tab = place.closest('[data-tab][hidden]')?.dataset.tab
    if (tab != null) {
      el.querySelector(`[data-tab-btn="${tab}"]`)?.click()
      await nextTick()
    }
    // a row in a group met in full, folded: unfold it
    const group = place.closest('[data-group][hidden]')?.dataset.group
    if (group) {
      ;[...el.querySelectorAll('[data-fold]')].find((b) => b.dataset.fold === group && b.closest('.dk-card') === el)?.click()
      await nextTick()
    }
    // a row's link: its field opens from this button, unless it is open already (its first button is Done then)
    if (/^[rl]?l-/.test(at)) place.querySelector('.dk-rl:not(.editing) .dk-rl-btn')?.click()
    await nextTick()
    let field = place.matches('input, button, select') ? place : place.querySelector('input') || place.querySelector('button')
    // a row that is its tracker's head shows only that head: its tick is hidden (Codex, 2026-12-25)
    const trk = place.closest('.dk-row.is-trk')
    if (trk && !field?.closest('.dk-trks')) field = trk.querySelector('.dk-trk-head')
    // a tick that takes no more (its operations are full) cannot hold the focus: the next control in its row can; in the new design
    // its report is greyed too, so the foe row heading its group, which says why (user, 2026-12-24)
    if (field?.disabled) {
      const grp = place.closest('.dk-ops')?.previousElementSibling
      field =
        place.closest('.dk-row')?.querySelector(':is(input, button, select):not(:disabled)') ||
        (grp?.matches('.dk-op-grp') ? grp : place.closest('.dk-st-ops')?.querySelector('.dk-op-foe')) ||
        null // a trial's: its head
    }
    if (field) return show(field)
  }
  el.scrollIntoView({ block: 'start' }) // an open card is often taller than the window
  // a card's head; a tracker inside its card has none: its head row there (user, 2026-12-25)
  const head =
    el.querySelector('button.dk-open, .dk-open[tabindex]') || (host && document.getElementById('card-' + host)?.querySelector(`[data-tab-btn="${k}"]`))
  if (head) mark(head)
}
// A card opened from the mission plan: Back, or the Overview tab, shows the plan as it was left, the focus on that card,
// once. Held here, as the Overview is drawn anew; nothing stored.
const plan = ref(null)
function fromPlan(view) {
  plan.value = view
  gotoCard(view.k, view.at, true)
}
function backToPlan(el) {
  plan.value = null
  show(el)
}
// a search would hide the Overview it comes back to
watch(tab, (t) => t === 'overview' && plan.value && (q.value = ''))
// it belongs to the account that left it
watch(
  () => auth.member?.id,
  () => (plan.value = links.value = null),
)
// Missing links one after another, from the Overview's list (Phase 10.3): where the member was led ({ k, at, pos }), and a word
// when nothing is left after it. Worked out on each press from the record as it is then; nothing stored.
const links = ref(null)
const linksBar = ref(null)
const fromLinks = (k, at) => gotoCard(k, at, false, { k, at, pos: 0 })
watch(tab, (t) => t === 'overview' && (links.value = null))
// a change of the record (a link, Undo, another device) makes its word wrong: Next says again what is left
watch([() => docket.undo, () => docket.record], () => links.value?.note && (links.value = { ...links.value, note: '' }))
// another card or class opened by hand ends it; its own way opens its card, or the card a tracker stands in (Dragonguard)
watch(open, (k) => k && links.value && ![links.value.k, BY[links.value.k]?.in].includes(k) && (links.value = null))
async function nextLink() {
  // a link pasted and not yet left counts: a button tapped on a phone does not take the focus from the field
  document.activeElement?.blur()
  await nextTick()
  const was = links.value
  const to = nextMissing(docket.engine.ALL, docket, was)
  if (to?.k) return gotoCard(to.k, to.at, false, to)
  // the last one is shown again, never left for itself; with none left, the way back
  if (to) return gotoCard(was.k, was.at, false, { ...was, note: 'This is the last missing link.' })
  links.value = { ...was, note: 'All links are in.' }
  await nextTick()
  show(linksBar.value.querySelector('.dk-next-back'))
}
// Focus on one place, in the middle of the window (clear of the bar), marked until it is left: after a click the browser
// shows no focus ring on a button.
function show(el) {
  el.scrollIntoView({ block: 'center' })
  mark(el)
}
// the focus on el where it stands, marked until it is left
function mark(el) {
  el.focus({ preventScroll: true })
  el.classList.add('dk-here')
  el.addEventListener('blur', () => el.classList.remove('dk-here'), { once: true })
}
// A link in a post names its card in the hash (#rkScout), maybe a field after a dot (#irae.l-3: a report in doubt, Codex 15);
// gotoCard's change of tab clears it, so the link works again.
watch(
  () => docket.status === 'ready' && route.hash.slice(1),
  (h) => {
    const [k, at] = (h || '').split('.')
    if (Object.hasOwn(CAT_OF, k)) gotoCard(k, at)
  },
  { immediate: true, flush: 'post' },
)

// a member holds one rank (and maybe a specialty beside it), so the side list names it rather than counting "1/35"
const isRanks = (id) => GROUP_OF[id] === 'Ranks'
const heldRank = (ids) => {
  const held = ids
    .flatMap((id) => (CAT_BY[id]?.[2] || []).flatMap((s) => s[2]))
    .filter((a) => a.track === 3 && !a.act && docket.rules.done(a))
    .sort((x, y) => (RANK_TIER[y.k] || 0) - (RANK_TIER[x.k] || 0)) // the highest rank leads
  return held.length ? held[0].n + (held.length > 1 ? ` +${held.length - 1}` : '') : ''
}
// a group's earned / total over its tabs, as "3/33"; for Ranks, the rank held
const groupStat = (tabs) => {
  if (tabs.length && isRanks(tabs[0][0])) return heldRank(tabs.map(([id]) => id))
  const sum = tabs.map(([id]) => stat(id).split('/').map(Number)).filter((x) => x.length === 2)
  return sum.length ? `${sum.reduce((n, x) => n + x[0], 0)}/${sum.reduce((n, x) => n + x[1], 0)}` : ''
}
const stat = (id) => {
  const cat = CAT_BY[id]
  if (!cat) return ''
  if (isRanks(id)) return heldRank([id]) ? 'Current' : '' // the group row names the rank
  const it = cat[2].flatMap((s) => s[2]).filter((a) => (GROUP_OF[id] === 'Ranks' ? a.track === 3 : !a.track) && !a.act && (!a.legacy || docket.rules.done(a)))
  return it.length ? `${it.filter((a) => docket.rules.done(a)).length}/${it.length}` : ''
}

// Rank ladders read from the top down: Captain first, Recruit last (the catalogue keeps them bottom-up for the ribbons)
const initials = (n) =>
  n
    .split(' ')
    .map((w) => w[0])
    .join('')
const TOP_DOWN = new Set(['ranks', 'rkreclusiam', 'rkapothecarion', 'rkarmoury', 'rklibrarium', 'rklegion', 'rkhigh'])
// in: a tracker shown inside another card (Company Dragonguard's); and a class run is shown in its accolade
const ownCard = (a) => !a.in && (!familyOf(a.k) || !!BY_MAIN[a.k])
// a tracker whose card is ready too stands inside it
const listed = (a) => (ready.value ? ready.value.has(a.k) && !ready.value.has(a.in) : ownCard(a) && matches(a))
// What a search finds (Phase 10.6): rows with their reason, under the filter; the tab's cards are not drawn meanwhile.
const found = computed(() => search(q.value, { ready: ready.value, keep: matches }))
const count = computed(() => {
  const n = found.value?.count
  if (n === undefined) return ''
  return n ? `${n} ${n === 1 ? 'match' : 'matches'} for “${q.value.trim()}”` : `Nothing matches “${q.value.trim()}”`
})
// said once the typing rests, not at every letter
const told = ref('')
let tellTimer = null
watch(count, (text) => {
  clearTimeout(tellTimer)
  tellTimer = setTimeout(() => (told.value = text), 400)
})
onBeforeUnmount(() => clearTimeout(tellTimer))
// A row opens its card under it, at the field found (a class in its accolade's card, a tracker inside its own); pressed
// again, or closed on the card, it shuts, and the focus is back on the row.
const shown = ref('')
let lead = '' // the class (or card) the open row led to
async function pickRow(u, row) {
  if (shown.value === u.a.k) return shut(row)
  shown.value = u.a.k
  open.value = lead = u.open
  await nextTick()
  into(u.focus, u.hit.at, u.card !== u.a)
}
const rowOf = (u) => document.querySelector(`.dk-hit[data-row="${u.a.k}"]`)
// a change (Undo, another device) may lead the open row to another class (Reliquii Signifer, no longer Legionarii): its card
// shuts rather than show one class under a row that names another, and a focus in that card goes to the row
watch(
  () => found.value?.groups.flatMap(([, units]) => units).find((u) => u.a.k === shown.value)?.open,
  (now) => {
    if (!shown.value || now === undefined || now === lead) return
    const row = document.activeElement?.closest?.('.dk-hit-card') && document.querySelector(`.dk-hit[data-row="${shown.value}"]`)
    shut(row)
  },
)
// another filter may draw the same row in another card (a tracker by itself under Ready, inside its card under All): it shuts
watch(filter, () => shown.value && (shown.value = open.value = ''))
function shut(row) {
  shown.value = open.value = ''
  if (row) show(row)
}
// Enter in the field: to the first row
function firstRow() {
  const el = document.querySelector('.dk-hit')
  if (el) show(el)
}
// a change (Undo, another device) may take the row in focus away: the focus goes to the count; one by key on the open card
// goes to the filter, as without a search (acted, below)
const countEl = ref(null)
watch(
  () => found.value?.groups.map(([, units]) => units.map((u) => u.a.k).join()).join('|'),
  async () => {
    const el = document.activeElement
    if (!el?.closest?.('.dk-results')) return
    await nextTick() // after the filter's own rule (acted): a change by key on the card leaves the focus there
    if (!el.isConnected && document.activeElement === document.body && countEl.value) show(countEl.value)
  },
)
// On a phone the first letter brings the field to the top, so that the count and the first rows stand over the keyboard.
const searchEl = ref(null)
watch(q, (now, was) => {
  shown.value = ''
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 899px)').matches
  if (narrow && now.trim() && !was.trim()) searchEl.value?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
})
// One category's sections, filtered.
const sections = computed(() => {
  if (found.value) return []
  const cat = CAT_BY[tab.value]
  if (!cat) return []
  // each section keeps its own notes, shown under its heading (a Legacy note belongs to the Legacy cards only)
  const list = cat[2]
    // o: display order where a section's cards differ from the catalogue's (which the ribbon patterns keep)
    // soon: ranks to come ({ before, n }: Chapter Champion, Chapter Ancient before Captain), drawn as empty cards among the
    // cards (rows: a card, or a name to come), under All only (user, 2026-12-27)
    .map(([head, notes, items, soon]) => {
      const shown = items.filter(listed).sort((x, y) => (x.o ?? 0) - (y.o ?? 0))
      const rows = [...shown]
      if (soon && by.value === 'all') {
        const at = rows.findIndex((a) => a.k === soon.before)
        rows.splice(at < 0 ? rows.length : at, 0, ...soon.n)
      }
      return TOP_DOWN.has(tab.value) ? [head, shown.reverse(), notes, rows.reverse()] : [head, shown, notes, rows]
    })
    .filter(([, , , rows]) => rows.length)
  // the sections too, highest first, where a tab is read top down (the Battle Company's four)
  return TOP_DOWN.has(tab.value) ? list.reverse() : list
})

// A change made by key can take its card out of the filtered list, and the focus with it: that goes to the filter then. acted:
// the card of the last key press; a click anywhere puts the focus where it wants itself.
let acted = null
const act = (e) => (acted = e.type === 'keydown' ? e.target.closest?.('.dk-card') : null)
const filters = ref(null)
watch(
  [sections, found],
  () => {
    if (by.value === 'all' || !acted || acted.isConnected || document.activeElement !== document.body) return
    acted = null
    if (filters.value) show(filters.value.querySelector('[aria-pressed="true"]'))
  },
  { flush: 'post' },
)

// The post dialog: whatever a card, Settings or the Draconis tab asks to write.
const NO_POST = { title: '', hint: '', texts: [] }
const post = ref(NO_POST)
const showPost = (p) => (post.value = p)
// It stands beside the gate, so it shuts with it: signed out, refused, or another account, nobody reads the text on (Codex, 2026-12-30).
watch(
  () => docket.status === 'ready' && docket.owner,
  () => showPost(NO_POST),
)

// Undo shows for a few seconds after each change (Ctrl+Z works all along).
const undoShown = ref(false)
let undoTimer = null
watch(
  () => docket.undo.length,
  (n, was) => {
    clearTimeout(undoTimer)
    undoShown.value = n > 0 && n >= (was ?? 0)
    if (undoShown.value) undoTimer = setTimeout(() => (undoShown.value = false), 6000)
  },
)
onBeforeUnmount(() => clearTimeout(undoTimer))

const SAVE = {
  saved: 'Saved',
  pending: 'Saving…',
  saving: 'Saving…',
  error: 'Not saved: it retries with your next change',
  large: 'Not saved: your record is too large. Undo the last change, or shorten your notes',
}
const signIn = () => auth.signIn({ returnTo: route.fullPath })
</script>

<template>
  <section class="dk" :class="{ 'is-home': tab === 'overview' && !q }">
    <PageHeader
      eyebrow="Personal Docket"
      title="Service Record"
      lede="Your honours in the Chapter: tick what you have earned, follow what is under way, write every Discord application from it, and keep it on every device."
    />

    <StatePanel v-if="docket.status === 'signin'" kind="gate" title="Sign in" body="Sign in with Discord to open your Service Record.">
      <button type="button" class="btn-ember btn-md" @click="signIn">Sign in with Discord</button>
    </StatePanel>
    <StatePanel
      v-else-if="docket.status === 'denied'"
      kind="gate"
      title="Legion members only"
      body="The Personal Docket is kept for members of the XVIIIth Legion."
    />
    <StatePanel
      v-else-if="docket.status === 'unavailable'"
      kind="error"
      title="Discord could not be reached"
      body="Your record is safe on the server. Try again in a moment."
    >
      <button type="button" class="btn-ghost btn-md" @click="docket.load()">Try again</button>
    </StatePanel>
    <StatePanel v-else-if="docket.status !== 'ready'" kind="loading" body="Opening your Service Record…" />

    <template v-else>
      <p class="dk-save" :class="'is-' + docket.save" role="status"><span class="stud" aria-hidden="true"></span>{{ SAVE[docket.save] }}</p>
      <div class="dk-summary surface">
        <DocketProfile />
        <DocketRack @goto="gotoCard" />
        <div v-if="docket.draft" ref="notice" class="dk-conflict" role="alert" tabindex="-1">
          <p>
            {{
              docket.draft.conflict
                ? 'Your record was changed on another device, so this page now shows that version, without your last changes here.'
                : 'Your last changes here could not be saved, so they are not in this record.'
            }}
            Put them back, and only what you changed goes in; everything else stays as it is now.
          </p>
          <p class="dk-changes">Your changes{{ docket.drafts.length > 1 ? `, 1 of ${docket.drafts.length}, the oldest first` : '' }}: {{ changed }}.</p>
          <p v-if="clashes.length" class="dk-clashes">Changed in both: {{ clashes.join(', ') }}. Putting yours back replaces what this record has there.</p>
          <p v-if="rowClashes.length" class="dk-clashes">
            Time, score or tick changed in both: {{ rowClashes.join(', ') }}. Put yours back, and the row keeps the value that was changed (yours, if both were)
            but needs its tick again.
          </p>
          <button type="button" class="btn-drake btn-sm" @click="docket.restoreDraft()">Put my changes back</button>
          <button type="button" class="btn-ghost btn-sm" @click="docket.dropDraft()">Leave them out</button>
        </div>
      </div>

      <div class="dk-controls">
        <div class="dk-top" role="group" aria-label="Docket">
          <button
            v-for="[id, label] in TOP_TABS"
            :key="id"
            type="button"
            class="tab-forge"
            :class="{ on: id === tab && !q }"
            :aria-current="id === tab && !q ? 'page' : undefined"
            @click="pick(id)"
          >
            <template v-if="BRIEF[label]"
              ><span class="dk-long">{{ label }}</span
              ><span class="dk-brief" aria-hidden="true">{{ BRIEF[label] }}</span></template
            >
            <template v-else>{{ label }}</template>
          </button>
        </div>
        <div class="dk-find">
          <input
            ref="searchEl"
            v-model="q"
            type="search"
            class="field-forge dk-search"
            maxlength="60"
            placeholder="Search every accolade and rank"
            aria-label="Search the Docket"
            :aria-describedby="count ? 'dk-found' : undefined"
            @keydown.enter.prevent="firstRow"
            @keydown.esc.prevent="q = ''"
          />
          <p v-if="count" id="dk-found" ref="countEl" class="dk-found" tabindex="-1">{{ count }}</p>
          <span class="sr-only" role="status">{{ told }}</span>
        </div>
        <!-- Settings stands apart from the honours: your details, tables and backup -->
        <button
          type="button"
          class="btn-drake btn-md dk-settings"
          :class="{ on: tab === 'settings' && !q }"
          :aria-current="tab === 'settings' && !q ? 'page' : undefined"
          @click="pick('settings')"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13.01 6.61L14.92 6.95L14.92 9.05L13.01 9.39L12.52 10.56L13.64 12.15L12.15 13.64L10.56 12.52L9.39 13.01L9.05 14.92L6.95 14.92L6.61 13.01L5.44 12.52L3.85 13.64L2.36 12.15L3.48 10.56L2.99 9.39L1.08 9.05L1.08 6.95L2.99 6.61L3.48 5.44L2.36 3.85L3.85 2.36L5.44 3.48L6.61 2.99L6.95 1.08L9.05 1.08L9.39 2.99L10.56 3.48L12.15 2.36L13.64 3.85L12.52 5.44Z"
            />
            <circle cx="8" cy="8" r="2.2" />
          </svg>
          <span class="dk-long">Settings</span>
        </button>
      </div>

      <div ref="layout" class="dk-layout" :class="{ 'is-search': found }">
        <!-- like the Armoury's weapon list: every group down the side, the open group's tabs under it -->
        <nav class="dk-side" aria-label="Docket">
          <template v-for="[g, tabs] in SIDE" :key="g">
            <button
              type="button"
              class="dk-item"
              :class="{ on: g === group && tabs.length === 1 && !q, open: g === group && tabs.length > 1 }"
              :aria-current="g === group && tabs.length === 1 && !q ? 'page' : undefined"
              @click="pick(tabs[0][0])"
            >
              {{ g }} <span v-if="groupStat(tabs)" class="dk-stat">{{ groupStat(tabs) }}</span>
            </button>
            <div v-if="g === group && tabs.length > 1" class="dk-subs" role="group" :aria-label="g">
              <template v-for="row in subRows(tabs)" :key="row.id || row.nest">
                <button
                  v-if="row.id"
                  type="button"
                  class="dk-item dk-sub"
                  :class="{ on: row.id === tab && !q }"
                  :aria-current="row.id === tab && !q ? 'page' : undefined"
                  @click="pick(row.id)"
                >
                  {{ row.label }} <span v-if="stat(row.id)" class="dk-stat">{{ stat(row.id) }}</span>
                </button>
                <template v-else>
                  <button type="button" class="dk-item dk-sub" :class="{ open: row.open }" :aria-expanded="row.open" @click="pick(row.tabs[0][0])">
                    {{ row.nest }} <span v-if="groupStat(row.tabs)" class="dk-stat">{{ groupStat(row.tabs) }}</span>
                  </button>
                  <!-- on a phone the nest's tabs are one choice, the tab shown with its count: the cards start higher up -->
                  <select v-if="row.open" class="field-forge dk-nest-pick" :aria-label="row.nest" :value="tab" @change="pick($event.target.value)">
                    <option v-for="[id, label] in row.tabs" :key="id" :value="id">{{ label }}{{ stat(id) ? ' · ' + stat(id) : '' }}</option>
                  </select>
                  <div v-if="row.open" class="dk-subs" role="group" :aria-label="row.nest">
                    <button
                      v-for="[id, label] in row.tabs"
                      :key="id"
                      type="button"
                      class="dk-item dk-sub"
                      :class="{ on: id === tab && !q }"
                      :aria-current="id === tab && !q ? 'page' : undefined"
                      @click="pick(id)"
                    >
                      {{ label }} <span v-if="stat(id)" class="dk-stat">{{ stat(id) }}</span>
                    </button>
                  </div>
                </template>
              </template>
            </div>
          </template>
        </nav>

        <div class="dk-main">
          <DocketGuide v-if="tab === 'guide' && !q" />
          <DocketSettings v-else-if="tab === 'settings' && !q" @post="showPost" />

          <DocketOverview
            v-else-if="tab === 'overview' && !q"
            :back="plan"
            @goto="gotoCard"
            @tab="pick"
            @plan="fromPlan"
            @back="backToPlan"
            @links="fromLinks"
          />

          <template v-else>
            <DocketDraconis v-if="tab === 'draconis' && !q" v-model:view="dmView" @post="showPost" />
            <div v-if="filterable" ref="filters" class="dk-filters" role="group" aria-label="Show">
              <button
                v-for="[f, label] in FILTERS"
                :key="f"
                type="button"
                class="tab-forge dk-sub-tab"
                :class="{ on: filter === f }"
                :aria-pressed="filter === f"
                @click="filter = f"
              >
                {{ label }}
              </button>
            </div>
            <StatePanel
              v-if="found ? !found.count : !sections.length"
              kind="empty"
              :body="found ? `Nothing matches “${q.trim()}”.` : 'Nothing here for this filter.'"
            />
            <DocketSearch v-if="found" :found="found" :shown="shown" @pick="pickRow">
              <template #default="{ u }">
                <DocketCard :item="shownIn(u.card)" :open="open === shownIn(u.card).k" @toggle="shut(rowOf(u))" @swap="swap" @post="showPost" />
              </template>
            </DocketSearch>
            <section v-for="[head, items, notes, rows] in tab === 'draconis' && !q && dmView !== 'medals' ? [] : sections" :key="head" class="dk-section">
              <SectionTitle v-if="head" :count="items.length || undefined">{{ head }}</SectionTitle>
              <!-- a note is its text, or { t, link }: the text and the key of the Discord post it comes from (links.js) -->
              <p v-for="n in notes" :key="n.t ?? n" class="dk-note">
                {{ n.t ?? n
                }}<template v-if="docket.links[n.link]">{{ ' ' }}<a :href="docket.links[n.link]" target="_blank" rel="noopener">Announcement ↗</a></template>
              </p>
              <div class="dk-cards">
                <template v-for="a in rows" :key="a.k ?? a">
                  <div v-if="typeof a === 'string'" class="dk-soon surface">
                    <span class="dk-soon-medal" aria-hidden="true">{{ initials(a) }}</span>
                    <span class="dk-soon-t">
                      <b>{{ a }}</b>
                      <small>Not on the page yet</small>
                    </span>
                  </div>
                  <DocketCard v-else :item="shownIn(a)" :open="open === shownIn(a).k" @toggle="toggle(shownIn(a).k)" @swap="swap" @post="showPost" />
                </template>
              </div>
            </section>
            <DocketChart
              v-if="isRanks(tab) && !q"
              title="XVIIIth Legion Hierarchy"
              :src="legionHierarchy"
              alt="XVIIIth Legion Hierarchy: Primarch, Pyre Guard and Chapter Master at the top, then the Legion Command, the Officers, NCOs and Salamander Service of the Armoury, Librarius, Companies, Apothecarion, Reclusiam and Deathwatch"
              :width="1362"
              :height="1028"
            />
          </template>
        </div>
      </div>

      <div class="dk-dock">
        <div v-if="undoShown && docket.undo.length" class="dk-undo surface" role="status">
          <span>Changed.</span>
          <button type="button" class="btn-ghost btn-sm" @click="docket.undoLast()">Undo</button>
        </div>
        <div v-if="links" ref="linksBar" class="dk-next surface" role="group" aria-label="Missing links">
          <span role="status">{{ links.note || 'Missing links' }}</span>
          <button type="button" class="btn-ghost btn-sm" @click="nextLink">Next missing link</button>
          <button type="button" class="btn-ghost btn-sm dk-next-back" @click="pick('overview')">Overview</button>
        </div>
      </div>
    </template>

    <DocketPost :title="post.title" :hint="post.hint" :texts="post.texts" @close="showPost(NO_POST)" />
  </section>
</template>

<style scoped>
.dk {
  max-width: 76rem;
  margin: 0 auto;
  padding: 2rem 1.25rem 6rem;
  padding-left: max(1.25rem, env(safe-area-inset-left));
  padding-right: max(1.25rem, env(safe-area-inset-right));
}
.dk-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.4rem;
  margin: 0.6rem 0 1.5rem;
  padding: 1.2rem 1.4rem;
  border-radius: var(--radius-md);
}
@media (min-width: 900px) {
  .dk-summary {
    grid-template-columns: 23rem minmax(0, 1fr);
  }
}
.dk-save {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  margin: 0;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-faint);
}
.dk-save:is(.is-error, .is-large) {
  color: var(--color-vacant);
}
.dk-conflict {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  color: var(--color-averland);
  font-size: var(--text-sm);
}
.dk :deep(.dk-here) {
  outline: 2px solid var(--color-drake);
  outline-offset: 2px;
}
.dk-conflict p {
  flex: 1 0 100%;
  margin: 0;
}
.dk-layout {
  scroll-margin-top: 5rem; /* clear of the sticky bar */
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.2rem;
}
.dk-side {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.dk-subs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  flex-basis: 100%;
}
.dk-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  min-height: var(--tap);
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-basalt-2) 40%, transparent);
  color: var(--color-bone);
  font: inherit;
  font-size: var(--text-sm);
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) and (pointer: fine) {
  .dk-item:hover {
    border-color: var(--color-ash-2);
  }
}
.dk-item.on {
  border-color: var(--color-ember);
  background: color-mix(in srgb, var(--color-ember) 10%, transparent);
}
.dk-item.open {
  border-color: var(--color-ash-2);
}
.dk-sub {
  font-size: max(var(--text-xs), var(--text-floor));
}
/* on narrow screens the tabs wrap into rows: the nest's row is set in under its own button */
@media (max-width: 899px) {
  /* while searching the side list marks nothing: on a phone it gives its room to the rows */
  .dk-layout.is-search .dk-side {
    display: none;
  }
  /* a row per level: every group first (Personal Deeds beside Ranks and Accolades), then the open group's tabs, then the open
     nest's, each under a rule; on a wide screen the list stays a tree */
  .dk-side > .dk-item,
  .dk-subs > .dk-item {
    order: 0;
  }
  .dk-side > .dk-subs,
  .dk-subs > .dk-subs {
    order: 1;
    padding-top: 0.45rem;
    border-top: 1px solid var(--color-ash);
  }
  /* the row a group's tabs stand in is no longer under it: the open group shows which it is */
  .dk-item.open {
    border-color: color-mix(in srgb, var(--color-ember) 50%, var(--color-ash));
  }
  /* a phone gets a grid, not a heap of buttons (user, 2026-12-20): the three groups across, the open group's tabs two
     across, a nest's tabs as one choice; each with its count under its name, on a darker ground than the page's fire */
  .dk-side {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.35rem;
  }
  .dk-side > .dk-subs {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.35rem;
  }
  .dk-side .dk-item {
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 0.05rem;
    background: color-mix(in srgb, var(--color-basalt-2) 88%, transparent);
  }
  .dk-side > .dk-item {
    align-items: center;
    text-align: center;
  }
  .dk-side .dk-stat {
    max-width: 100%;
  }
  /* a rank's name under Ranks wraps rather than being cut */
  .dk-side > .dk-item > .dk-stat {
    white-space: normal;
    line-height: 1.2;
  }
  .dk-subs > .dk-subs {
    display: none;
  }
  .dk-nest-pick {
    grid-column: 1 / -1;
    order: 1;
    min-height: var(--tap);
    font-size: max(16px, var(--text-base)); /* below 16px a phone zooms the page on focus */
  }
  /* the profile and rack are the Overview's; elsewhere the phone starts with the controls (a conflict notice stays) */
  .dk:not(.is-home) :deep(.page-lede),
  .dk:not(.is-home) .dk-summary > :not(.dk-conflict),
  .dk:not(.is-home) .dk-summary:not(:has(.dk-conflict)) {
    display: none;
  }
}
@media (min-width: 900px) {
  .dk-nest-pick,
  .dk-brief {
    display: none;
  }
}
@media (min-width: 900px) {
  .dk-layout {
    grid-template-columns: 15rem minmax(0, 1fr);
    align-items: start;
  }
  .dk-side {
    flex-direction: column;
    flex-wrap: nowrap;
    position: sticky;
    top: 5rem;
    max-height: calc(100svh - 6rem);
    overflow-y: auto;
  }
  .dk-subs {
    flex-direction: column;
    flex-wrap: nowrap;
    padding-left: 0.8rem;
    border-left: 1px solid var(--color-ash);
    margin-left: 0.6rem;
  }
}
.dk-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.dk-sub-tab {
  font-size: max(var(--text-xs), var(--text-floor));
  padding: 0.35rem 0.7rem;
}
.dk-stat {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-drake);
}
.dk-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
  margin-bottom: 1.2rem;
}
.dk-top {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.dk-find {
  display: grid;
  gap: 0.35rem;
  flex: 1 1 14rem;
  max-width: 24rem;
}
.dk-search {
  width: 100%;
  font-size: max(16px, var(--text-base));
  scroll-margin-top: 5rem; /* clear of the sticky bar */
}
.dk-found {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-settings {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}
.dk-settings svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linejoin: round;
}
.dk-settings.on {
  background: color-mix(in srgb, var(--color-drake) 18%, transparent);
}
.dk-filters {
  margin-bottom: 1rem;
}
.dk-note {
  color: var(--color-smoke);
  font-size: var(--text-sm);
  margin: 0 0 1rem;
}
.dk-note a {
  color: var(--color-cobalt);
  white-space: nowrap;
}
.dk-section {
  margin-bottom: 2rem;
}
.dk-cards {
  display: grid;
  gap: 0.6rem;
  margin-top: 0.8rem;
}
/* a rank to come: the card's shape, empty (dashed, no ribbon, no bar), nothing to open */
.dk-soon {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.9rem 1rem;
  border-radius: var(--radius-md);
  border-style: dashed;
  background: transparent;
}
.dk-soon-medal {
  flex: none;
  display: grid;
  place-items: center;
  width: 3.75rem;
  height: 3.75rem;
  border-radius: 50%;
  border: 1px dashed var(--color-ash);
  font-family: var(--font-display);
  font-size: var(--text-xl);
  color: var(--color-faint);
}
.dk-soon-t {
  display: grid;
  gap: 0.2rem;
}
.dk-soon-t b {
  font-family: var(--font-display);
  font-weight: 400;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  font-size: 1.35rem;
  line-height: 1.15;
  color: var(--color-smoke);
}
.dk-soon-t small {
  font-size: var(--text-sm);
  color: var(--color-faint);
}
/* Undo, and under it the bar of the missing links while going through them: one above the other, never on top */
.dk-dock {
  position: fixed;
  left: 50%;
  bottom: max(1rem, env(safe-area-inset-bottom));
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  width: max-content;
  max-width: calc(100vw - 2rem);
  transform: translateX(-50%);
  pointer-events: none; /* the page under its empty room stays usable */
}
.dk-next,
.dk-undo {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.4rem 0.5rem 0.4rem 1rem;
  border-radius: var(--radius-md);
  color: var(--color-pewter);
  pointer-events: auto;
  transition:
    transform var(--dur-view) var(--ease-forge),
    opacity var(--dur-view) var(--ease-forge);
  @starting-style {
    opacity: 0;
    transform: translateY(100%);
  }
}
.dk-next {
  flex-wrap: wrap;
  justify-content: center;
}
@media (prefers-reduced-motion: reduce) {
  .dk-next,
  .dk-undo {
    transition: none;
  }
}
/* after the base rules above, which it overrides on a phone */
@media (max-width: 899px) {
  /* Guide, Overview, Medals across; the search and the Settings gear under them */
  .dk-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.5rem;
  }
  .dk-top {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .dk-top > button {
    padding-inline: 0.4rem;
  }
  .dk-find {
    max-width: none;
  }
  .dk-settings {
    margin-left: 0;
    align-self: start;
    min-width: var(--tap);
    justify-content: center;
    padding-inline: 0.75rem;
  }
  .dk-long {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* the filters in one row that scrolls sideways */
  .dk-filters {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .dk-filters > * {
    flex: none;
  }
}
</style>
