<script setup>
// A status circle beside a line of a detail view: open (grey ring), begun (half gold), met (green with a tick), its
// state also as text for screen readers.
import sprite from './icons.svg?url'

defineProps({ state: { type: String, default: 'open' } })
const SAID = { open: 'Open', partial: 'Begun', done: 'Met' }
</script>

<template>
  <span class="dt-orb" :class="'is-' + state"
    ><svg v-if="state === 'done'" aria-hidden="true"><use :href="sprite + '#tick'" /></svg><span class="sr-only">{{ SAID[state] }}</span></span
  >
</template>

<style scoped>
.dt-orb {
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 1.7px solid var(--color-faint);
  border-radius: 50%;
  position: relative;
  transition:
    background-color var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge);
}
.dt-orb.is-partial {
  border: 2px solid var(--color-gold);
}
.dt-orb.is-partial::before {
  content: '';
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  background: linear-gradient(90deg, transparent 50%, var(--color-gold) 50%);
}
.dt-orb.is-done {
  background: var(--color-drake);
  border-color: var(--color-drake);
  color: var(--color-drake-deep);
}
.dt-orb svg {
  width: 15px;
  height: 15px;
  stroke-width: 3.3;
}
@container (max-width: 560px) {
  .dt-orb {
    width: 20px;
    height: 20px;
  }
}
</style>
