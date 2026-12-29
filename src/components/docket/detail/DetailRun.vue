<script setup>
// The current run of a detail view, and of every card with `hero` (the Apothecarion, user 2026-12-23): met / total, the brothers
// where the same ran every operation, Write and Save current run. Last on the card; while the card is wide it rides along at
// the foot of the screen (shorter while stuck) and settles in its place; narrow, a bar at the foot leads to it instead.
// Two roots, so the panel and the bar are sticky within the card itself. It follows the nearest container named dt.
import { computed, ref } from 'vue'
import { useDocket } from '../../../stores/docket'
import { nextStep } from '../../../lib/docket/next'
import { ROLE_ONLY } from '../../../lib/docket/rules'
import DocketTeam from '../DocketTeam.vue'
import DetailPanel from './DetailPanel.vue'
import sprite from './icons.svg?url'

const props = defineProps({
  item: { type: Object, required: true },
  met: { type: Number, required: true },
  total: { type: Number, required: true },
  writeLabel: { type: String, default: 'application' },
  writeHint: { type: String, default: '' },
  hintLink: { type: Array, default: () => ['', ''] },
  saveHint: { type: String, default: '' }, // what Save current run files
  crew: { type: Array, default: null }, // opsWith: the branches whose brothers join every operation
  teamAsk: { type: String, default: '' }, // a card's own team field (team in the catalogue: the Reclusiam), its placeholder
  runs: { type: Boolean, default: false },
  covered: { type: String, default: '' }, // the Totalum that covers this class: no post is needed (coveredBy in DocketCard)
  uid: { type: String, required: true },
})
const emit = defineEmits(['write', 'save', 'team'])

const docket = useDocket()
const s = computed(() => docket.rules.S(props.item.k))
// ready as the Overview says it (nextStep at write), never by the count alone: a ticked operation may still lack its whole report
const ready = computed(() => nextStep(props.item, docket)?.at === 'write')
// a rank only command gives (Legion Command, High Command) is never applied for (user, 2026-12-25)
const canWrite = computed(() => !props.item.info && !props.item.legacy && !ROLE_ONLY.has(props.item.k))
// nothing to count, name, write or save (Recruit, Scout): no current run at all (Codex, 2026-12-25)
const empty = computed(() => !props.total && !canWrite.value && !props.runs && !props.crew && !props.item.team)
// a rank is applied for once, by an aspiration, never run: its panel says so; one only command gives shows the progress (user, 2026-12-28)
const rank = computed(() => props.item.track === 3)
const title = computed(() => (!rank.value ? 'Current run' : canWrite.value ? 'Aspiration' : 'Progress'))
const chip = computed(() =>
  rank.value ? (s.value.on ? 'Held' : ready.value ? 'Ready to apply' : '') : s.value.on ? 'Earned' : ready.value ? 'Ready to apply' : 'New run',
)
const pct = computed(() => Math.round((100 * props.met) / (props.total || 1)))
const segs = computed(() => Array.from({ length: Math.min(props.total, 20) }, (_, j) => j < (props.met * Math.min(props.total, 20)) / (props.total || 1)))
// a team of more than one: how many in the heading, so the field's placeholder fits beside Write and Save
const teamMany = computed(() => props.item.teamMax > 1)

const runBox = ref(null)
const toRun = () => {
  runBox.value?.scrollIntoView({ block: 'center' })
  runBox.value?.querySelector('button, input')?.focus()
}
</script>

<template>
  <div v-if="!empty" ref="runBox" class="dt-p-run">
    <div class="dt-run-box">
      <DetailPanel :id="uid + '-drun'" icon="flag" :title="title">
        <template #head>
          <span v-if="chip" class="dt-chip">{{ chip }}</span>
        </template>
        <div class="dt-run">
          <!-- a card with nothing to meet (Recruit, Scout, a run card held) shows no 0 / 0 (Codex, 2026-12-25) -->
          <div v-if="total" class="dt-run-sum">
            <div class="dt-score">
              <p>
                <span class="dt-big">{{ met }} / {{ total }}</span
                ><span class="dt-met">requirements met</span>
              </p>
              <span class="dt-pct">{{ pct }}%</span>
            </div>
            <div class="dt-segs" aria-hidden="true"><span v-for="(on, j) in segs" :key="j" :class="{ on }"></span></div>
          </div>
          <!-- one plain field (user, 2026-12-25): the brothers who ran with you; empty, the reports suffice -->
          <div v-if="crew" class="dt-crew" data-at="team">
            <p class="dt-h">
              Battle-brothers<template v-if="crew.length > 1"> · up to {{ crew.length }}</template>
            </p>
            <!-- the name alone (user, 2026-12-25): who is of which branch is checked on Discord, when the member applies -->
            <DocketTeam :value="s.team" :label="`${item.n}: team members`" ask="Add team members" :max="crew.length" @change="emit('team', $event)" />
          </div>
          <div v-else-if="item.team" class="dt-crew" data-at="team">
            <p class="dt-h">
              Battle-brothers<template v-if="teamMany"> · up to {{ item.teamMax }}</template>
            </p>
            <DocketTeam
              :value="s.team"
              :label="`${item.n}: team members`"
              :ask="teamMany ? 'Add team members' : teamAsk"
              :max="item.teamMax"
              @change="emit('team', $event)"
            />
          </div>
          <div class="dt-acts">
            <button
              v-if="canWrite"
              type="button"
              class="btn-ember btn-md"
              aria-haspopup="dialog"
              data-at="write"
              :disabled="!!covered"
              :aria-describedby="uid + '-dwrite'"
              @click="emit('write')"
            >
              <svg aria-hidden="true"><use :href="sprite + '#feather'" /></svg>Write {{ writeLabel }}
            </button>
            <button v-if="runs" type="button" class="btn-drake btn-md" @click="emit('save')">
              <svg aria-hidden="true"><use :href="sprite + '#save'" /></svg>Save current run
            </button>
          </div>
          <!-- what the buttons do: under them while narrow, one row under all the columns while wide (user, 2026-12-24: the run stood too high) -->
          <div class="dt-hints">
            <p v-if="canWrite && covered" :id="uid + '-dwrite'" class="dt-src">You hold {{ covered }}: it covers this class, so no post is needed.</p>
            <p v-else-if="canWrite" :id="uid + '-dwrite'" class="dt-src">
              {{ writeHint }} <a v-if="hintLink[0]" :href="hintLink[0]" target="_blank" rel="noopener">{{ hintLink[1] }} ↗</a>
            </p>
            <p v-if="runs && saveHint" class="dt-src dk-save-hint">{{ saveHint }}</p>
          </div>
        </div>
      </DetailPanel>
    </div>
  </div>
  <!-- narrow: the run as a bar at the foot while the card is in view -->
  <div v-if="!empty" class="dt-bar">
    <button type="button" class="dt-bar-run" @click="toRun">
      <b v-if="total">{{ met }} / {{ total }}</b> {{ title }}
    </button>
    <button v-if="canWrite" type="button" class="btn-ember btn-sm" aria-haspopup="dialog" :disabled="!!covered" @click="emit('write')">
      {{ writeLabel[0].toUpperCase() + writeLabel.slice(1) }}
    </button>
  </div>
</template>

<style scoped>
.dt-p-run,
.dt-bar {
  color: var(--color-bone);
  line-height: 1.55;
}
.dt-p-run :is(button, a, input):focus-visible,
.dt-bar :is(button, a):focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}
.dt-p-run svg {
  width: 18px;
  height: 18px;
  flex: none;
}
.dt-run-box {
  container: dtr / inline-size;
}
.dt-chip {
  margin-left: auto;
  padding: 2px 9px;
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-gold);
  border: 1px solid color-mix(in srgb, var(--color-gold) 50%, transparent);
  border-radius: var(--radius-pill);
}
.dt-score {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
}
.dt-score p {
  display: grid;
  margin: 0;
}
.dt-big,
.dt-pct {
  font-family: var(--font-display);
  font-size: 2.2rem;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.dt-pct {
  font-size: 1.8rem;
  color: var(--color-drake);
}
.dt-met {
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dt-segs {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 4px;
  margin: 12px 0 14px;
}
.dt-segs span {
  height: 7px;
  border-radius: 2px;
  background: var(--color-ash);
  transition: background-color var(--dur-state) var(--ease-forge);
}
.dt-segs span.on {
  background: var(--color-drake);
}
.dt-crew {
  display: grid;
  gap: 8px;
  padding: 14px 0;
  border-top: 1px solid var(--color-ash);
}
.dt-h {
  margin: 0 0 6px;
  padding: 0;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--color-gold);
}
.dt-src {
  margin: 0.3rem 0 0;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-src a {
  color: var(--color-drake);
}
.dt-hints {
  display: grid;
}
.dt-acts {
  display: grid;
  gap: 10px;
  padding: 14px 0 0;
  border-top: 1px solid var(--color-ash);
}
.dt-acts :is(.btn-ember, .btn-drake) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
}
/* one row where the run is wide enough: the count, the brothers, Write and Save side by side, wrapping where they do not fit;
   the hints under them (user, 2026-12-24: three columns stood too high, and fell under one another below a 1200 px window) */
@container dtr (min-width: 560px) {
  .dt-run {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 12px 20px;
    padding: 14px 0 8px;
  }
  .dt-run > .dt-run-sum {
    flex: 1 1 9rem;
  }
  .dt-run .dt-score {
    padding-top: 0;
  }
  /* the count says it: n / m */
  .dt-run .dt-pct {
    display: none;
  }
  .dt-run .dt-segs {
    margin: 8px 0 0;
  }
  .dt-run > .dt-crew {
    flex: 2 1 12rem;
    gap: 4px;
    padding: 0;
    border-top: 0;
  }
  .dt-run > .dt-crew .dt-h {
    margin: 0;
  }
  .dt-run > .dt-acts {
    flex: 3 1 auto;
    display: flex;
    flex-wrap: wrap;
    padding: 0;
    border-top: 0;
  }
  .dt-run > .dt-acts :is(.btn-ember, .btn-drake) {
    flex: 1 1 auto;
    width: auto;
    white-space: nowrap;
  }
  .dt-run > .dt-hints {
    flex: 1 1 100%;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 0 24px;
    padding-top: 4px;
    border-top: 1px solid var(--color-ash);
  }
}
/* the foot bar: only on a narrow card */
.dt-bar {
  display: none;
}
/* wide: it rides along at the foot of the screen and settles in its place */
@container dt (min-width: 761px) {
  .dt-p-run {
    position: sticky;
    bottom: 0;
    z-index: 2;
  }
  /* one size, stuck or in its place: one that shrank while stuck came loose, grew and stuck again, and shook at the edge (user, 2026-12-23) */
  .dt-p-run :deep(.dt-panel) {
    box-shadow: 0 -10px 28px #000a;
  }
}
@container dt (max-width: 760px) {
  .dt-bar {
    position: sticky;
    bottom: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 0 -2px;
    padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
    background: color-mix(in srgb, var(--color-basalt) 94%, transparent);
    border: 1px solid var(--color-ash);
    border-radius: var(--radius-lg);
    backdrop-filter: blur(6px);
  }
  .dt-bar-run {
    display: flex;
    white-space: nowrap;
    align-items: baseline;
    gap: 8px;
    min-height: 40px;
    color: var(--color-bone);
    background: none;
    border: 0;
    font-family: var(--font-display);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .dt-bar-run b {
    font-size: var(--text-lg);
    color: var(--color-drake);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dt-segs span {
    transition: none;
  }
}
</style>

<style>
/* the run bar above the page's dock (Undo, Next missing link) while it holds something: not scoped, it looks at the page */
@container dt (max-width: 760px) {
  body:has(.dk-dock > *) .dt-bar {
    bottom: calc(max(1rem, env(safe-area-inset-bottom)) + 3.4rem);
  }
}
</style>
