<script setup>
// The guild post's words around a card's own rows in a detail view's Gameplay Requirements (user, 2026-12-23): its lead as a
// quote above them (hero.lead), or its notes under them, a heading each with its lines (hero.notes), as Warp's Squad & verification.
import DocketText from '../DocketText.vue'
import sprite from './icons.svg?url'

defineProps({
  lead: { type: String, default: '' },
  leadLines: { type: Array, default: () => [] }, // what it asks of each, in the quote under it (hero.leadLines: the Deathwatch)
  notes: { type: Array, default: () => [] }, // [[title, [lines]]]
})
</script>

<template>
  <blockquote v-if="lead" class="dt-lead">
    <DocketText :text="lead" marks />
    <ul v-if="leadLines.length" class="dt-lead-lines">
      <li v-for="(t, j) in leadLines" :key="j"><DocketText :text="t" marks /></li>
    </ul>
  </blockquote>
  <template v-for="([title, lines], n) in notes" :key="n">
    <h5 v-if="title" class="dt-sub">
      <svg aria-hidden="true"><use :href="sprite + '#info'" /></svg>{{ title }}
    </h5>
    <ul class="dt-lines">
      <li v-for="(t, j) in lines" :key="j" class="dt-line"><DocketText :text="t" marks /></li>
    </ul>
  </template>
</template>

<style scoped>
.dt-lead {
  margin: 14px 0 6px;
  padding: 2px 0 2px 16px;
  border-left: 3px solid var(--color-gold);
  font-size: var(--text-base);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
}
.dt-lead-lines {
  display: grid;
  gap: 6px;
  margin: 10px 0 2px;
  padding: 0;
  list-style: none;
}
.dt-lead-lines li {
  position: relative;
  padding-left: 18px;
  font-size: var(--text-md);
}
/* a small gold diamond, the site's stud */
.dt-lead-lines li::before {
  content: '';
  position: absolute;
  left: 2px;
  top: 0.62em;
  width: 6px;
  height: 6px;
  background: var(--color-gold);
  transform: rotate(45deg);
}
.dt-lead :deep(b),
.dt-line :deep(b) {
  color: var(--color-bone);
}
.dt-sub {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 22px 0 0;
  padding-top: 18px;
  border-top: 1px solid var(--color-ash);
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dt-sub svg {
  width: 18px;
  height: 18px;
  color: var(--color-gold);
}
.dt-lines {
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-line {
  padding: 12px 0;
  font-size: var(--text-base);
  color: color-mix(in srgb, var(--color-bone) 88%, var(--color-smoke));
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 70%, transparent);
}
.dt-line:last-child {
  border-bottom: 0;
}
</style>
