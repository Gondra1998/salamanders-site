<script setup>
// A chart behind a fold-out bar, with zoom: the buttons step it, a click zooms in where it lands (out again at the
// largest step), and the zoomed picture scrolls in its frame, by dragging with a mouse or swiping on a phone.
import { nextTick, ref } from 'vue'

defineProps({
  title: { type: String, required: true },
  src: { type: String, required: true },
  alt: { type: String, required: true },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
})

const STEPS = [1, 1.5, 2, 3]
const step = ref(0)
const frame = ref(null)

// keep the point under (x, y), in frame pixels, where it was; without one, the middle of the view
async function zoomTo(i, x, y) {
  const f = frame.value
  const old = STEPS[step.value]
  x ??= f.clientWidth / 2
  y ??= f.clientHeight / 2
  const px = (f.scrollLeft + x) / old
  const py = (f.scrollTop + y) / old
  step.value = i
  await nextTick()
  f.scrollLeft = px * STEPS[i] - x
  f.scrollTop = py * STEPS[i] - y
}

let drag = null
function down(ev) {
  if (ev.pointerType !== 'mouse' || ev.button !== 0) return // touch scrolls natively
  drag = { x: ev.clientX, y: ev.clientY, left: frame.value.scrollLeft, top: frame.value.scrollTop, moved: false }
}
function move(ev) {
  if (!drag) return
  const dx = ev.clientX - drag.x
  const dy = ev.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
  frame.value.scrollLeft = drag.left - dx
  frame.value.scrollTop = drag.top - dy
}
function up(ev) {
  const was = drag
  drag = null
  if (!was || was.moved) return
  const r = frame.value.getBoundingClientRect()
  zoomTo(step.value === STEPS.length - 1 ? 0 : step.value + 1, ev.clientX - r.left, ev.clientY - r.top)
}
</script>

<template>
  <details class="dk-chart">
    <summary>{{ title }}</summary>
    <div class="dk-zoom" role="group" :aria-label="`Zoom ${title}`">
      <button type="button" class="btn-drake btn-sm" :disabled="step === 0" aria-label="Zoom out" @click="zoomTo(step - 1)">−</button>
      <span class="dk-zoom-n" aria-live="polite">{{ STEPS[step] * 100 }}%</span>
      <button type="button" class="btn-drake btn-sm" :disabled="step === STEPS.length - 1" aria-label="Zoom in" @click="zoomTo(step + 1)">+</button>
    </div>
    <div ref="frame" class="dk-frame" :class="{ zoomed: step > 0 }" @pointerdown="down" @pointermove="move" @pointerup="up" @pointerleave="drag = null">
      <img :src="src" :alt="alt" :width="width" :height="height" :style="{ width: STEPS[step] * 100 + '%' }" loading="lazy" draggable="false" />
    </div>
  </details>
</template>

<style scoped>
.dk-chart {
  margin-top: 1.2rem;
}
/* the same bar as a card's Requirements */
.dk-chart > summary {
  cursor: pointer;
  min-height: 2.75rem;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0 0.9rem;
  list-style: none;
  color: var(--color-pewter);
  font-size: var(--text-sm);
  border: 1px solid color-mix(in srgb, var(--color-drake) 45%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-drake) 9%, transparent);
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-chart > summary::-webkit-details-marker {
  display: none;
}
.dk-chart > summary::before {
  content: '';
  flex: none;
  width: 0.4rem;
  height: 0.4rem;
  margin: 0 0.1rem 0 0.15rem;
  border-right: 1.5px solid var(--color-drake);
  border-bottom: 1.5px solid var(--color-drake);
  transform: rotate(-45deg);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dk-chart[open] > summary {
  color: var(--color-bone);
}
.dk-chart[open] > summary::before {
  transform: rotate(45deg);
}
.dk-zoom {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.8rem;
}
.dk-zoom-n {
  min-width: 3.5rem;
  text-align: center;
  color: var(--color-smoke);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}
.dk-frame {
  margin-top: 0.5rem;
  max-height: 80svh;
  overflow: auto;
  border-radius: 0.5rem;
  cursor: zoom-in;
  user-select: none;
}
.dk-frame.zoomed {
  cursor: grab;
}
.dk-frame img {
  display: block;
  max-width: none;
  height: auto;
}
</style>
