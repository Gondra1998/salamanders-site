<script setup>
// The Draconis Medal in four views (user, 2026-12-20, after the Codex mockups): this month's report (count the victories,
// the medal follows the guild's points, write the application), the medal history (every granted month; the medal
// counts come from it: bindMedals in rules.js, on every change), the medals earned (each tier and how often), and the scoring rules. The
// sums and texts are the standalone tool's (engine dmCalc, dmText, dmTable); nothing here changes what is stored or how it counts.
import { computed, nextTick, ref } from 'vue'
import { isLink as https } from '../../lib/docket/links'
import { useDocket } from '../../stores/docket'
import DocketHold from './DocketHold.vue'
import DocketRibbon from './DocketRibbon.vue'
import DocketUrl from './DocketUrl.vue'

const emit = defineEmits(['post'])
// the view shown: the page keeps it, so that the medal cards under it stand only with the medals earned
const view = defineModel('view', { type: String, default: 'report' })
const docket = useDocket()
const e = computed(() => docket.engine)
const d = computed(() => e.value.DM())
const calc = computed(() => e.value.dmCalc(d.value))

// a medal's picture: the guild's own emoji (the cards' too), still; no medal yet shows the first, greyed (.dim)
const coin = (n) => {
  const x = docket.emoji[e.value.BY['dm' + (n || 'Cuprum')]?.e]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.webp?size=160` : null
}
// the tiers, lowest first, each with the points it spans
const tiers = computed(() =>
  [...e.value.DMEDALS].reverse().map(([min, n], i, all) => ({ n, min, range: all[i + 1] ? `${min}–${all[i + 1][0] - 1}` : `${min}+` })),
)
const medalOf = (p) => e.value.dmMedal(p)?.[1] ?? ''
const card = (n) => e.value.BY['dm' + n]

const next = computed(() => {
  const { total, up } = calc.value
  return up ? `${up[0] - total} ${up[0] - total === 1 ? 'point' : 'points'} to ${up[1]} Draconis` : 'Highest medal reached'
})
// the way from the medal held (or none) to the next one, for the bar under it
const toNext = computed(() => {
  const { total, m, up } = calc.value
  if (!up) return 1
  const from = m?.[0] ?? 0
  return Math.min(1, Math.max(0, (total - from) / (up[0] - from)))
})

// the year a report month belongs to: a month later than this one is last year's (as Granted files it)
const yearOf = (mo) => {
  const now = new Date()
  return now.getFullYear() - (e.value.MONTHS.indexOf(mo) > now.getMonth() ? 1 : 0)
}

// Every change runs on the engine (DM() fills in a missing month and text) and is saved.
const dm = (fn) => docket.mutate((en) => fn(en.DM(), en))
const setCount = (k, v) => dm((x) => (x.c[k] = Math.max(0, parseInt(v, 10) || 0)))
const stepCount = (k, by) => dm((x) => (x.c[k] = Math.max(0, x.c[k] + by)))
const setMonth = (mo) => dm((x) => (x.month = mo))
const reroll = () => dm((x, en) => (x.t = en.roll()))
const resetCounts = () =>
  dm((x, en) => {
    en.DSTATS.forEach(([k]) => (x.c[k] = 0))
    x.w = []
  })
// Siege: a run a line, the wave it reached; a point for every five waves (engine wavePts)
const waveOf = (v) => Math.min(Math.max(parseInt(v, 10) || 0, 0), 999)
const newWave = ref('')
const waveField = ref(null)
const siege = computed(() => {
  const runs = d.value.w.map((w) => [w, e.value.wavePts(w)])
  return { g: 'Siege Mode', runs, total: runs.reduce((t, [, p]) => t + p, 0) }
})
function addWave() {
  const w = waveOf(newWave.value)
  if (!w) return waveField.value?.focus()
  dm((x) => x.w.push(w))
  newWave.value = ''
  waveField.value?.focus()
}
// a run emptied (or set to 0) goes
const setWave = (i, v) => dm((x) => (waveOf(v) ? (x.w[i] = waveOf(v)) : x.w.splice(i, 1)))
const removeWave = (i) => dm((x) => x.w.splice(i, 1))
// a month's entry, with an id of its own: what is edited, and what a draft merges, is that entry wherever it stands (Codex 21 to 23, 2026-12-31)
const newMonth = (y, mo, p) => ({ id: crypto.randomUUID().slice(0, 8), y: String(y), mo, p, u: '', x: '' })
const awarded = ref('')
function award() {
  const got = dm((x, en) => {
    const { m, total } = en.dmCalc(x)
    if (!m) return null
    const y = yearOf(x.month)
    // one medal a month: pressing again updates that month's row instead of adding another
    const row = (x.h ||= []).find((r) => r.y === String(y) && r.mo === x.month)
    if (row) row.p = String(total)
    else x.h.push(newMonth(y, x.month, String(total)))
    return [m[1], row ? 'Updated' : 'Added', `${x.month} ${y}`]
  })
  if (got) awarded.value = `${got[1]} ${got[0]} Draconis for ${got[2]} in your medal history.`
}

// The counters by group. Stratagems are a table, difficulty across and frequency down, as the guild's sheet has them;
// the others a line each. A group folds, and folded says what it holds.
const short = (name) => name.replace(/ Stratagems$/, '').replace(/^Siege Mode /, '')
const each = (w) => `${w} ${w > 1 ? 'pts' : 'pt'} each`
const groups = computed(() =>
  e.value.DGROUPS.map(([g, list]) => {
    const cells = list.map((c) => [/^(\w+) (Substantial|Absolute) Stratagems$/.exec(c[1]), ...c])
    const grid = cells.every((c) => c[0])
    const cols = grid ? [...new Set(cells.map((c) => c[0][2]))] : []
    const rows = grid
      ? [...new Set(cells.map((c) => c[0][1]))].map((r) => [r, cols.map((col) => cells.find((c) => c[0][1] === r && c[0][2] === col).slice(1))])
      : []
    const total = list.reduce((t, [k, , w]) => t + d.value.c[k] * w, 0)
    const held = list.filter(([k]) => d.value.c[k]).map(([k, n]) => `${short(n)} × ${d.value.c[k]}`)
    return { g, list, grid, cols, rows, total, held }
  }),
)
const fold = ref({})
const isOpen = (x) => fold.value[x.g] ?? !(/Siege/.test(x.g) && !x.total)

// History: the newest year and month first; a month reads as one line, Edit opens its fields (one at a time)
const rows = computed(() => e.value.dmRows())
const years = computed(() =>
  e.value
    .dmYears()
    .map(([y, rs]) => [y, [...rs].reverse(), rs.reduce((t, r) => t + (parseInt(r.p, 10) || 0), 0)])
    .reverse(),
)
const recent = computed(() => [...rows.value].reverse().slice(0, 4))
// what the medal cards say: the history's medals, or those counted by hand while it holds none
const counts = computed(() => Object.fromEntries(tiers.value.map(({ n }) => [n, docket.record['dm' + n]?.n || 0])))
const earned = computed(() => Object.values(counts.value).reduce((t, n) => t + n, 0))
const tiersHeld = computed(() => Object.values(counts.value).filter(Boolean).length)
// another row of the same month and year: one medal a month
const twin = (r) => rows.value.some((o) => o.id !== r.id && o.y === r.y && o.mo === r.mo)

const editRow = (id, field, value) =>
  dm((x) => {
    const row = x.h?.find((r) => r.id === id)
    if (row) row[field] = value // else another device took it out
  })
const editing = ref(null) // the id of the month whose fields are open
const history = ref(null)
const toggle = (id) => (editing.value = editing.value === id ? null : id)
async function edit(id) {
  view.value = 'history'
  editing.value = id
  await nextTick()
  history.value?.querySelector('.dm-edit input, .dm-edit select')?.focus()
}
async function addRow() {
  const now = new Date()
  const row = newMonth(now.getFullYear(), e.value.MONTHS[now.getMonth()], '')
  dm((x) => (x.h ||= []).push(row))
  await edit(row.id)
}
const removeRow = (id) => {
  editing.value = null
  dm((x) => (x.h = (x.h ?? []).filter((r) => r.id !== id)))
}

const writeApp = () =>
  emit('post', {
    title: 'Application · Draconis Medal',
    hint: 'Your counts for the month and the points they make. Edit the text here before copying.',
    texts: [e.value.dmText(d.value)],
  })
const copyTable = () =>
  emit('post', {
    title: 'Draconis Medals Table',
    hint: 'Your months by year with medal, link and points, and the total. Long tables are split by year into messages Discord can send (4,000 characters with Nitro in Settings, else 2,000).',
    texts: e.value.dmTable(),
  })

// the views, as tabs: arrow keys move between them, Tab goes on into the one shown
const ICON = {
  report: ['M9 3.5h6v3H9z', 'M8 5H5.5v15.5h13V5H16', 'M8.5 11h7M8.5 15h4.5'],
  history: ['M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0', 'M12 7.5V12l3 2'],
  medals: ['M8 3l2.5 6M16 3l-2.5 6', 'M7 15a5 5 0 1 0 10 0a5 5 0 1 0 -10 0', 'M12 12.6l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z'],
  rules: ['M3 5.5c3-1 6-1 9 1c3-2 6-2 9-1v13c-3-1-6-1-9 1c-3-2-6-2-9-1z', 'M12 6.5v13'],
  edit: ['M4.5 19.5l1-4L15 6l3 3l-9.5 9.5z', 'M13 8l3 3'],
  link: ['M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1', 'M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
}
const VIEWS = [
  ['report', 'Monthly report', 'Report'],
  ['history', 'Medal history', 'History'],
  ['medals', 'Medals earned', 'Medals'],
  ['rules', 'Scoring rules', 'Rules'],
]
const tabs = ref(null)
function onKey(ev, i) {
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: VIEWS.length - 1 }[ev.key]
  if (to === undefined) return
  ev.preventDefault()
  const j = (to + VIEWS.length) % VIEWS.length
  view.value = VIEWS[j][0]
  tabs.value?.querySelectorAll('[role="tab"]')[j]?.focus()
}
</script>

<template>
  <div class="dm">
    <div ref="tabs" class="dm-tabs" role="tablist" aria-label="Draconis Medals">
      <button
        v-for="([id, label, brief], i) in VIEWS"
        :id="'dm-tab-' + id"
        :key="id"
        type="button"
        role="tab"
        class="dm-tab"
        :class="{ on: view === id, end: id === 'rules' }"
        :aria-selected="view === id"
        :aria-controls="'dm-view-' + id"
        :tabindex="view === id ? 0 : -1"
        @click="view = id"
        @keydown="onKey($event, i)"
      >
        <svg class="dm-icon" viewBox="0 0 24 24" aria-hidden="true"><path v-for="p in ICON[id]" :key="p" :d="p" /></svg>
        <span class="dm-long">{{ label }}</span><span class="dm-brief" :class="{ 'sr-only': id === 'rules' }">{{ brief }}</span>
      </button>
    </div>

    <!-- Monthly report: the counters, and beside them the medal they make -->
    <section v-if="view === 'report'" id="dm-view-report" class="dm-report" role="tabpanel" aria-labelledby="dm-tab-report">
      <div class="surface dm-log">
        <div class="dm-head">
          <h3 class="dm-h">Activity log</h3>
          <label class="dm-month">
            <span class="sr-only">Month</span>
            <select class="field-forge" :value="d.month" @change="setMonth($event.target.value)">
              <option v-for="mo in e.MONTHS" :key="mo" :value="mo">{{ mo }} {{ yearOf(mo) }}</option>
            </select>
          </label>
          <DocketHold class="dm-reset" @done="resetCounts">Hold to reset</DocketHold>
        </div>
        <p class="dm-sub">Victories with at least one other Salamander: Operations on Substantial or higher, Siege on Substantial or Absolute.</p>

        <details v-for="x in groups" :key="x.g" class="dm-grp" :open="isOpen(x)" @toggle="fold[x.g] = $event.target.open">
          <summary>
            <h4 class="dm-gname">{{ x.g }}</h4>
            <span v-if="x.held.length" class="dm-held">{{ x.held.join(' · ') }}</span>
            <span class="dm-gpts" :class="{ on: x.total }">{{ x.total }} pts</span>
          </summary>

          <div v-if="x.grid" class="dm-grid" :style="{ '--cols': x.cols.length }">
            <span></span>
            <span v-for="col in x.cols" :key="col" class="dm-colhead">{{ col }}</span>
            <template v-for="[r, cells] in x.rows" :key="r">
              <span class="dm-rowhead">{{ r }}</span>
              <div v-for="[k, name, w] in cells" :key="k" class="dm-cell" :class="{ on: d.c[k] }">
                <div class="dm-ctr">
                  <button type="button" class="btn-ghost btn-sm" :aria-label="`${name} minus one`" :disabled="!d.c[k]" @click="stepCount(k, -1)">−</button>
                  <input
                    class="field-forge"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    :value="d.c[k]"
                    :aria-label="`${name} count`"
                    @change="setCount(k, $event.target.value)"
                  />
                  <button type="button" class="btn-ghost btn-sm" :aria-label="`${name} plus one`" @click="stepCount(k, 1)">+</button>
                </div>
                <span class="dm-w">{{ each(w) }}</span>
              </div>
            </template>
          </div>
          <div v-else class="dm-list">
            <div v-for="[k, name, w] in x.list" :key="k" class="dm-row" :class="{ on: d.c[k] }">
              <b class="dm-name">{{ short(name) }}</b>
              <span class="dm-w">{{ each(w) }}</span>
              <div class="dm-ctr">
                <button type="button" class="btn-ghost btn-sm" :aria-label="`${name} minus one`" :disabled="!d.c[k]" @click="stepCount(k, -1)">−</button>
                <input
                  class="field-forge"
                  type="number"
                  min="0"
                  inputmode="numeric"
                  :value="d.c[k]"
                  :aria-label="`${name} count`"
                  @change="setCount(k, $event.target.value)"
                />
                <button type="button" class="btn-ghost btn-sm" :aria-label="`${name} plus one`" @click="stepCount(k, 1)">+</button>
              </div>
            </div>
          </div>
        </details>

        <details class="dm-grp" :open="isOpen(siege)" @toggle="fold[siege.g] = $event.target.open">
          <summary>
            <h4 class="dm-gname">Siege Mode</h4>
            <span v-if="siege.runs.length" class="dm-held">{{ siege.runs.map(([w]) => 'Wave ' + w).join(' · ') }}</span>
            <span class="dm-gpts" :class="{ on: siege.total }">{{ siege.total }} pts</span>
          </summary>
          <div class="dm-list">
            <div v-for="([w, p], i) in siege.runs" :key="i" class="dm-row dm-wave on" data-by-place>
              <b class="dm-name">Run {{ i + 1 }}</b>
              <span class="dm-w">{{ p }} {{ p === 1 ? 'pt' : 'pts' }}</span>
              <div class="dm-ctr">
                <label class="dm-wavein"
                  ><span>Wave</span
                  ><input
                    class="field-forge"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    :value="w"
                    :aria-label="`Run ${i + 1} wave reached`"
                    @change="setWave(i, $event.target.value)"
                /></label>
                <button type="button" class="btn-ghost btn-sm" :aria-label="`Remove run ${i + 1}`" @click="removeWave(i)">×</button>
              </div>
            </div>
            <form class="dm-row dm-addwave" @submit.prevent="addWave">
              <label class="dm-name" for="dm-newwave">Wave reached</label>
              <span class="dm-w">1 pt per 5 waves</span>
              <div class="dm-ctr">
                <input id="dm-newwave" ref="waveField" v-model="newWave" class="field-forge" type="number" min="1" inputmode="numeric" placeholder="25" />
                <button type="submit" class="btn-ghost btn-sm dm-addbtn">Add run</button>
              </div>
            </form>
          </div>
        </details>
      </div>

      <aside class="surface dm-medal" :class="{ won: calc.m }" aria-label="This month's medal">
        <p class="dm-kicker dm-rule">Current medal</p>
        <img v-if="coin(calc.m?.[1])" class="dm-coin" :class="{ dim: !calc.m }" :src="coin(calc.m?.[1])" alt="" width="160" height="160" />
        <div class="dm-score">
          <strong class="dm-mname">{{ calc.m ? calc.m[1] + ' Draconis' : 'No medal yet' }}</strong>
          <p class="dm-total">
            <b>{{ calc.total }}</b><template v-if="calc.up"> / {{ calc.up[0] }}</template> <span>pts</span><span class="sr-only"> this month</span>
          </p>
          <span class="dm-bar" aria-hidden="true"><span :style="{ width: toNext * 100 + '%' }"></span></span>
          <p class="dm-next">{{ next }}</p>
        </div>
        <div class="dm-acts">
          <button type="button" class="btn-ember btn-md" aria-haspopup="dialog" @click="writeApp">Write application</button>
          <button type="button" class="btn-drake btn-md" :disabled="!calc.m" @click="award">Record granted medal</button>
          <button type="button" class="btn-ghost btn-sm dm-reroll" @click="reroll">New wording</button>
        </div>
        <p v-if="awarded" class="dm-msg" role="status">{{ awarded }}</p>
      </aside>
    </section>

    <!-- Medal history: every granted month, by year -->
    <section v-else-if="view === 'history'" id="dm-view-history" ref="history" class="dm-history" role="tabpanel" aria-labelledby="dm-tab-history">
      <div class="dm-head">
        <div>
          <h3 class="dm-h">Medal history</h3>
          <p class="dm-sub">
            {{ rows.length }} granted {{ rows.length === 1 ? 'month' : 'months' }} ·
            <span class="dm-gold">{{ e.dmPoints() }} all-time points</span>
          </p>
        </div>
        <div class="dm-headacts">
          <button v-if="rows.length" type="button" class="btn-ghost btn-md" aria-haspopup="dialog" @click="copyTable">Copy table</button>
          <button type="button" class="btn-ember btn-md" @click="addRow">Add month</button>
        </div>
      </div>
      <p v-if="!years.length" class="dm-sub">No months yet. Record a granted medal in the monthly report, or add a month here.</p>

      <details v-for="([y, rs, sum], yi) in years" :key="y" class="surface dm-year" :open="yi === 0 || rs.some((r) => r.id === editing)">
        <summary>
          <b class="dm-y">{{ y || 'No year' }}</b>
          <span class="dm-sub"
            >{{ rs.length }} {{ rs.length > 1 ? 'months' : 'month' }} · <span class="dm-gold">{{ sum }} pts</span></span
          >
        </summary>
        <div class="dm-cols" aria-hidden="true"><span>Month</span><span>Medal</span><span>Points</span><span>Discord</span></div>
        <div v-for="r in rs" :key="r.id" class="dm-month-row" :class="{ open: editing === r.id }">
          <div class="dm-line">
            <span class="dm-when">{{ r.mo }} {{ r.y }}</span>
            <span class="dm-hmedal">
              <span v-if="medalOf(r.p)" class="dm-rib"><DocketRibbon :item="card(medalOf(r.p))" :held="1" /></span>
              <span>{{ medalOf(r.p) ? medalOf(r.p) + ' Draconis' : 'No medal' }}</span>
            </span>
            <span class="dm-hpts">{{ parseInt(r.p, 10) || 0 }} pts</span>
            <a v-if="https(r.u)" class="dm-link" :href="r.u.trim()" target="_blank" rel="noopener noreferrer">
              <svg class="dm-icon" viewBox="0 0 24 24" aria-hidden="true"><path v-for="p in ICON.link" :key="p" :d="p" /></svg>
              <span class="dm-linktext">Open post</span><span class="sr-only"> for {{ r.mo }} {{ r.y }}</span>
            </a>
            <span v-else class="dm-link dm-nolink">No post link</span>
            <span v-if="r.x" class="dm-note">{{ r.x }}</span>
            <button
              type="button"
              class="btn-ghost btn-sm dm-editbtn"
              :aria-expanded="editing === r.id"
              :aria-label="`${editing === r.id ? 'Done with' : 'Edit'} ${r.mo} ${r.y}`"
              @click="toggle(r.id)"
            >
              <template v-if="editing === r.id">Done</template>
              <svg v-else class="dm-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path v-for="p in ICON.edit" :key="p" :d="p" />
              </svg>
            </button>
          </div>
          <div v-if="editing === r.id" class="dm-edit">
            <label class="dm-field">
              <span>Month</span>
              <select class="field-forge" :value="r.mo" @change="editRow(r.id, 'mo', $event.target.value)">
                <option v-for="mo in e.MONTHS" :key="mo">{{ mo }}</option>
              </select>
            </label>
            <label class="dm-field"
              ><span>Year</span><input class="field-forge" inputmode="numeric" :value="r.y" @change="editRow(r.id, 'y', $event.target.value)"
            /></label>
            <label class="dm-field"
              ><span>Granted points</span><input class="field-forge" inputmode="numeric" :value="r.p" @change="editRow(r.id, 'p', $event.target.value)"
            /></label>
            <span class="dm-preview">
              <img v-if="coin(medalOf(r.p))" :class="{ dim: !medalOf(r.p) }" :src="coin(medalOf(r.p))" alt="" width="40" height="40" />
              {{ medalOf(r.p) ? medalOf(r.p) + ' Draconis' : 'No medal' }}
            </span>
            <p v-if="twin(r)" class="dm-twin">{{ r.mo }} {{ r.y }} already has a medal: one a month.</p>
            <label class="dm-field dm-wide"
              ><span>Discord post (optional)</span><DocketUrl :value="r.u" placeholder="Paste post link" @change="editRow(r.id, 'u', $event.trim())"
            /></label>
            <label class="dm-field dm-wide"
              ><span>Note (optional)</span><input class="field-forge" :value="r.x" placeholder="Add a note" @change="editRow(r.id, 'x', $event.target.value)"
            /></label>
            <DocketHold class="dm-rm" :aria-label="`Hold to remove ${r.mo} ${r.y}`" @done="removeRow(r.id)">Hold to remove</DocketHold>
          </div>
        </div>
      </details>
    </section>

    <!-- Medals earned: each tier and how often, then the latest months -->
    <section v-else-if="view === 'medals'" id="dm-view-medals" class="dm-earned" role="tabpanel" aria-labelledby="dm-tab-medals">
      <div class="dm-head">
        <h3 class="dm-h">Medals earned</h3>
        <p class="dm-sub">{{ earned }} {{ earned === 1 ? 'medal' : 'medals' }} · {{ tiersHeld }} of {{ tiers.length }} tiers</p>
      </div>
      <ul class="dm-tiers">
        <li v-for="t in tiers" :key="t.n" class="surface dm-tier" :class="{ none: !counts[t.n] }">
          <img v-if="coin(t.n)" class="dm-tcoin" :src="coin(t.n)" alt="" width="160" height="160" />
          <div class="dm-tname">
            <b
              >{{ t.n }} <span class="dm-times">×{{ counts[t.n] }}</span></b
            >
            <span class="dm-sub">{{ t.range }} pts</span>
          </div>
          <span class="dm-trib"><DocketRibbon :item="card(t.n)" :held="Math.max(counts[t.n], 1)" :dim="!counts[t.n]" /></span>
        </li>
      </ul>
      <div class="dm-head">
        <h3 class="dm-h">Recent awards</h3>
        <button v-if="rows.length" type="button" class="dm-textbtn" @click="view = 'history'">View history</button>
      </div>
      <p v-if="!recent.length" class="dm-sub">No granted months yet.</p>
      <div v-for="r in recent" :key="r.id" class="dm-line dm-recent">
        <span class="dm-when">{{ r.mo }} {{ r.y }}</span>
        <span class="dm-hmedal">
          <span v-if="medalOf(r.p)" class="dm-rib"><DocketRibbon :item="card(medalOf(r.p))" :held="1" /></span>
          <span>{{ medalOf(r.p) ? medalOf(r.p) + ' Draconis' : 'No medal' }}</span>
        </span>
        <span class="dm-hpts">{{ parseInt(r.p, 10) || 0 }} pts</span>
        <button type="button" class="btn-ghost btn-sm dm-editbtn" :aria-label="`Edit ${r.mo} ${r.y}`" @click="edit(r.id)">
          <svg class="dm-icon" viewBox="0 0 24 24" aria-hidden="true"><path v-for="p in ICON.edit" :key="p" :d="p" /></svg>
        </button>
      </div>
    </section>

    <!-- Scoring rules: what counts, what each is worth, and the tiers -->
    <section v-else id="dm-view-rules" class="dm-rules" role="tabpanel" aria-labelledby="dm-tab-rules">
      <div class="surface dm-rulebox">
        <h3 class="dm-h">What counts</h3>
        <p class="dm-sub">
          Victories this month with at least one other Salamander. Operations: Substantial or higher. Siege: Substantial or Absolute. A month's points make one
          medal, the highest tier they reach.
        </p>
        <dl class="dm-worth">
          <template v-for="[g, list] in e.DGROUPS" :key="g">
            <dt class="dm-gname">{{ g }}</dt>
            <dd v-for="[k, name, w] in list" :key="k">
              <span>{{ name }}</span><span class="dm-gold">{{ each(w) }}</span>
            </dd>
          </template>
          <dt class="dm-gname">Siege Mode</dt>
          <dd><span>Each run: the wave it reached, Wave 25 is 5 pts, Wave 32 is 6</span><span class="dm-gold">1 pt per 5 waves</span></dd>
        </dl>
      </div>
      <div class="surface dm-rulebox">
        <h3 class="dm-h">Tiers</h3>
        <ul class="dm-tierlist">
          <li v-for="t in tiers" :key="t.n">
            <img v-if="coin(t.n)" :src="coin(t.n)" alt="" width="44" height="44" />
            <span>{{ t.n }} Draconis</span>
            <span class="dm-gold">{{ t.range }} pts</span>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dm {
  display: grid;
  gap: 1rem;
  margin-bottom: 1.5rem;
}
.dm-sub {
  margin: 0;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dm-gold {
  color: var(--color-gold);
}
.dm-kicker {
  margin: 0;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--color-gold);
}
.dm-h {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 600;
  line-height: 1.1;
  color: var(--color-bone);
}
.dm-icon {
  width: 1.15rem;
  height: 1.15rem;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* the views: underline tabs, Scoring rules at the far end */
.dm-tabs {
  display: flex;
  border-bottom: 1px solid var(--color-ash);
}
.dm-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-height: var(--tap);
  padding: 0.7rem 1rem;
  border: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  background: none;
  font-family: var(--font-display);
  font-size: var(--text-base);
  letter-spacing: 0.02em;
  color: var(--color-pewter);
  cursor: pointer;
}
.dm-tab.on {
  border-bottom-color: var(--color-gold);
  color: var(--color-gold);
}
@media (hover: hover) and (pointer: fine) {
  .dm-tab:not(.on):hover {
    color: var(--color-bone);
  }
}
.dm-tab.end {
  margin-left: auto;
}
.dm-brief {
  display: none;
}

.dm-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem 1rem;
}
.dm-headacts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

/* Monthly report: the log, and the medal beside it */
.dm-report {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(17rem, 22rem);
  align-items: start;
  gap: 1rem;
}
.dm-log {
  display: grid;
  gap: 0.8rem;
  padding: 1rem 1.1rem 1.1rem;
  border-radius: var(--radius-md);
}
.dm-log .dm-head {
  justify-content: flex-start;
}
.dm-log .dm-h {
  margin-right: auto;
}
.dm-month select {
  min-height: var(--tap);
  font-size: max(16px, var(--text-base));
}
.dm-grp {
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: rgba(5, 10, 8, 0.35);
}
.dm-grp > summary {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-height: 3rem;
  padding: 0.4rem 1rem;
  cursor: pointer;
  list-style: none;
}
.dm-grp > summary::-webkit-details-marker {
  display: none;
}
.dm-grp > summary::after {
  content: '';
  flex: none;
  width: 0.5rem;
  height: 0.5rem;
  margin: -0.2rem 0.2rem 0 0.4rem;
  border-right: 2px solid var(--color-smoke);
  border-bottom: 2px solid var(--color-smoke);
  transform: rotate(45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dm-grp[open] > summary::after {
  margin-top: 0.25rem;
  transform: rotate(225deg);
}
.dm-grp[open] > summary {
  border-bottom: 1px solid var(--color-ash);
  background: rgba(255, 255, 255, 0.02);
}
.dm-gname {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 600;
  color: var(--color-bone);
}
.dm-held {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dm-grp[open] .dm-held {
  display: none;
}
.dm-gpts {
  margin-left: auto;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--color-smoke);
}
.dm-gpts.on {
  color: var(--color-gold);
}
.dm-list {
  padding: 0.2rem 1rem 0.4rem;
}
.dm-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.4rem 1.2rem;
  min-height: 3.2rem;
  border-bottom: 1px solid var(--color-ash);
}
/* a siege run: its wave in a field, × beside it; the last line adds one */
.dm-wavein {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-right: 0.5rem;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dm-wavein input {
  border-radius: var(--radius-md);
  margin: 0;
}
.dm-addwave input {
  width: 4.2rem;
}
.dm-ctr .dm-addbtn {
  width: auto;
  padding-inline: 0.8rem;
  font-family: var(--font-display);
  font-size: var(--text-sm);
}
.dm-row:last-child {
  border-bottom: 0;
}
.dm-name {
  font-weight: 600;
  color: var(--color-pewter);
}
.dm-row.on .dm-name {
  color: var(--color-bone);
}
.dm-w {
  color: var(--color-gold);
  font-size: var(--text-sm);
  white-space: nowrap;
}
/* Stratagems: frequency down, difficulty across */
.dm-grid {
  display: grid;
  grid-template-columns: minmax(5rem, auto) repeat(var(--cols), minmax(0, 1fr));
}
.dm-grid > * {
  border-bottom: 1px solid var(--color-ash);
}
.dm-grid > :nth-last-child(-n + 3) {
  border-bottom: 0;
}
.dm-colhead {
  padding: 0.55rem 0.6rem;
  border-left: 1px solid var(--color-ash);
  text-align: center;
  font-family: var(--font-display);
  font-size: var(--text-base);
  font-weight: 600;
  color: var(--color-pewter);
}
.dm-rowhead {
  display: flex;
  align-items: center;
  padding: 0 1rem;
  font-weight: 600;
  color: var(--color-bone);
}
.dm-cell {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.3rem 0.8rem;
  padding: 0.55rem 0.6rem;
  border-left: 1px solid var(--color-ash);
}
/* − count +: one control, the three parts sharing their borders; square steps, the count in figures that keep their width */
.dm-ctr {
  display: flex;
  align-items: stretch;
}
.dm-ctr > * {
  border-radius: 0;
}
.dm-ctr > :first-child {
  border-radius: var(--radius-md) 0 0 var(--radius-md);
}
.dm-ctr > :last-child {
  border-radius: 0 var(--radius-md) var(--radius-md) 0;
}
.dm-ctr button {
  display: grid;
  place-items: center;
  width: 2.4rem;
  min-width: var(--tap);
  min-height: 2.4rem;
  padding: 0;
  color: var(--color-bone);
  font-family: var(--font-mono);
  font-size: var(--text-lg);
  line-height: 1;
}
.dm-ctr input {
  width: 3.2rem;
  min-height: 2.4rem;
  margin: 0 -1px;
  padding: 0.2rem;
  text-align: center;
  font-size: max(16px, var(--text-base));
  font-variant-numeric: tabular-nums;
  appearance: textfield;
  -moz-appearance: textfield;
}
.dm-ctr input::-webkit-inner-spin-button,
.dm-ctr input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.dm-ctr input:focus-visible {
  position: relative; /* its outline over the steps beside it */
}

/* the medal: the one warm frame on the view once a medal is reached */
.dm-medal {
  position: sticky;
  top: 1rem;
  display: grid;
  justify-items: center;
  gap: 0.8rem;
  padding: 1.1rem 1.2rem 1.2rem;
  border-radius: var(--radius-md);
  text-align: center;
}
.dm-medal.won {
  border-color: color-mix(in srgb, var(--color-ember) 55%, var(--color-ash));
}
.dm-rule {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: 100%;
}
.dm-rule::before,
.dm-rule::after {
  content: '';
  flex: 1;
  height: 1px;
  background: color-mix(in srgb, var(--color-gold) 45%, transparent);
}
.dm-coin {
  width: min(10rem, 60%);
  height: auto;
  filter: drop-shadow(0 6px 16px rgba(0, 0, 0, 0.7));
}
img.dim {
  opacity: 0.5;
  filter: grayscale(1);
}
.dm-score {
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  width: 100%;
}
.dm-mname {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--color-pewter);
}
.won .dm-mname {
  color: var(--color-bone);
}
.dm-total {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-variant-numeric: tabular-nums;
  color: var(--color-pewter);
}
.dm-total b {
  font-size: var(--text-2xl);
  color: var(--color-gold);
}
.dm-total span {
  font-size: var(--text-lg);
}
.dm-bar {
  display: block;
  width: 100%;
  height: 0.7rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-pill);
  background: rgba(5, 10, 8, 0.7);
  overflow: hidden;
}
.dm-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(180deg, var(--color-whitehot), var(--color-gold));
}
.dm-next {
  margin: 0;
  color: var(--color-bone);
}
.dm-acts {
  display: grid;
  gap: 0.6rem;
  width: 100%;
}
.dm-acts .btn-md {
  justify-content: center;
}
.dm-reroll {
  justify-self: center;
}
.dm-msg {
  margin: 0;
  color: var(--color-drake);
  font-size: var(--text-sm);
}

/* Medal history: a year a panel, a month a line */
.dm-history,
.dm-earned,
.dm-rules {
  display: grid;
  gap: 0.9rem;
}
.dm-year {
  border-radius: var(--radius-md);
}
.dm-year > summary {
  display: flex;
  align-items: center;
  gap: 1.2rem;
  min-height: 3.6rem;
  padding: 0.4rem 1.2rem;
  cursor: pointer;
  list-style: none;
}
.dm-year > summary::-webkit-details-marker {
  display: none;
}
.dm-year > summary::after {
  content: '';
  flex: none;
  width: 0.55rem;
  height: 0.55rem;
  margin: -0.25rem 0.3rem 0 auto;
  border-right: 2px solid var(--color-gold);
  border-bottom: 2px solid var(--color-gold);
  transform: rotate(45deg);
}
.dm-year[open] > summary::after {
  margin-top: 0.3rem;
  transform: rotate(225deg);
}
.dm-year[open] > summary {
  border-bottom: 1px solid var(--color-ash);
}
.dm-y {
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-bone);
}
.dm-year .dm-sub {
  font-size: var(--text-base);
  color: var(--color-pewter);
}
.dm-cols,
.dm-line {
  display: grid;
  grid-template-columns: minmax(8rem, 1.1fr) minmax(0, 2fr) 6rem 9rem 2.75rem;
  align-items: center;
  gap: 0.4rem 1rem;
}
.dm-cols {
  margin: 0 1.2rem;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--color-ash);
  font-weight: 600;
  color: var(--color-pewter);
}
.dm-cols > :nth-child(3) {
  text-align: right;
}
.dm-month-row {
  margin: 0 1.2rem;
  border-bottom: 1px solid var(--color-ash);
}
.dm-month-row:last-child {
  border-bottom: 0;
}
.dm-month-row.open {
  padding-bottom: 0.9rem;
}
.dm-line {
  min-height: 3.4rem;
  padding: 0.3rem 0;
}
.dm-when {
  font-weight: 600;
  color: var(--color-bone);
}
.dm-hmedal {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  color: var(--color-bone);
}
.dm-rib {
  display: block;
  flex: none;
  width: 5.2rem;
  height: 1.45rem;
}
.dm-hpts {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
  color: var(--color-gold);
}
.dm-link {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: var(--tap);
  color: var(--color-drake);
}
.dm-linktext {
  text-decoration: underline;
  text-underline-offset: 0.25em;
}
.dm-nolink {
  color: var(--color-faint);
  font-size: var(--text-sm);
}
.dm-note {
  grid-column: 2 / -2;
  margin-top: -0.4rem;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dm-editbtn {
  grid-column: -2;
  grid-row: 1;
  justify-self: end;
  justify-content: center;
  min-width: var(--tap);
  padding-inline: 0.5rem;
  border-color: transparent;
  color: var(--color-gold);
}
.dm-edit {
  display: grid;
  grid-template-columns: 10rem 6rem 8rem minmax(0, 1fr);
  align-items: end;
  gap: 0.7rem 0.8rem;
  padding: 0.8rem 0.9rem 0.9rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: rgba(5, 10, 8, 0.45);
}
.dm-field {
  display: grid;
  gap: 0.3rem;
  min-width: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dm-field input,
.dm-field select {
  width: 100%;
  min-height: var(--tap);
  font-size: max(16px, var(--text-base));
}
.dm-preview {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: var(--tap);
  color: var(--color-bone);
}
.dm-twin {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--color-vacant);
  font-size: var(--text-sm);
}
.dm-wide {
  grid-column: span 2;
}
.dm-rm {
  grid-column: 1 / -1;
  justify-self: end;
}

/* Medals earned: a tier a card */
.dm-tiers {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.8rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dm-tier {
  display: grid;
  justify-items: center;
  gap: 0.7rem;
  padding: 1rem 0.9rem 1.1rem;
  border-radius: var(--radius-md);
  text-align: center;
}
.dm-tcoin {
  width: 100%;
  max-width: 11rem;
  height: auto;
  filter: drop-shadow(0 5px 14px rgba(0, 0, 0, 0.7));
}
.dm-tier.none .dm-tcoin {
  opacity: 0.45;
  filter: grayscale(0.6) drop-shadow(0 5px 14px rgba(0, 0, 0, 0.7));
}
.dm-tname {
  display: grid;
  gap: 0.1rem;
}
.dm-tname b {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dm-times {
  color: var(--color-gold);
}
.dm-tier.none .dm-times {
  color: var(--color-smoke);
}
.dm-trib {
  display: block;
  width: 100%;
  max-width: 11rem;
  height: 1.9rem;
}
.dm-textbtn {
  min-height: var(--tap);
  padding: 0 0.2rem;
  border: 0;
  background: none;
  font: inherit;
  color: var(--color-gold);
  cursor: pointer;
}
.dm-recent {
  grid-template-columns: minmax(8rem, 1.1fr) minmax(0, 2fr) 6rem 2.75rem;
  padding: 0.3rem 0.2rem;
  border-bottom: 1px solid var(--color-ash);
}

/* Scoring rules */
.dm-rules {
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  align-items: start;
}
.dm-rulebox {
  display: grid;
  gap: 0.8rem;
  padding: 1rem 1.2rem 1.2rem;
  border-radius: var(--radius-md);
}
.dm-worth {
  display: grid;
  margin: 0;
}
.dm-worth dt {
  margin-top: 0.6rem;
  font-size: var(--text-base);
}
.dm-worth dd {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin: 0;
  padding: 0.35rem 0;
  border-bottom: 1px solid var(--color-ash);
  color: var(--color-pewter);
}
.dm-tierlist {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dm-tierlist li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.9rem;
  padding: 0.45rem 0;
  border-bottom: 1px solid var(--color-ash);
  font-family: var(--font-display);
  font-size: var(--text-lg);
  color: var(--color-bone);
}
.dm-tierlist li:last-child {
  border-bottom: 0;
}

@media (max-width: 1100px) {
  .dm-tiers {
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  }
}

/* phone: the medal first, a tier a row, a month in two lines; the tabs say less */
@media (max-width: 800px) {
  .dm-long {
    display: none;
  }
  .dm-brief {
    display: inline;
  }
  .dm-tab {
    flex: 1 1 auto;
    justify-content: center;
    padding: 0.7rem 0.4rem;
  }
  .dm-tab.end {
    flex: 0 0 auto;
    padding: 0.7rem 0.9rem;
  }
  .dm-report,
  .dm-rules {
    grid-template-columns: minmax(0, 1fr);
  }
  .dm-medal {
    position: static;
    order: -1;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    align-items: center;
    justify-items: stretch;
    gap: 0.7rem 1rem;
    text-align: left;
  }
  .dm-medal .dm-rule {
    display: none;
  }
  .dm-coin {
    width: 100%;
  }
  .dm-score {
    justify-items: start;
  }
  .dm-mname {
    font-size: var(--text-lg);
  }
  .dm-acts {
    grid-column: 1 / -1;
    grid-template-columns: 1fr 1fr;
  }
  .dm-acts .btn-md {
    padding-inline: 0.6rem;
  }
  .dm-reroll,
  .dm-msg {
    grid-column: 1 / -1;
  }
  .dm-log {
    padding: 0.8rem;
  }
  .dm-grp > summary {
    padding: 0.4rem 0.8rem;
  }
  .dm-held {
    display: none;
  }
  .dm-list {
    padding: 0.1rem 0.8rem 0.3rem;
  }
  .dm-row {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas: 'name ctr' 'w ctr';
    gap: 0 0.8rem;
    padding: 0.4rem 0;
  }
  .dm-row .dm-name {
    grid-area: name;
  }
  .dm-row .dm-w {
    grid-area: w;
  }
  .dm-row .dm-ctr {
    grid-area: ctr;
  }
  /* two counters side by side on a phone: steps keep their 44 px, the count gives way */
  .dm-grid {
    grid-template-columns: 4rem repeat(var(--cols), minmax(0, 1fr));
  }
  .dm-rowhead {
    padding: 0 0.5rem;
  }
  .dm-cell {
    flex-direction: column;
    padding: 0.5rem 0.15rem;
  }
  .dm-cell .dm-ctr button {
    width: var(--tap);
  }
  .dm-cell .dm-ctr input {
    width: 2.1rem;
  }
  .dm-headacts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    width: 100%;
  }
  .dm-headacts .btn-md {
    justify-content: center;
  }
  .dm-year > summary {
    padding: 0.4rem 0.9rem;
  }
  .dm-cols {
    display: none;
  }
  .dm-month-row {
    margin: 0 0.9rem;
  }
  .dm-line,
  .dm-recent {
    grid-template-columns: minmax(0, 1fr) auto auto;
    grid-template-areas: 'when pts edit' 'medal medal link' 'note note note';
    gap: 0.35rem 0.6rem;
    padding: 0.6rem 0;
  }
  .dm-recent {
    grid-template-areas: 'when pts edit' 'medal medal medal';
  }
  .dm-when {
    grid-area: when;
    font-size: var(--text-lg);
  }
  .dm-hpts {
    grid-area: pts;
  }
  .dm-hmedal {
    grid-area: medal;
  }
  .dm-link {
    grid-area: link;
    justify-content: center;
    min-width: var(--tap);
  }
  .dm-linktext,
  .dm-nolink {
    font-size: 0;
  }
  .dm-nolink::after {
    content: '–';
    font-size: var(--text-sm);
  }
  .dm-note {
    grid-area: note;
    margin-top: 0;
  }
  .dm-editbtn {
    grid-area: edit;
  }
  .dm-edit {
    grid-template-columns: minmax(0, 1fr) 6rem;
  }
  .dm-preview,
  .dm-wide {
    grid-column: 1 / -1;
  }
  .dm-tiers {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.6rem;
  }
  .dm-tier {
    grid-template-columns: 4.5rem minmax(0, 1fr) 8rem;
    align-items: center;
    justify-items: start;
    gap: 0.9rem;
    padding: 0.6rem 0.8rem;
    text-align: left;
  }
  .dm-tcoin {
    width: 4.5rem;
  }
  .dm-trib {
    height: 1.6rem;
  }
}
@media (max-width: 420px) {
  .dm-tier {
    grid-template-columns: 3.6rem minmax(0, 1fr) 6rem;
  }
  .dm-tcoin {
    width: 3.6rem;
  }
}
</style>
