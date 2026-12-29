<script setup>
// Rules only to read, folded in a panel of their own as Modifier requirements is (user, 2026-12-27): a shell card's notes titled
// in FOLDS (Verification: the Deathwatch) and a detail view's Squad & verification alike. Nothing to tick. The screenshots stand
// as a small list in the modifiers' manner, what else it says
// over it (Warp's Terminus corpse) or, where the post has it after them, under it (shotsOf). Second pass (user, 2026-12-27):
// the sum large beside the list, each count in its hexagon, where they go and what a missing one costs under the sum.
import { computed } from 'vue'
import { REPORTS } from '../../../lib/docket/links'
import { shotsOf } from '../../../lib/docket/verify'
import DocketText from '../DocketText.vue'
import DetailNotes from './DetailNotes.vue'
import DetailPanel from './DetailPanel.vue'

const props = defineProps({
  lines: { type: Array, default: () => [] },
  uid: { type: String, required: true },
  title: { type: String, default: 'Verification' },
  icon: { type: String, default: 'report' },
  from: { type: String, default: 'ops' }, // the channel the operation report goes in, with them (user, 2026-12-27)
})
const v = computed(() => shotsOf(props.lines))
// a hyphen inside a word never breaks the line ("in- / game" on a phone)
const keep = (t) => t.replace(/(\w)-(\w)/g, '$1\u2011$2')
</script>

<template>
  <DetailPanel v-if="lines.length" :id="uid + '-dverify'" class="dt-p-verify" :icon="icon" :title="title" fold>
    <DetailNotes v-if="v.before.length" :notes="[['', v.before]]" />
    <section v-if="v.rows.length" class="dt-shots" :aria-labelledby="uid + '-shots'">
      <div class="dt-shots-head">
        <h5 :id="uid + '-shots'" class="dt-shots-t">Screenshots</h5>
        <span v-if="v.total" class="dt-shots-total">{{ v.total }}<span class="sr-only"> in total</span></span>
      </div>
      <ul class="dt-shots-list">
        <li v-for="(r, j) in v.rows" :key="j" class="dt-shot">
          <span class="dt-shot-n"
            ><span aria-hidden="true">{{ r.n }}</span
            ><span class="sr-only">{{ r.n }} screenshot{{ r.n > 1 ? 's' : '' }}</span></span
          >
          <span class="dt-shot-body">
            <span class="dt-shot-what"><DocketText :text="keep(r.what)" marks /></span>
            <span v-if="r.sub" class="dt-shot-sub"><DocketText :text="keep(r.sub)" marks /></span>
          </span>
        </li>
      </ul>
      <div class="dt-shots-foot">
        <p v-if="REPORTS[from]" class="dt-shots-where">
          Attach them to your operation report in
          <a :href="REPORTS[from][2]" target="_blank" rel="noopener">{{ REPORTS[from][0] }} ↗</a>
        </p>
        <p v-if="v.note" class="dt-shots-note"><DocketText :text="v.note" marks /></p>
      </div>
    </section>
    <DetailNotes v-if="v.after.length" :notes="[['', v.after]]" />
  </DetailPanel>
</template>

<style scoped>
/* a manifest: the sum on its own, the parts beside it; one column on a phone, the sum then as a line over them */
.dt-shots {
  container-type: inline-size;
  margin: 14px 0 6px;
}
.dt-shots-head {
  display: flex;
  flex-direction: row-reverse;
  justify-content: flex-end;
  align-items: baseline;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-ash);
}
.dt-shots-total {
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-gold);
}
.dt-shots-t {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-md);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-pewter);
}
.dt-shots-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-shot {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 14px;
  padding: 9px 0;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 60%, transparent);
}
.dt-shot:last-child {
  border-bottom: 0;
}
/* the count in the modifiers' hexagon: gold on ash, proof rather than a boon's or bane's colour */
.dt-shot-n {
  display: grid;
  place-items: center;
  width: 36px;
  height: 40px;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: var(--color-gold);
  background: color-mix(in srgb, var(--color-ash) 75%, var(--color-basalt));
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
.dt-shot-body {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.dt-shot-what {
  font-size: var(--text-base);
  font-weight: 700;
  color: var(--color-bone);
}
.dt-shot-sub {
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-shots-foot {
  display: grid;
  gap: 8px;
  margin-top: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--color-ash);
}
.dt-shots-where,
.dt-shots-note {
  margin: 0;
  font-size: max(var(--text-sm), var(--text-floor));
  line-height: 1.5;
}
.dt-shots-where {
  color: var(--color-pewter);
}
.dt-shots-where a {
  color: var(--color-drake);
  text-underline-offset: 3px;
}
/* what a missing screenshot costs: the one warm line here */
.dt-shots-note {
  padding-left: 10px;
  border-left: 2px solid var(--color-ember);
  color: var(--color-smoke);
}
.dt-shots-note :deep(b) {
  color: var(--color-ember-light);
}
/* a wide card: the sum and where they go in a column of their own, the list beside it */
@container (min-width: 600px) {
  .dt-shots {
    display: grid;
    grid-template-columns: 12rem 1fr;
    grid-template-areas: 'head list' 'foot list';
    grid-template-rows: auto 1fr;
    column-gap: 28px;
  }
  .dt-shots-head {
    grid-area: head;
    flex-direction: column-reverse;
    align-items: flex-start;
    gap: 4px;
    padding-bottom: 0;
    border-bottom: 0;
  }
  .dt-shots-total {
    font-size: var(--text-2xl);
  }
  .dt-shots-list {
    grid-area: list;
    padding-left: 28px;
    border-left: 1px solid var(--color-ash);
  }
  .dt-shot:first-child {
    padding-top: 0;
  }
  .dt-shots-foot {
    grid-area: foot;
    align-content: start;
    margin-top: 14px;
    padding-top: 0;
    border-top: 0;
  }
}
</style>
