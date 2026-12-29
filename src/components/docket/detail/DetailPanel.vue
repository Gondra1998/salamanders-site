<script setup>
// One surface of a detail view: a head with its gold line icon, title and count (green once full), then its lines.
// fold: closed to begin with, its head a button that opens it.
import { ref } from 'vue'
import sprite from './icons.svg?url'

defineProps({
  icon: { type: String, default: 'shield' },
  title: { type: String, required: true },
  count: { type: String, default: '' }, // "2 / 3"
  full: { type: Boolean, default: false },
  id: { type: String, default: undefined },
  fold: { type: Boolean, default: false },
})
const open = ref(false)
</script>

<template>
  <section class="dt-panel" :aria-labelledby="id">
    <header class="dt-panel-head">
      <svg class="dt-panel-ico" aria-hidden="true"><use :href="sprite + '#' + icon" /></svg>
      <h4 :id="id" class="dt-panel-t">
        <button v-if="fold" type="button" class="dt-panel-fold" :aria-expanded="open" @click="open = !open">
          {{ title }}<svg aria-hidden="true"><use :href="sprite + '#down'" /></svg>
        </button>
        <template v-else>{{ title }}</template>
      </h4>
      <slot name="head" />
      <span v-if="count" class="dt-panel-n" :class="{ full }">{{ count }}</span>
    </header>
    <slot v-if="!fold || open" />
  </section>
</template>

<style scoped>
.dt-panel {
  container-type: inline-size; /* its head follows its own width: the side column is narrow */
  padding: 0 21px 7px 24px;
  background: linear-gradient(117deg, color-mix(in srgb, var(--color-ash) 38%, var(--color-basalt)), var(--color-basalt) 55%);
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-lg);
  box-shadow: 0 3px 14px #0002;
}
.dt-panel-head {
  display: flex;
  align-items: center;
  gap: 11px;
  min-height: 61px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-ash) 80%, transparent);
}
.dt-panel-ico {
  flex: none;
  width: 23px;
  height: 23px;
  color: var(--color-gold);
}
.dt-panel-t {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  line-height: 1.08;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--color-bone);
}
/* fold: the whole head is the button */
.dt-panel-fold {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 0;
  text-align: left;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  color: inherit;
  background: none;
  border: 0;
  cursor: pointer;
}
.dt-panel-fold::after {
  content: '';
  position: absolute;
  inset: 0;
}
.dt-panel-head:has(.dt-panel-fold) {
  position: relative;
}
.dt-panel:has(.dt-panel-fold[aria-expanded='false']) {
  padding-bottom: 0;
}
.dt-panel:has(.dt-panel-fold[aria-expanded='false']) .dt-panel-head {
  border-bottom: 0;
}
.dt-panel-fold svg {
  width: 18px;
  height: 18px;
  color: var(--color-gold);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dt-panel-fold[aria-expanded='true'] svg {
  transform: rotate(180deg);
}
.dt-panel-fold:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 4px;
}
.dt-panel-n {
  margin-left: auto;
  white-space: nowrap;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-variant-numeric: tabular-nums;
  color: var(--color-smoke);
}
.dt-panel-n.full {
  color: var(--color-drake);
}
/* a narrow column (the side of a detail view) */
@container (max-width: 380px) {
  .dt-panel-t {
    font-size: var(--text-lg);
  }
}
@container (max-width: 560px) {
  .dt-panel {
    padding: 0 15px 6px;
  }
  .dt-panel-t {
    font-size: 1.265rem;
  }
}
</style>
