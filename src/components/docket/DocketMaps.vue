<script setup>
// The two Siege maps, Fortress and Hive, with their pictures as the operations have (user, 2026-12-22): either counts, one is
// picked at a time, and pressed again it is taken back. For a Siege row, and for a Siege card's current run.
import { SIEGE_MAPS } from '../../lib/docket/rules'
import DocketText from './DocketText.vue'

defineProps({ value: { type: String, default: '' }, label: { type: String, required: true }, at: { type: String, default: '' } })
defineEmits(['pick'])
</script>

<template>
  <div class="dk-maps" role="group" :aria-label="`${label}: Siege map, either counts`">
    <button
      v-for="[n, pic] in SIEGE_MAPS"
      :key="n"
      type="button"
      class="dk-map"
      :class="{ on: value === n }"
      :aria-pressed="value === n"
      :data-at="at ? `${at}-${n}` : undefined"
      @click="$emit('pick', n)"
    >
      <DocketText :text="`{${pic}} Siege ${n}`" />
    </button>
  </div>
</template>

<style scoped>
.dk-maps {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.dk-map {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0.25rem 0.75rem 0.25rem 0.3rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-basalt-2) 70%, transparent);
  color: var(--color-pewter);
  font-family: var(--font-display);
  font-size: var(--text-md);
  letter-spacing: 0.02em;
  cursor: pointer;
  transition:
    border-color var(--dur-state) var(--ease-forge),
    color var(--dur-state) var(--ease-forge);
}
.dk-map :deep(.dk-emoji) {
  width: 1.7rem;
  height: 1.7rem;
  margin-right: 0.5rem;
  vertical-align: middle;
  object-fit: cover;
  border-radius: var(--radius-sm);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
}
.dk-map.on {
  border-color: var(--color-gold);
  color: var(--color-bone);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-gold) 45%, transparent);
}
.dk-map:focus-visible {
  outline: 2px solid var(--color-ember);
  outline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .dk-map:hover {
    border-color: var(--color-ash-2);
    color: var(--color-bone);
  }
}
</style>
