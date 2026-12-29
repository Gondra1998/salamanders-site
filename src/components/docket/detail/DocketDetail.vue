<script setup>
// A card drawn as a detail view (`verify` and `hero` in the catalogue; Warp Harvester first, user 2026-12-23): banner,
// Requirements, the missions with their reports (and kills), the rules and modifiers once (shown, never ticked: the report proves them),
// and the current run. Kills waiting for their report are wk[row], reports stay in ll through the card's own edits. So the card, the post and the
// next step read one record, and nothing here is stored twice. The card hands in its rows and does the report and team edits.
import { computed, nextTick, ref } from 'vue'
import { useDocket } from '../../../stores/docket'
import { MISSIONS } from '../../../lib/docket/catalogue'
import { isLink } from '../../../lib/docket/links'
import { opFull } from '../../../lib/docket/rules'
import { rulesOf } from '../../../lib/docket/verify'
import DocketText from '../DocketText.vue'
import DocketUrl from '../DocketUrl.vue'
import DocketRowLink from '../DocketRowLink.vue'
import DetailOrb from './DetailOrb.vue'
import DetailPanel from './DetailPanel.vue'
import DetailHero from './DetailHero.vue'
import DetailRun from './DetailRun.vue'
import DetailReqs from './DetailReqs.vue'
import DetailMods from './DetailMods.vue'
import DetailVerify from './DetailVerify.vue'
import { missionPic } from './art'
import sprite from './icons.svg?url'

const props = defineProps({
  item: { type: Object, required: true },
  rows: { type: Array, required: true }, // the card's rows (reqs), with on, why, since, links
  opsAt: { type: Function, required: true }, // a mission row's operations: { u, kills, n, at, whole }
  writeLabel: { type: String, default: 'application' },
  writeHint: { type: String, default: '' },
  hintLink: { type: Array, default: () => ['', ''] },
  reqLink: { type: String, default: '' },
  crew: { type: Array, default: null }, // opsWith: the branches whose brothers join every operation
  sameCrew: { type: Boolean, default: false },
  runs: { type: Boolean, default: false },
  uid: { type: String, required: true },
  from: { type: String, default: 'ops' }, // the channel its operations' reports go in (ops cards)
})
// tick and oplink: an operation's tick and report link, on a card that checks its operations (verify.ops)
const emit = defineEmits(['step', 'link', 'kills', 'write', 'save', 'team', 'since', 'oplink'])

const docket = useDocket()
const a = computed(() => props.item)
const s = computed(() => docket.rules.S(a.value.k))
const v = computed(() => a.value.verify)

// Requirements: the card's rows before the missions; met from your roles and cards, as on every card
const reqRows = computed(() => props.rows.filter((q) => !(v.value.rows || []).includes(q.i)))

// the missions: name, picture, target, kills (counted reports plus those waiting for one)
// an operation (ops: Custis Antiqui, Litany): its tick and report in place of kills; done once ticked
const operations = () =>
  a.value.ms.map((i) => {
    const name = MISSIONS[i][0]
    const on = !!s.value.m?.[i]
    const link = s.value.l?.[i] || ''
    return {
      i,
      name,
      emoji: MISSIONS[i][1],
      pic: missionPic(name),
      on,
      link,
      full: !on && opFull(a.value, s.value, i),
      state: on ? 'done' : link.trim() ? 'partial' : 'open',
      linked: isLink(link),
    }
  })
const missions = computed(() =>
  v.value.ops
    ? operations()
    : v.value.rows.map((i, n) => {
        const q = props.rows.find((x) => x.i === i)
        const ops = props.opsAt(q)
        const waiting = s.value.wk?.[i] || 0
        const name = MISSIONS[v.value.maps[n]][0]
        const kills = ops.reduce((t, o) => t + o.kills, 0) + waiting
        const reported = ops.filter((o) => o.whole).reduce((t, o) => t + o.kills, 0) // what meets the row: kills with a whole report
        return {
          i,
          q,
          ops,
          waiting,
          name,
          emoji: MISSIONS[v.value.maps[n]][1],
          pic: missionPic(name),
          target: q.need,
          kills,
          reported,
          spare: v.value.spare?.row === i,
          state: q.on ? 'done' : kills > 0 ? 'partial' : 'open',
          // − leaves a reported operation's last kill alone: that goes with its report, under Operation details
          fewer: waiting > 0 || (ops.length > 0 && ops.at(-1).kills > 1),
        }
      }),
)
const missionsDone = computed(() => missions.value.filter((m) => m.state === 'done').length)
const met = computed(() => props.rows.filter((q) => q.on).length + (v.value.ops ? missionsDone.value : 0))
const total = computed(() => props.rows.length + (v.value.ops ? missions.value.length : 0))
const rules = computed(() => rulesOf(a.value))

// one mission's details open at a time
const open = ref(null)
const root = ref(null)
const toggle = (i) => (open.value = open.value === i ? null : i)
async function done(i) {
  open.value = null
  await nextTick()
  root.value?.querySelector(`[data-fold="wc${i}"]`)?.focus()
}

const missing = (m) => [m.reported < m.target && `${m.target - m.reported} ${m.target - m.reported === 1 ? 'kill report' : 'kill reports'}`].filter(Boolean)
// "The tick and its report link missing."
const missingText = (m) => {
  const xs = missing(m)
  if (!xs.length) return 'Nothing missing.'
  const t = xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]
  return `${t[0].toUpperCase()}${t.slice(1)} missing.`
}
</script>

<template>
  <div ref="root" class="dt">
    <!-- the banner: the ribbon, the branches, the name, lore and the guild post -->
    <DetailHero :item="item" :req-link="reqLink" :uid="uid" />

    <!-- one column (user, 2026-12-23): requirements, missions and modifiers at full width, the run under them -->
    <div class="dt-layout">
      <DetailReqs :rows="reqRows" :texts="item.hero?.reqs" :lines="item.hero?.reqLines" :uid="uid" @since="(k, d) => emit('since', k, d)" />

      <DetailPanel
        :id="uid + '-dgame'"
        class="dt-p-game"
        icon="target"
        title="Gameplay Requirements"
        :count="`${missionsDone} / ${missions.length}`"
        :full="missionsDone === missions.length"
      >
        <blockquote v-if="item.hero?.lead" class="dt-lead"><DocketText :text="item.hero.lead" marks /></blockquote>
        <p class="dt-task"><DocketText :text="v.task" marks /></p>

        <ul class="dt-missions">
          <li v-for="m in missions" :key="m.i" class="dt-mission" :class="{ open: open === m.i }" :data-at="v.ops ? undefined : 'r-' + m.i">
            <div class="dt-mrow">
              <DetailOrb :state="m.state" />
              <span class="dt-thumb" aria-hidden="true"><img v-if="m.pic" :src="m.pic" alt="" loading="lazy" decoding="async" /></span>
              <div class="dt-mname">
                <b>{{ m.name }}</b>
                <span v-if="v.ops" class="dt-target"
                  ><template v-if="v.foes?.[m.name]">{{ v.foes[m.name] }} · </template
                  >{{ m.linked ? 'Report linked' : m.link.trim() ? 'Report link not finished' : 'No report yet' }}</span
                >
                <span v-else class="dt-target">Target: {{ m.target }} {{ v.unit[m.target === 1 ? 0 : 1] }}</span>
                <span v-if="m.spare" class="dt-exc">Gene-seed not needed at 0 team incapacitations</span>
              </div>
              <!-- an operation (ops): its report in the row, which ticks it; no tick by hand, nothing folded under it (user, 2026-12-24) -->
              <div v-if="v.ops" class="dt-macts">
                <DocketRowLink :value="m.link" :label="m.name" :from="from" :full="m.full" :data-at="'l-' + m.i" @change="emit('oplink', m.i, $event)" />
              </div>
              <div v-else class="dt-count" role="group" :aria-label="`${m.name}: kills`">
                <button
                  type="button"
                  aria-label="One kill fewer"
                  :disabled="!m.fewer"
                  :title="m.fewer ? undefined : m.ops.length ? 'Its last kill goes with its report: remove that under Operation details' : undefined"
                  @click="emit('step', m.q, -1)"
                >
                  <svg aria-hidden="true"><use :href="sprite + '#minus'" /></svg>
                </button>
                <span class="dt-count-n" :class="{ full: m.kills >= m.target }" aria-live="polite">{{ m.kills }}</span>
                <button type="button" aria-label="One kill more" :disabled="m.kills >= m.target" @click="emit('step', m.q, 1)">
                  <svg aria-hidden="true"><use :href="sprite + '#plus'" /></svg>
                </button>
              </div>
              <button
                v-if="!v.ops"
                type="button"
                class="dt-fold"
                :aria-expanded="open === m.i"
                :aria-controls="`${uid}-wc${m.i}`"
                :aria-label="`Operation details: ${m.name}`"
                :data-fold="'wc' + m.i"
                @click="toggle(m.i)"
              >
                <svg aria-hidden="true"><use :href="sprite + '#down'" /></svg>
              </button>
            </div>

            <!-- Operation details (Warp Harvester): its operations and their kills; the conditions stand once above, never here (user, 2026-12-24);
                   into() opens it by data-fold -->
            <div v-if="!v.ops" :id="`${uid}-wc${m.i}`" class="dt-pane" :hidden="open !== m.i" :data-group="'wc' + m.i">
              <p v-if="sameCrew" class="dt-squad">
                <svg aria-hidden="true"><use :href="sprite + '#users'" /></svg>Shared squad: {{ s.team }}
              </p>
              <div class="dt-ops">
                <h5 class="dt-h">Operation reports</h5>
                <div v-for="(o, n) in m.ops" :key="o.u" class="dt-op">
                  <span class="dt-op-n">Operation {{ o.n }}</span>
                  <div class="dt-count dt-count-sm" role="group" :aria-label="`Operation ${o.n}: kills`">
                    <button type="button" aria-label="One kill fewer" :disabled="o.kills < 2" @click="emit('kills', m.q, n, -1)">
                      <svg aria-hidden="true"><use :href="sprite + '#minus'" /></svg>
                    </button>
                    <span class="dt-count-n">{{ o.kills }}</span>
                    <button type="button" aria-label="One kill more" :disabled="!o.whole || m.kills >= m.target" @click="emit('kills', m.q, n, 1)">
                      <svg aria-hidden="true"><use :href="sprite + '#plus'" /></svg>
                    </button>
                  </div>
                  <DocketUrl
                    :value="o.u"
                    placeholder="Report link of this operation"
                    :aria-label="`${m.name}: operation ${o.n} report`"
                    :data-at="`ll-${m.i}-${o.at}`"
                    @change="emit('link', m.q, n, $event)"
                  />
                </div>
                <div v-if="m.waiting || m.kills < m.target" class="dt-op is-new">
                  <span class="dt-op-n"
                    >Operation {{ m.ops.length + 1
                    }}<template v-if="m.waiting"> · {{ m.waiting }} {{ m.waiting === 1 ? 'kill' : 'kills' }} · report link missing</template></span
                  >
                  <DocketUrl
                    value=""
                    :placeholder="m.waiting ? 'Report link for these kills' : 'Report link of the next operation'"
                    :aria-label="`${m.name}: operation ${m.ops.length + 1} report`"
                    :data-at="`ll-${m.i}-${m.q.links.length}`"
                    @change="emit('link', m.q, m.ops.length, $event)"
                  />
                </div>
              </div>

              <div class="dt-pane-foot">
                <p>{{ missingText(m) }}</p>
                <button type="button" class="btn-drake btn-sm" @click="done(m.i)">Done</button>
              </div>
            </div>
          </li>
        </ul>
      </DetailPanel>

      <!-- Squad & verification: the rules to read, folded as the modifiers are (user, 2026-12-27) -->
      <!-- verify.title: Warp's holds screenshots alone, so it is Verification (user, 2026-12-28) -->
      <DetailVerify :lines="rules.map((x) => x.t)" :uid="uid" :title="v.title || 'Squad & verification'" icon="users" :from="from" />
      <DetailMods :item="item" :uid="uid" />
      <!-- last: the current run, riding along at the foot of the screen while the card is in view -->
      <DetailRun
        :item="item"
        :met="met"
        :total="total"
        :write-label="writeLabel"
        :write-hint="writeHint"
        :hint-link="hintLink"
        :crew="crew"
        :runs="runs"
        :uid="uid"
        @write="emit('write')"
        @save="emit('save')"
        @team="emit('team', $event)"
      />
    </div>
  </div>
</template>

<style scoped>
.dt {
  container: dt / inline-size;
  display: grid;
  gap: 20px;
  margin-top: 0.75rem;
  color: var(--color-bone);
  line-height: 1.55;
}
.dt :is(button, a, input, select):focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}
.dt svg {
  width: 18px;
  height: 18px;
  flex: none;
}

/* one column of panels */
.dt-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.dt-lines {
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-line {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 15px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
}
.dt-line:last-child {
  border-bottom: 0;
}
.dt-line > :first-child {
  margin-top: 2px;
}
.dt-line-body {
  flex: 1;
  min-width: 0;
}
.dt-src {
  margin: 0.3rem 0 0;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-src a {
  color: var(--color-drake);
}
.dt-lead {
  margin: 18px 0 10px;
  padding: 2px 0 2px 16px;
  border-left: 3px solid var(--color-gold);
  font-size: var(--text-base);
}
.dt-task {
  margin: 0 0 6px;
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.dt-lead :deep(b),
.dt-task :deep(b) {
  color: var(--color-bone);
}

/* a mission */
.dt-missions {
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-mission {
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
}
.dt-mrow {
  display: grid;
  grid-template-columns: auto 84px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 14px;
  min-height: 81px;
  padding: 12px 0;
}
.dt-thumb {
  width: 84px;
  height: 56px;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background-color: var(--color-pitch);
  overflow: hidden;
}
.dt-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dt-mname {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.dt-mname b {
  font-size: var(--text-base);
}
.dt-target,
.dt-exc {
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-exc {
  color: var(--color-drake);
}
/* an operation's tick and report: two cells of the row while wide, one line under the name while narrow */
.dt-macts {
  display: contents;
}
.dt-count {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: var(--color-pitch);
}
.dt-count button {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  color: var(--color-bone);
  background: none;
  border: 0;
  cursor: pointer;
}
.dt-count button:disabled {
  color: var(--color-faint);
  opacity: 0.5;
  cursor: default;
}
.dt-count-n {
  min-width: 2.2ch;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.dt-count-n.full {
  color: var(--color-drake);
}
.dt-count-sm button {
  width: 30px;
  height: 30px;
}
.dt-fold {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  color: var(--color-smoke);
  background: none;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: transform var(--dur-state) var(--ease-forge);
}
.dt-fold[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.dt-fold svg {
  transition: transform var(--dur-state) var(--ease-forge);
}

/* Operation details */
.dt-pane {
  display: grid;
  gap: 16px;
  margin: 0 0 16px;
  padding: 16px 18px;
  background: var(--color-obsidian);
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-lg);
}
.dt-pane[hidden] {
  display: none;
}
.dt-squad {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dt-squad svg {
  color: var(--color-gold);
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
.dt-ops {
  display: grid;
  gap: 8px;
}
.dt-op {
  display: grid;
  grid-template-columns: auto auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
}
.dt-op.is-new {
  grid-template-columns: auto minmax(0, 1fr);
  padding: 8px;
  border: 1px dashed var(--color-ash);
  border-radius: var(--radius-md);
}
.dt-op-n {
  font-size: var(--text-sm);
  color: var(--color-smoke);
  white-space: nowrap;
}
.dt-pane-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--color-ash);
}
.dt-pane-foot p {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-smoke);
}

/* the column of the page is narrower than a window: these follow the card, not the screen */
@container dt (max-width: 760px) {
  .dt,
  .dt-layout {
    gap: 14px;
  }
}
@container dt (max-width: 560px) {
  .dt-mrow {
    grid-template-columns: auto 72px minmax(0, 1fr) auto;
    gap: 10px 12px;
  }
  .dt-thumb {
    width: 72px;
    height: 48px;
  }
  .dt-mrow .dt-count {
    grid-column: 2 / 4;
    grid-row: 2;
    justify-self: stretch;
    justify-content: space-between;
  }
  .dt-mrow .dt-fold {
    grid-column: 4;
    grid-row: 1;
  }
  .dt-mrow .dt-macts {
    display: flex;
    grid-column: 2 / -1;
    grid-row: 2;
    align-items: center;
    gap: 10px;
  }
  .dt-op {
    grid-template-columns: auto auto;
  }
  .dt-op :deep(.dk-url) {
    grid-column: 1 / -1;
  }
  .dt-pane {
    padding: 14px 12px;
  }
}
@container dt (max-width: 360px) {
  .dt-mrow {
    grid-template-columns: auto 55px minmax(0, 1fr) auto;
  }
  .dt-thumb {
    width: 55px;
    height: 37px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dt *,
  .dt *::before {
    transition: none !important;
  }
}
</style>
