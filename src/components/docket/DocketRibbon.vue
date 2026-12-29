<script setup>
// One service ribbon: the colours the standalone Service Record gives the item (engine RIBG, content, not UI), a star
// for every time it was earned again (up to four), and the item's art in the middle when it has some.
import { computed } from 'vue'
import { ART } from '../../lib/docket/catalogue'
import { useDocket } from '../../stores/docket'
import { pictureOf } from './pictures'
import { TONE } from '../../lib/docket/banner'

// held: times earned, for the stars; left out, the member's own record says (another member's roles do not tell).
const props = defineProps({
  item: { type: Object, required: true },
  dim: { type: Boolean, default: false },
  held: { type: Number, default: null },
})
const docket = useDocket()
const ART_SET = new Set(ART)

const stops = computed(() => docket.engine.RIBG[props.item.k])
// the cloth's tone (TONE, banner.js) over the stripes
const cloth = computed(() => ({
  backgroundImage: [...TONE.map((c) => `linear-gradient(${c},${c})`), `linear-gradient(90deg,${stops.value})`].join(','),
}))
const stars = computed(() => Math.min(Math.max((props.held ?? docket.record[props.item.k]?.n ?? 1) - 1, 0), 4))
const art = computed(() => {
  const name = props.item.art || props.item.e
  const e = name && ART_SET.has(name) && docket.emoji[name]
  // always the still picture: a ribbon is cloth, and a Hall full of moving devices would only flicker
  // else a picture kept with the page under the item's key (a rank's icon)
  return e ? `https://cdn.discordapp.com/emojis/${e.id}.webp?size=48` : pictureOf(props.item.k)
})
// zoom: a picture with a wide empty edge, drawn larger so its device matches the others (only the empty edge is cut)
const size = computed(() => props.item.zoom && { height: `${78 * props.item.zoom}%` })
const left = computed(() => (art.value ? Math.ceil(stars.value / 2) : 0))
const right = computed(() => (art.value ? stars.value - left.value : 0))
</script>

<template>
  <span v-if="stops" class="rib" :class="{ dim }" :style="cloth">
    <!-- the device sits dead centre and is not a star; the stars split to either side of it -->
    <template v-if="art">
      <span class="rstars rl" aria-hidden="true"><i v-for="n in left" :key="n"></i></span>
      <span class="rgap" aria-hidden="true"></span>
      <span class="rstars rr" aria-hidden="true"><i v-for="n in right" :key="n"></i></span>
      <img class="rdev" :style="size" :src="art" alt="" loading="lazy" decoding="async" />
    </template>
    <span v-else class="rstars" aria-hidden="true"><i v-for="n in stars" :key="n"></i></span>
  </span>
</template>

<style scoped>
.rib {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  height: 100%;
  padding: 0 6%;
  border-radius: 1.5px;
  overflow: hidden;
  background-blend-mode: multiply, screen, normal;
  /* a thin gilt edge, as a mounted ribbon bar has, so a dark ribbon stands off a dark page */
  box-shadow:
    inset 0 0 0 1px rgba(0, 0, 0, 0.45),
    0 0 0 1px rgba(223, 184, 91, 0.28),
    0 1px 3px rgba(0, 0, 0, 0.8);
}
.rib::before {
  content: '';
  position: absolute;
  inset: 0;
  /* woven: warp threads, the ribs across, and the light on the cloth */
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.1) 0 1px, transparent 1px 3px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.06) 0 1px, transparent 1px 2px),
    linear-gradient(180deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.04) 35%, rgba(0, 0, 0, 0) 60%, rgba(0, 0, 0, 0.3));
}
.rib.dim {
  filter: grayscale(0.7) brightness(0.55);
}
.rstars {
  position: relative;
  display: flex;
  gap: 1px;
  height: 50%;
  filter: drop-shadow(0 0 0.6px #000) drop-shadow(0 1px 0.6px rgba(0, 0, 0, 0.9));
}
/* equal halves either side of the device, so it stays centred whatever the stars */
.rl,
.rr {
  flex: 1 1 0;
  min-width: 0;
}
.rl {
  justify-content: flex-end;
}
.rgap {
  flex: none;
  height: 78%;
  aspect-ratio: 1;
}
.rstars i {
  height: 100%;
  aspect-ratio: 1;
  background: linear-gradient(180deg, #fff1b8, #e2b445 55%, #9c7420);
  clip-path: polygon(50% 0, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
}
.rdev {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  height: 78%;
  aspect-ratio: 1;
  object-fit: contain;
  filter: drop-shadow(0 0 1px #000) drop-shadow(0 1px 1px rgba(0, 0, 0, 0.8));
}
</style>
