<script setup>
// The Requirements panel of a detail view (a card with hero): each row in the guild post's own words (hero.reqs: the line, then
// its "Or hold …" lines), its state from your roles and cards, and a rank's Held since date as on every card.
import { isLink } from '../../../lib/docket/links'
import { useDocket } from '../../../stores/docket'
import DocketText from '../DocketText.vue'
import DetailOrb from './DetailOrb.vue'
import DetailPanel from './DetailPanel.vue'
import sprite from './icons.svg?url'

const props = defineProps({
  rows: { type: Array, required: true }, // the card's Requirements rows (sec), with on, why, since
  texts: { type: Array, default: () => [] }, // hero.reqs, by row
  lines: { type: Array, default: () => [] }, // hero.reqLines: [line, its sub-lines], what the report proves (a squad or class restriction), shown, never
  // ticked nor counted; a note that only explains stays under the checks (Litany of Ash; user, 2026-12-24)
  uid: { type: String, required: true },
})
const emit = defineEmits(['since'])
const textOf = (q, n) => props.texts[n] || [q.text]
// a line may end in [label](_key): a guild post from links.js, linked after it (the Librarium's announcement; user, 2026-12-25)
const docket = useDocket()
const LINKED = / \[([^\]]+)\]\((_\w+)\)$/
const linkOf = (t) => LINKED.exec(t)
const source = (q) => (q.why || '').replace(/\. You also ticked.*$/, '')
// the granted posts that prove the row (a Totalum's, else the accolades held), as the card's own rows link them
const proofs = (q) => (q.fixed || []).filter(([, u]) => isLink(u))
</script>

<template>
  <DetailPanel
    :id="uid + '-dreq'"
    class="dt-p-req"
    icon="shield"
    title="Requirements"
    :count="rows.length ? `${rows.filter((q) => q.on).length} / ${rows.length}` : ''"
    :full="rows.every((q) => q.on)"
  >
    <ul class="dt-lines">
      <li v-for="(q, n) in rows" :key="q.i" class="dt-line" :data-at="'r-' + q.i">
        <DetailOrb :state="q.on ? 'done' : q.since?.days ? 'partial' : 'open'" />
        <div class="dt-line-body">
          <p class="dt-rule"><DocketText :text="textOf(q, n)[0]" marks /></p>
          <p v-for="(alt, j) in textOf(q, n).slice(1)" :key="j" class="dt-rule dt-alt"><DocketText :text="alt" marks /></p>
          <p v-if="source(q)" class="dt-src">
            {{ source(q)
            }}<template v-for="[n, u] in proofs(q)" :key="n">
              · <a :href="u" target="_blank" rel="noopener">{{ n }} ↗</a></template
            >
          </p>
          <!-- the rank's Held since date, as on every card: its days count toward the row -->
          <!-- what the card fills in on the row (Mechadendrite Praeceptor's three build links; user, 2026-12-26) -->
          <slot name="fields" :q="q" />
          <p v-if="q.since" class="dt-since">
            <label
              >{{ q.since.n }} held since
              <input
                type="date"
                class="field-forge"
                :value="q.since.date"
                :aria-label="`${q.since.n}: held since`"
                @change="emit('since', q.since.k, $event.target.value)"
            /></label>
            <b v-if="q.since.days !== null" :class="{ full: q.since.days >= q.since.need }"
              >{{ Math.min(q.since.days, q.since.need) }} / {{ q.since.need }} days</b
            >
          </p>
        </div>
      </li>
      <li v-for="([t, ...subs], j) in lines" :key="'x' + j" class="dt-line dt-plain">
        <svg class="dt-plain-i" aria-hidden="true"><use :href="sprite + '#info'" /></svg>
        <div class="dt-line-body">
          <p class="dt-rule" :class="{ 'has-link': linkOf(t) }">
            <span><DocketText :text="t.replace(LINKED, '')" marks :links="false" /></span
            ><template v-if="linkOf(t) && docket.links[linkOf(t)[2]]"
              ><a :href="docket.links[linkOf(t)[2]]" target="_blank" rel="noopener">{{ linkOf(t)[1] }} ↗</a></template
            >
          </p>
          <p v-for="(sub, n) in subs" :key="n" class="dt-rule dt-alt"><DocketText :text="sub" marks :links="false" /></p>
        </div>
      </li>
    </ul>
  </DetailPanel>
</template>

<style scoped>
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
.dt-plain-i {
  flex: none;
  width: 22px;
  height: 20px;
  color: var(--color-gold);
}
.dt-line-body {
  flex: 1;
  min-width: 0;
}
.dt-rule {
  margin: 0;
  font-size: var(--text-base);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
/* its link stands at the end of the line, on the right */
.dt-rule.has-link {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 16px;
}
.dt-rule a {
  flex: none;
  margin-left: auto;
  color: var(--color-drake);
  white-space: nowrap;
}
.dt-rule :deep(b) {
  color: var(--color-bone);
}
.dt-alt {
  margin-top: 0.35rem;
  padding-left: 1.1rem;
  border-left: 1px solid var(--color-ash);
}
.dt-src {
  margin: 0.3rem 0 0;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-src a {
  color: var(--color-cobalt);
  text-decoration: none;
}
.dt-src a:focus-visible {
  text-decoration: underline;
}
@media (hover: hover) and (pointer: fine) {
  .dt-src a:hover {
    text-decoration: underline;
  }
}
.dt-since {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  margin: 0.5rem 0 0;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-since label {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dt-since input {
  width: auto;
  padding: 4px 8px;
}
.dt-since b {
  font-variant-numeric: tabular-nums;
  color: var(--color-gold);
}
.dt-since b.full {
  color: var(--color-drake);
}
</style>
