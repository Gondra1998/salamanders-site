<script setup>
// The class each member played, for a report that names it (Ardens and Cineres Vigili, user 2026-12-22): you first, then the
// team in its order, each by its own entry (a mention, or the name as typed), so a member keeps a class wherever it stands.
import { computed } from 'vue'
import { CLASSES } from '../../lib/docket/catalogue'
import { readTeam } from '../../lib/docket/team'
import DocketText from './DocketText.vue'

const props = defineProps({
  team: { type: String, default: '' },
  value: { type: Object, default: () => ({}) },
  find: { type: Function, default: () => undefined },
})
defineEmits(['pick'])
const rows = computed(() => [
  { key: 'me', name: 'You' },
  ...readTeam(props.team, props.find).map((x) => ({ key: x.text, name: x.name.replace(/^<@!?\d+>$/, '@member') })),
])
</script>

<template>
  <div class="dk-classes" role="group" aria-label="The class each member played">
    <label v-for="m in rows" :key="m.key" class="dk-class-row">
      <DocketText v-if="value[m.key]" class="dk-class-ico" :text="`{zclass${value[m.key].toLowerCase()}}`" />
      <span v-else class="dk-class-ico none" aria-hidden="true"></span>
      <span class="dk-class-name">{{ m.name }}</span>
      <select class="field-forge" :aria-label="`${m.name}: class played`" :value="value[m.key] || ''" @change="$emit('pick', m.key, $event.target.value)">
        <option value="">Class…</option>
        <option v-for="[c] in CLASSES" :key="c" :value="c">{{ c }}</option>
      </select>
    </label>
  </div>
</template>

<style scoped>
.dk-classes {
  display: grid;
  gap: 0.4rem;
}
.dk-class-row {
  display: grid;
  grid-template-columns: 1.7rem minmax(0, 1fr) minmax(8rem, 11rem);
  align-items: center;
  gap: 0.6rem;
  font-size: var(--text-md);
  color: var(--color-bone);
}
.dk-class-ico :deep(.dk-emoji) {
  width: 1.5rem;
  height: 1.5rem;
  vertical-align: middle;
}
.dk-class-ico.none {
  width: 1.5rem;
  height: 1.5rem;
  border: 1px dashed var(--color-ash-2);
  border-radius: var(--radius-sm);
}
.dk-class-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dk-class-row select {
  min-height: var(--tap);
}
</style>
