<script setup>
// What's next: first what the member tracks (with the shared mission) and what is ready to submit, then, as the standalone
// Service Record lays it out, current rank and company, this month's Draconis, closest to done, recently earned, missing
// links, expiring leaderboard accolades and progress by group. The DOM holds this order, so Tab follows the screen.
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { CATS, MISSIONS, NAVG } from '../../lib/docket/catalogue'
import { contestOf, contestText } from '../../lib/docket/contest'
import { covered, missingLinks, readyToSubmit, sharedMission, stepsOf } from '../../lib/docket/next'
import { BY, opAt, ownCompany, shownReq } from '../../lib/docket/rules'
import { RANK_PATH } from '../../lib/docket/posts'
import { useDocket } from '../../stores/docket'
import SectionTitle from '../SectionTitle.vue'
import { pictureOf } from './pictures'

// back: how the mission plan was left for one of its cards (Docket.vue holds it), to be shown so again
const props = defineProps({ back: { type: Object, default: null } })
const emit = defineEmits(['goto', 'tab', 'plan', 'back', 'links'])
const docket = useDocket()
const e = computed(() => docket.engine)
const r = computed(() => docket.rules)
// the rank tabs of the four specialties (same list as the Specialties nest in Docket.vue)
const SPECIALTY = new Set(['rkreclusiam', 'rkapothecarion', 'rkarmoury', 'rklibrarium'])

const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const medal = (a) => {
  const x = a.e && docket.emoji[a.e]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.${x.animated && !still ? 'gif' : 'webp'}?size=64` : pictureOf(a.e) || pictureOf(a.k) // a picture kept with the page, as on the card
}
const pct = (a) => Math.round(r.value.prog(a) * 100)
const catTitle = (a) => CATS.find((c) => c[0] === e.value.CAT_OF[a.k])?.[1] || ''
// the line under a card's name: how far its contest is, once a time or score is typed; else its category
const about = (a) => {
  const c = contestOf(shownReq(a, r.value.S), docket.record[a.k]?.rs, (i) => docket.confirmed(a, i))
  if (!c || r.value.done(a) || !(c.one.entered || c.two.played)) return catTitle(a)
  const text = contestText(c)
  return c.two.played && !c.one.out ? `Stage 2: ${text.rounds}` : `Stage 1: ${text.time}`
}
const mine = (a) => e.value.mineTab(e.value.CAT_OF[a.k])
const items = computed(() => e.value.ALL)
const counted = (a) => !a.track && !a.act && (!a.legacy || r.value.done(a)) // one no longer awarded only where it is held

const rank = computed(() => {
  const cur = r.value.topRank()
  const tier = cur ? e.value.RKTIER[cur.k] : 0
  const above = (a) => e.value.RKTIER[a.k] > tier && !r.value.done(a)
  // specialists rise only within their own specialty: the next step up there, started or not
  const spec = cur && SPECIALTY.has(e.value.CAT_OF[cur.k]) && e.value.CAT_OF[cur.k]
  // the way on (user, 2026-12-28): a rank you track (starred) first, as it is the one you follow, else the next on your rank's
  // ladder (its Advancement's Next steps), the one furthest along; else as before
  const furthest = (list) => list.filter((a) => a && !r.value.done(a) && r.value.status(a) !== 'passed').sort((x, y) => r.value.prog(y) - r.value.prog(x))[0]
  const tracked = furthest(items.value.filter((a) => a.track === 3 && r.value.S(a.k).pin))
  const ladder = cur && furthest((RANK_PATH[cur.k]?.groups || []).filter(([l]) => /^Next/.test(l)).flatMap(([, named]) => named.map(([, k]) => BY[k])))
  if (tracked || ladder) return { cur, next: tracked || ladder, why: tracked ? 'Tracked rank' : 'Next on your ladder', co: e.value.coRib() }
  const next = spec
    ? items.value.filter((a) => e.value.CAT_OF[a.k] === spec && above(a)).sort((x, y) => e.value.RKTIER[x.k] - e.value.RKTIER[y.k])[0]
    : items.value.filter((a) => above(a) && r.value.prog(a) > 0).sort((x, y) => r.value.prog(y) - r.value.prog(x))[0]
  return { cur, next, why: 'Next rank', co: e.value.coRib() }
})
const mineTabs = computed(() => {
  const order = (id) => (/^cod/.test(id) ? 0 : id === 'deathwatch' ? 1 : 2)
  return NAVG.flatMap(([, ts]) => ts)
    .filter(([id]) => e.value.mineTab(id))
    .sort((x, y) => order(x[0]) - order(y[0]))
    .map(([id, label]) => {
      const it = (CATS.find((c) => c[0] === id)?.[2] || []).flatMap((s) => s[2]).filter(counted)
      return { id, label, e: it.filter((a) => r.value.done(a)).length, n: it.length }
    })
})

const steps = computed(() => stepsOf(docket))

// What the member starred on a card (record[k].pin), each with its next step: a draft to decide on first, then what is
// begun, then what is open, in catalogue order. The first few show; the rest, and what is closed, on request. Not your own
// company's Sergeant-at-Arms tracker: it counts nowhere, and its card does not show it.
const SHOWN = 3
const hidden = (a) => ownCompany(a, r.value.S)
const pinned = computed(() => steps.value.filter((x) => docket.record[x.a.k]?.pin && !hidden(x.a)).sort((x, y) => x.rank - y.rank))
const active = computed(() => pinned.value.filter((x) => x.rank < 3).slice(0, SHOWN))
const showAll = ref(false)
const tracked = computed(() => (showAll.value ? pinned.value : active.value))
const STATE = { earned: 'Earned', sup: 'Superseded', passed: 'Former', legacy: 'No longer awarded' }
const stand = (x) =>
  x.rank < 3 ? `${pct(x.a)}%` : x.a.of && r.value.status(x.a) === 'earned' ? 'Completed' : STATE[r.value.status(x.a)] || 'Nothing left to do'
// What can be written now, starred or not: a few, the rest on request.
const ready = computed(() => readyToSubmit(steps.value))
const allReady = ref(false)
// one mission for several of them, the folded ones included
const shared = computed(() => sharedMission(pinned.value, docket))
const showShared = ref(false)
const needsOf = ref([]) // the cards whose open requirements are unfolded
const toggleNeeds = (k) => (needsOf.value = needsOf.value.includes(k) ? needsOf.value.filter((x) => x !== k) : [...needsOf.value, k])
const planBox = ref(null)
// to the operation's report where only that ticks it (the new design), else its tick
const fromPlan = (k) => emit('plan', { k, at: opAt(BY[k], shared.value.op), showAll: showAll.value, needsOf: needsOf.value })
// Back from that card: the plan open as it was, with what the record says now. The focus on the card, or, where a change
// took it out, on the plan, or where the plan is gone, on Tracked.
onMounted(async () => {
  const b = props.back
  if (!b) return
  showAll.value = b.showAll
  needsOf.value = b.needsOf
  showShared.value = !!shared.value
  await nextTick()
  const el = planBox.value?.querySelector(`[data-k="${b.k}"]`) || planBox.value?.querySelector('.ov-plan-head') || trackedBox.value
  emit('back', el)
})
// a change (Undo, another device) may move or drop the row in focus: the focus stays with it, or with the panel
const trackedBox = ref(null)
const readyBox = ref(null) // gone with its last row: then Tracked, the panel above it
watch(
  () => [tracked.value, shared.value?.cards ?? [], ready.value].map((list) => list.map((x) => x.a.k).join()).join('|'),
  async () => {
    const el = document.activeElement
    const box = [trackedBox, readyBox].find((b) => b.value?.contains(el))
    if (!box) return
    await nextTick()
    if (document.activeElement !== el) (el.isConnected ? el : box.value || trackedBox.value).focus({ preventScroll: true })
  },
)
// closest to done, ranks and accolades apart; what is ready stands above and takes no place here
const near = computed(() => {
  const above = new Set(ready.value.map((x) => x.a.k))
  const prog = items.value
    .filter((a) => !a.nocheck && r.value.status(a) === 'prog' && !above.has(a.k) && !covered(a, docket) && !hidden(a))
    .sort((x, y) => r.value.prog(y) - r.value.prog(x))
  const of = (rank) => [prog, ready.value.map((x) => x.a)].map((list) => list.filter((a) => (a.track === 3) === rank))
  return [
    ['Accolades', 'accolade', ...of(false)],
    ['Ranks', 'rank', ...of(true)],
  ].map(([title, kind, list, done]) => [
    title,
    list.slice(0, 6),
    done.length
      ? 'Nothing else in progress: what is ready to submit stands above.'
      : `Nothing in progress. Tick an operation or requirement on any ${kind} and it shows up here.`,
  ])
})
// a card at 100 % that is not ready yet (a report link missing, a mark to set) names what still stands between, and leads there
const stepBy = computed(() => Object.fromEntries(steps.value.map((x) => [x.a.k, x])))
const gap = (a) => (r.value.prog(a) >= 1 && stepBy.value[a.k]?.text) || ''
const expiring = computed(() =>
  items.value
    .filter((a) => a.exp && docket.record[a.k]?.on && docket.record[a.k]?.date)
    .map((a) => [a, e.value.daysTo(docket.record[a.k].date)])
    .sort((x, y) => x[1] - y[1]),
)
const expText = (d) =>
  d < 0 ? 'Past 60 days, check the leaderboard' : d === 0 ? '60 days reached today' : `${d} ${d === 1 ? 'day' : 'days'} until the 60 days are up`
const missing = computed(() =>
  items.value.flatMap((a) => {
    const n = missingLinks(a, docket)
    return n.length ? [[a, n]] : []
  }),
)
const LINKS_SHOWN = 8
const allMissing = ref(false)
const recent = computed(() =>
  items.value
    .filter((a) => !a.nocheck && docket.record[a.k]?.on && docket.record[a.k]?.date && !hidden(a))
    .sort((x, y) => docket.record[y.k].date.localeCompare(docket.record[x.k].date))
    .slice(0, 5),
)
const dm = computed(() => {
  const d = e.value.DM()
  return { month: d.month, ...e.value.dmCalc(d) }
})
const groups = computed(() =>
  NAVG.filter(([g]) => !['Guide', 'Overview', 'Settings'].includes(g)).flatMap(([g, ts]) => {
    const it = items.value.filter((a) => e.value.GRP_OF[a.k] === g && counted(a))
    if (!it.length) return []
    const tab = ts.find(([id]) => it.some((a) => e.value.CAT_OF[a.k] === id))?.[0] || ts[0][0]
    return [{ g, tab, e: it.filter((a) => r.value.done(a)).length, n: it.length }]
  }),
)
</script>

<template>
  <section class="ov">
    <SectionTitle>What's next</SectionTitle>
    <p class="ov-lede">Your open work across every tab you follow.</p>

    <div class="ov-grid">
      <div ref="trackedBox" class="ov-panel surface span-3" tabindex="-1">
        <div class="ov-head">
          <h3>Tracked</h3>
          <button v-if="pinned.length > active.length" type="button" class="btn-ghost btn-sm" :aria-expanded="showAll" @click="showAll = !showAll">
            {{ showAll ? 'Show less' : `Show all tracked (${pinned.length})` }}
          </button>
        </div>
        <div v-if="tracked.length" class="ov-list is-wide">
          <button
            v-for="{ a, rank: order, text, at } in tracked"
            :key="a.k"
            type="button"
            class="ov-item"
            :class="{ 'is-earned': r.done(a) }"
            @click="emit('goto', a.k, at)"
          >
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ a.n }}</b>
              <span v-if="text" class="ov-do" :class="{ 'is-warn': !order }">{{ text }}</span>
              <span class="ov-sub">{{ stand({ a, rank: order }) }} · {{ about(a) }}</span>
              <span v-if="order < 3" class="ov-meter"><i :style="{ transform: `scaleX(${pct(a) / 100})` }"></i></span>
            </span>
          </button>
        </div>
        <p v-else-if="pinned.length" class="ov-empty">Nothing left to do on what you track.</p>
        <p v-else class="ov-empty">Press ☆ on any accolade or rank to keep it here.</p>

        <div v-if="shared" ref="planBox" class="ov-plan">
          <button type="button" class="ov-plan-head" :class="{ 'is-warn': shared.split }" :aria-expanded="showShared" @click="showShared = !showShared">
            <span class="ov-t">
              <b>{{ MISSIONS[shared.op][0] }}</b>
              <span class="ov-do">{{ shared.direct ? 'Review' : 'Also open on' }} {{ shared.cards.length }} tracked cards</span>
              <strong v-if="shared.split" class="ov-split">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1Zm0 4.5v4m0 1.6v1" /></svg>
                {{ shared.split }}
              </strong>
              <span v-else class="ov-sub">Check {{ shared.mixed ? 'solo and team requirements' : 'the requirements for each card' }} before you start.</span>
            </span>
          </button>
          <div v-if="showShared" class="ov-plan-body">
            <p v-for="note in shared.notes" :key="note" class="ov-hint">{{ note }}</p>
            <div class="ov-list is-wide">
              <div v-for="{ a, facts, open } in shared.cards" :key="a.k">
                <button type="button" class="ov-item" :data-k="a.k" @click="fromPlan(a.k)">
                  <span class="ov-medal"
                    ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
                  >
                  <span class="ov-t">
                    <b>{{ a.n }}</b>
                    <span class="ov-sub">{{ facts }}</span>
                  </span>
                </button>
                <!-- beside the way to the card, not inside it: each is a button of its own -->
                <div v-if="open.length" class="ov-needs">
                  <button type="button" :aria-expanded="needsOf.includes(a.k)" @click="toggleNeeds(a.k)">
                    {{ open.length }} {{ open.length === 1 ? 'requirement' : 'requirements' }} left<span class="sr-only"> for {{ a.n }}</span>
                  </button>
                  <ul v-if="needsOf.includes(a.k)">
                    <li v-for="text in open" :key="text">{{ text }}</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="ready.length" ref="readyBox" class="ov-panel surface span-3" tabindex="-1">
        <div class="ov-head">
          <h3>Ready to submit ({{ ready.length }})</h3>
          <button v-if="ready.length > SHOWN" type="button" class="btn-ghost btn-sm" :aria-expanded="allReady" @click="allReady = !allReady">
            {{ allReady ? 'Show less' : `Show all (${ready.length})` }}
          </button>
        </div>
        <p class="ov-hint">All tracked requirements are met. Remember to attach any additional evidence, such as screenshots, when submitting.</p>
        <div class="ov-list is-wide">
          <button v-for="{ a, text, at } in allReady ? ready : ready.slice(0, SHOWN)" :key="a.k" type="button" class="ov-item" @click="emit('goto', a.k, at)">
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ a.n }}</b>
              <span class="ov-do">{{ text }}</span>
              <span class="ov-sub">{{ about(a) }}</span>
            </span>
          </button>
        </div>
      </div>

      <div class="ov-panel surface span-2">
        <h3>Current rank &amp; company</h3>
        <!-- the rank path: where you stand, how far along, where it leads -->
        <div v-if="rank.cur || rank.next" class="ov-path">
          <button v-if="rank.cur" type="button" class="ov-item ov-rank is-earned" @click="emit('goto', rank.cur.k)">
            <span class="ov-medal is-big"
              ><img v-if="medal(rank.cur)" :src="medal(rank.cur)" alt="" /><template v-else>{{ e.ini(rank.cur.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ rank.cur.n }}</b>
              <span class="ov-sub">Current rank</span>
            </span>
          </button>
          <template v-if="rank.next">
            <span class="ov-step" aria-hidden="true">
              <span class="ov-step-pct">{{ pct(rank.next) }}%</span>
              <span class="ov-meter"><i :style="{ transform: `scaleX(${pct(rank.next) / 100})` }"></i></span>
            </span>
            <button type="button" class="ov-item ov-rank is-next" @click="emit('goto', rank.next.k)">
              <span class="ov-medal is-big"
                ><img v-if="medal(rank.next)" :src="medal(rank.next)" alt="" /><template v-else>{{ e.ini(rank.next.n) }}</template></span
              >
              <span class="ov-t">
                <b>{{ rank.next.n }}</b>
                <span class="ov-sub"
                  >{{ rank.why }}<span class="sr-only"> · {{ pct(rank.next) }}%</span></span
                >
              </span>
            </button>
          </template>
        </div>
        <div v-if="rank.co || mineTabs.length" class="ov-co">
          <button v-if="rank.co" type="button" class="ov-item is-earned" @click="emit('tab', rank.co.k.slice(1))">
            <span class="ov-medal"
              ><img v-if="medal(rank.co)" :src="medal(rank.co)" alt="" /><template v-else>{{ e.ini(rank.co.n) }}</template></span
            >
            <span class="ov-t"
              ><b>{{ rank.co.n }}</b
              ><span class="ov-sub">Your company</span></span
            >
          </button>
          <div v-if="mineTabs.length" class="ov-groups">
            <button v-for="t in mineTabs" :key="t.id" type="button" class="ov-g" @click="emit('tab', t.id)">
              <span class="ov-g-row">
                <b>{{ /^co\d/.test(t.id) ? 'Company' : t.label }} accolades</b>
                <span class="ov-sub ov-nowrap">{{ t.e }} of {{ t.n }} earned</span>
              </span>
              <span class="ov-meter is-gold"><i :style="{ transform: `scaleX(${t.n ? t.e / t.n : 0})` }"></i></span>
            </button>
          </div>
        </div>
        <p v-if="!rank.cur && !rank.next && !rank.co" class="ov-empty">Your rank and company come from your Discord roles. None are there yet.</p>
      </div>

      <button type="button" class="ov-panel surface ov-dm" @click="emit('tab', 'draconis')">
        <h3>Draconis · {{ dm.month }}</h3>
        <span class="ov-dm-n"
          ><strong>{{ dm.total }}</strong> points</span
        >
        <span class="ov-sub">
          {{ dm.m ? `${dm.m[1]} Draconis reached. ` : '' }}{{ dm.up ? `${dm.up[0] - dm.total} more to ${dm.up[1]}` : 'Highest medal reached' }}
        </span>
        <span class="ov-meter" :class="{ 'is-gold': dm.m }">
          <i :style="{ transform: `scaleX(${Math.min(100, dm.total) / 100})` }"></i>
        </span>
      </button>

      <div v-for="[title, list, none] in near" :key="title" class="ov-panel surface">
        <h3>Closest to done · {{ title }}</h3>
        <div v-if="list.length" class="ov-list">
          <button v-for="a in list" :key="a.k" type="button" class="ov-item" @click="gap(a) ? emit('goto', a.k, stepBy[a.k].at) : emit('goto', a.k)">
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b><span v-if="mine(a)" class="ov-you">Yours</span> {{ a.n }}</b>
              <span v-if="gap(a)" class="ov-do">{{ gap(a) }}</span>
              <span class="ov-sub">{{ pct(a) }}% · {{ about(a) }}</span>
              <span class="ov-meter"><i :style="{ transform: `scaleX(${pct(a) / 100})` }"></i></span>
            </span>
          </button>
        </div>
        <p v-else class="ov-empty">{{ none }}</p>
      </div>

      <div class="ov-panel surface">
        <h3>Recently earned</h3>
        <div v-if="recent.length" class="ov-list">
          <button v-for="a in recent" :key="a.k" type="button" class="ov-item is-earned" @click="emit('goto', a.k)">
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ a.n }}</b><span class="ov-sub">{{ e.fmtDate(docket.record[a.k].date) }}</span>
            </span>
          </button>
        </div>
        <p v-else class="ov-empty">Tick an accolade as earned and it lands here with its date.</p>
      </div>

      <div class="ov-panel surface span-2">
        <div class="ov-head">
          <h3>Missing links</h3>
          <button v-if="missing.length > LINKS_SHOWN" type="button" class="btn-ghost btn-sm" :aria-expanded="allMissing" @click="allMissing = !allMissing">
            {{ allMissing ? 'Show less' : `Show all (${missing.length})` }}
          </button>
        </div>
        <p class="ov-hint">Ticked, but no report or granted-post link saved yet.</p>
        <div v-if="missing.length" class="ov-list is-wide">
          <button
            v-for="[a, n] in allMissing ? missing : missing.slice(0, LINKS_SHOWN)"
            :key="a.k"
            type="button"
            class="ov-item"
            @click="emit('links', a.k, n[0].at)"
          >
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ a.n }}</b>
              <span class="ov-sub">
                {{
                  n
                    .slice(0, 3)
                    .map((x) => x.text)
                    .join(', ')
                }}{{ n.length > 3 ? ` and ${n.length - 3} more` : '' }}
              </span>
            </span>
          </button>
        </div>
        <p v-else class="ov-empty">Every ticked item has its link.</p>
      </div>

      <div class="ov-panel surface">
        <h3>Expiring</h3>
        <p class="ov-hint">Leaderboard accolades last at least 60 days, or 2 weeks after the next major patch.</p>
        <div v-if="expiring.length" class="ov-list">
          <button v-for="[a, d] in expiring" :key="a.k" type="button" class="ov-item" @click="emit('goto', a.k)">
            <span class="ov-medal"
              ><img v-if="medal(a)" :src="medal(a)" alt="" /><template v-else>{{ e.ini(a.n) }}</template></span
            >
            <span class="ov-t">
              <b>{{ a.n }}</b>
              <span class="ov-sub" :class="{ 'is-warn': d <= 14 }">{{ expText(d) }}</span>
            </span>
          </button>
        </div>
        <p v-else class="ov-empty">No leaderboard accolade held right now.</p>
      </div>

      <div class="ov-panel surface span-3">
        <h3>By group</h3>
        <div class="ov-groups is-wide">
          <button v-for="x in groups" :key="x.g" type="button" class="ov-g" @click="emit('tab', x.tab)">
            <span class="ov-g-row"
              ><b>{{ x.g }}</b
              ><span class="ov-sub">{{ x.e }} / {{ x.n }}</span></span
            >
            <span class="ov-meter is-gold"><i :style="{ transform: `scaleX(${x.e / x.n})` }"></i></span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ov-lede {
  margin: -0.4rem 0 1rem;
  color: var(--color-smoke);
}
/* rows: Tracked, Ready to submit, rank & company + Draconis, closest to done + recent, missing links + expiring, groups */
.ov-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.9rem;
}
.span-2 {
  grid-column: span 2;
}
.span-3 {
  grid-column: 1 / -1;
}
.ov-list.is-wide,
.ov-groups.is-wide {
  grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
  column-gap: 1.6rem;
  align-items: start; /* a row with a longer text does not move its neighbour's name */
}
@media (max-width: 1100px) {
  .ov-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .span-2 {
    grid-column: 1 / -1;
  }
}
@media (max-width: 700px) {
  .ov-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.ov-panel {
  display: grid;
  align-content: start;
  gap: 0.6rem;
  width: 100%;
  padding: 1rem;
  border-radius: var(--radius-md);
}
h3 {
  margin: 0;
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--color-bone);
}
.ov-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 1rem;
}
.ov-hint,
.ov-empty {
  margin: 0;
  font-size: var(--text-sm);
  line-height: 1.45;
  color: var(--color-smoke);
}
.ov-list {
  display: grid;
  gap: 0.25rem;
}
.ov-item,
.ov-g,
.ov-dm {
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.ov-item {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: calc(100% + 1rem);
  min-height: var(--tap);
  margin: 0 -0.5rem;
  padding: 0.25rem 0.5rem;
  border: 0;
  border-radius: var(--radius-sm, 2px);
  background: none;
}
@media (hover: hover) and (pointer: fine) {
  .ov-item:hover,
  .ov-g:hover {
    background: color-mix(in srgb, var(--color-bone) 5%, transparent);
  }
}
.ov-medal {
  flex: none;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  color: var(--color-smoke);
  display: grid;
  place-items: center;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 50%;
  border: 1px solid var(--color-ash);
  background: var(--color-obsidian);
}
.ov-medal img {
  width: 1.85rem;
  height: 1.85rem;
  object-fit: contain;
}
.ov-item:not(.is-earned) .ov-medal img {
  filter: grayscale(0.6) brightness(0.8);
}
.is-earned .ov-medal {
  border-color: color-mix(in srgb, var(--color-gold) 55%, var(--color-ash));
}
.ov-t {
  display: grid;
  gap: 0.2rem;
  flex: 1;
  min-width: 0;
}
.ov-t b,
.ov-g b {
  font-family: var(--font-display);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.15;
  color: var(--color-bone);
}
.is-earned .ov-t b {
  color: var(--color-gold);
}
.ov-sub {
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
/* the next step of a tracked card: two lines at most, the card has the whole text */
.ov-do {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: var(--text-sm);
  line-height: 1.35;
  color: var(--color-drake);
}
.ov-do.is-warn {
  color: var(--color-ember);
}
/* one mission for several tracked cards: a bar that opens, as a card's Requirements */
.ov-plan {
  display: grid;
  gap: 0.6rem;
}
.ov-plan-head {
  display: flex;
  align-items: center;
  gap: 0.9rem;
  width: 100%;
  min-height: var(--tap);
  padding: 0.5rem 0.9rem;
  border: 1px solid color-mix(in srgb, var(--color-drake) 45%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-drake) 9%, transparent);
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
/* they cannot share a run: said before the bar is opened, in words and with a sign */
.ov-plan-head.is-warn {
  border-color: color-mix(in srgb, var(--color-ember) 55%, transparent);
  background: color-mix(in srgb, var(--color-ember) 10%, transparent);
}
.ov-split {
  display: flex;
  gap: 0.45rem;
  font-size: var(--text-sm);
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-ember);
}
.ov-split svg {
  flex: none;
  width: 1.1em;
  height: 1.1em;
  margin-top: 0.12em;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.ov-plan-head::before,
.ov-needs button::before {
  content: '';
  flex: none;
  width: 0.4rem;
  height: 0.4rem;
  border-right: 1.5px solid var(--color-drake);
  border-bottom: 1.5px solid var(--color-drake);
  transform: rotate(-45deg);
}
.ov-plan-head[aria-expanded='true']::before,
.ov-needs button[aria-expanded='true']::before {
  transform: rotate(45deg);
}
.ov-plan-body {
  display: grid;
  gap: 0.6rem;
}
.ov-plan-body .ov-item {
  align-items: flex-start;
}
/* what a card still needs: under its text, past the medal */
.ov-needs {
  margin-left: 3.15rem;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.ov-needs button {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: var(--tap);
  padding: 0.25rem 0.5rem 0.25rem 0.2rem;
  border: 0;
  background: none;
  font: inherit;
  color: var(--color-bone);
  cursor: pointer;
}
.ov-needs ul {
  display: grid;
  gap: 0.25rem;
  margin: 0 0 0.5rem;
  padding-left: 1.1rem;
  list-style: disc;
  line-height: 1.45;
}
.ov-nowrap {
  white-space: nowrap;
}
.ov-sub.is-warn {
  color: var(--color-ember);
}
.ov-you {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  color: var(--color-drake);
}
.ov-meter {
  display: block;
  height: 3px;
  overflow: hidden;
  background: var(--color-ash);
}
.ov-meter i {
  display: block;
  height: 100%;
  background: var(--color-drake);
  transform-origin: left;
}
.ov-meter.is-gold i {
  background: var(--color-gold);
}
/* rank path: current rank, the way there, the next rank (mirrored) */
.ov-path {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(5rem, 10rem) minmax(0, 1fr);
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm, 2px);
  background: color-mix(in srgb, var(--color-obsidian) 70%, transparent);
}
.ov-path:not(:has(.ov-step)) {
  grid-template-columns: minmax(0, 1fr);
}
.ov-rank.is-next {
  flex-direction: row-reverse;
  text-align: right;
}
.ov-medal.is-big {
  width: 3.2rem;
  height: 3.2rem;
  font-size: var(--text-base, 1rem);
}
.ov-medal.is-big img {
  width: 2.5rem;
  height: 2.5rem;
}
.ov-rank.is-earned .ov-medal {
  box-shadow: 0 0 0.9rem color-mix(in srgb, var(--color-gold) 25%, transparent);
}
.ov-rank .ov-t b {
  font-size: var(--text-lg, 1.15rem);
}
.ov-step {
  display: grid;
  gap: 0.35rem;
  justify-items: center;
}
.ov-step-pct {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  color: var(--color-drake);
}
.ov-step .ov-meter {
  width: 100%;
  height: 4px;
}
.ov-co {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: center;
  column-gap: 1.6rem;
}
@media (max-width: 700px) {
  .ov-path,
  .ov-co {
    grid-template-columns: minmax(0, 1fr);
  }
  .ov-rank.is-next {
    flex-direction: row;
    text-align: left;
  }
}
.ov-groups {
  display: grid;
  gap: 0.35rem;
}
.ov-g {
  display: grid;
  gap: 0.35rem;
  min-height: var(--tap);
  padding: 0.4rem 0.5rem;
  margin: 0 -0.5rem;
  border: 0;
  border-radius: var(--radius-sm, 2px);
  background: none;
}
.ov-g-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.6rem;
}
.ov-dm {
  border: 1px solid var(--color-ash);
}
@media (hover: hover) and (pointer: fine) {
  .ov-dm:hover {
    border-color: var(--color-drake);
  }
}
.ov-dm-n {
  color: var(--color-smoke);
}
.ov-dm-n strong {
  font-family: var(--font-display);
  font-size: var(--text-2xl, 1.8rem);
  color: var(--color-gold);
}
</style>
