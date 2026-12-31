<script setup>
// Hold to remove: the button fills over HOLD and acts when full; letting go earlier snaps back. No confirm dialog: slow
// where the member decides, and Undo answers a mistake. Pointer and keyboard (hold Space or Enter) both work.
import { onBeforeUnmount, ref, watch } from 'vue'

const HOLD = 1500
// of: what it takes out, in a list whose entries are known by their place alone
const props = defineProps({ of: { type: Object, default: undefined } })
const emit = defineEmits(['done'])
const holding = ref(false)
let timer = null

function start(e) {
  if (e.type === 'keydown' && (e.repeat || (e.key !== ' ' && e.key !== 'Enter'))) return
  if (e.type === 'keydown') e.preventDefault()
  holding.value = true
  clearTimeout(timer)
  timer = setTimeout(() => {
    holding.value = false
    emit('done')
  }, HOLD)
}
function stop() {
  clearTimeout(timer)
  holding.value = false
}
onBeforeUnmount(stop)
// Another entry stands there now (a conflict, an Undo, one before it taken out): the hold was not meant for it (Codex 25, 2026-12-31).
// A finger gives the button no focus, so leaving the field (commitTyped in stores/docket) does not end it.
watch(() => props.of, stop)
</script>

<template>
  <button
    type="button"
    class="dk-hold btn-ghost btn-sm"
    :class="{ holding }"
    :style="{ '--hold': HOLD + 'ms' }"
    @pointerdown="start"
    @pointerup="stop"
    @pointerleave="stop"
    @pointercancel="stop"
    @keydown="start"
    @keyup="stop"
    @blur="stop"
    @contextmenu.prevent
  >
    <span class="dk-hold-fill" aria-hidden="true"></span>
    <span class="dk-hold-label"><slot /></span>
  </button>
</template>

<style scoped>
/* it takes something away: a soft red, so it never reads as just another button */
.dk-hold {
  position: relative;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  color: var(--color-vacant);
  border-color: color-mix(in srgb, var(--color-magma) 40%, transparent);
}
@media (hover: hover) and (pointer: fine) {
  .dk-hold:hover {
    color: #ffc2ad;
    border-color: color-mix(in srgb, var(--color-magma) 70%, transparent);
  }
}
.dk-hold-fill {
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--color-magma) 45%, transparent);
  clip-path: inset(0 100% 0 0);
  transition: clip-path var(--dur-state) var(--ease-forge);
}
.holding .dk-hold-fill {
  clip-path: inset(0 0 0 0);
  transition: clip-path var(--hold) linear;
}
.dk-hold-label {
  position: relative;
}
</style>
