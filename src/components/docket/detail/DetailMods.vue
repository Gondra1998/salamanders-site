<script setup>
// Modifier requirements, folded: a heading per map (or Every mission), its modifiers under it, nothing to tick (user,
// 2026-12-23); the detail views and the shell's cards alike (user, 2026-12-25: the modifiers have their own panel)
import { computed, ref } from 'vue'
import { modsOf } from '../../../lib/docket/verify'
import DocketText from '../DocketText.vue'
import DetailPanel from './DetailPanel.vue'
import { missionPic, modPic } from './art'
import sprite from './icons.svg?url'

const props = defineProps({
  item: { type: Object, required: true },
  uid: { type: String, required: true },
  text: { type: String, default: '' }, // the card's post text: its modifiers where the card lists none of its own
})
const mods = computed(() => modsOf(props.item, props.text).map((m) => ({ ...m, pic: modPic(m.n) })))
// the modifiers by the map they belong to, as the post lists them; those of every mission as one group
// several maps (Custis): each opens by itself, all shut at first, so the panel stays short (user, 2026-12-24)
const mapOpen = ref(new Set())
const toggleMap = (at) => {
  const next = new Set(mapOpen.value)
  if (!next.delete(at)) next.add(at)
  mapOpen.value = next
}
const modGroups = computed(() => {
  const by = new Map()
  for (const x of mods.value) {
    const g = x.g ?? x.at
    if (!by.has(g)) by.set(g, { at: x.at, list: [] })
    by.get(g).list.push({ ...x, n: x.n.replace(/^.+?: /, '') })
  }
  return [...by.values()].map((g) => ({ ...g, pic: g.at ? missionPic(g.at.replace(/\{\w+\}\s*/g, '')) : '' }))
})
</script>

<template>
  <!-- folded; a heading per map (or Every mission), its modifiers under it, nothing to tick (user, 2026-12-23) -->
  <DetailPanel v-if="modGroups.length || item.hero?.banned" :id="uid + '-dmods'" class="dt-p-mods" icon="sliders" title="Modifier requirements" fold>
    <section v-for="(g, gi) in modGroups" :key="gi" class="dt-mgroup">
      <button
        v-if="modGroups.length > 1"
        type="button"
        class="dt-mg-head dt-mg-btn"
        :aria-expanded="mapOpen.has(gi)"
        :aria-controls="`${uid}-mg-${gi}`"
        @click="toggleMap(gi)"
      >
        <span v-if="g.pic" class="dt-thumb dt-mg-pic" aria-hidden="true"><img :src="g.pic" alt="" loading="lazy" decoding="async" /></span>
        <h5 class="dt-mg-t"><DocketText v-if="g.at" :text="g.at" :links="false" /><template v-else>Every mission</template></h5>
        <span class="dt-mg-n">{{ g.list.length }} modifiers</span>
        <svg class="dt-mg-chev" aria-hidden="true"><use :href="sprite + '#down'" /></svg>
      </button>
      <div v-else class="dt-mg-head">
        <span v-if="g.pic" class="dt-thumb dt-mg-pic" aria-hidden="true"><img :src="g.pic" alt="" loading="lazy" decoding="async" /></span>
        <h5 class="dt-mg-t"><DocketText v-if="g.at" :text="g.at" :links="false" /><template v-else>Every mission</template></h5>
      </div>
      <ul :id="`${uid}-mg-${gi}`" class="dt-lines" :hidden="modGroups.length > 1 && !mapOpen.has(gi)">
        <li v-for="x in g.list" :key="x.key" class="dt-line dt-mod">
          <span class="dt-hex" :class="'is-' + x.kind" aria-hidden="true"
            ><img v-if="x.pic" :src="x.pic" alt="" width="32" height="32" /><svg v-else><use :href="sprite + '#strat'" /></svg
          ></span>
          <div class="dt-line-body">
            <p class="dt-mod-n">{{ x.n }}</p>
            <p v-if="x.why" class="dt-src">{{ x.why }}</p>
          </div>
        </li>
      </ul>
    </section>
    <!-- blessings that must not be picked (Tempestas Immortalis), with what happens if all offered are among them -->
    <section v-if="item.hero?.banned" class="dt-mgroup">
      <div class="dt-mg-head">
        <h5 class="dt-mg-t">{{ item.hero.banned.t }}</h5>
      </div>
      <ul class="dt-lines">
        <li v-for="n in item.hero.banned.n" :key="n" class="dt-line dt-mod">
          <span class="dt-hex is-x" aria-hidden="true"
            ><img v-if="modPic(n)" :src="modPic(n)" alt="" width="32" height="32" /><svg v-else><use :href="sprite + '#strat'" /></svg
          ></span>
          <div class="dt-line-body">
            <p class="dt-mod-n">{{ n }}</p>
            <p class="dt-src">Not allowed</p>
          </div>
        </li>
      </ul>
      <p class="dt-src dt-ban-note">{{ item.hero.banned.note }}</p>
    </section>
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
.dt-line-body {
  flex: 1;
  min-width: 0;
}
.dt-src {
  margin: 0.3rem 0 0;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-thumb {
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background-color: var(--color-pitch);
  overflow: hidden;
}
.dt-thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dt-mod {
  align-items: flex-start;
}
.dt-mod-n {
  margin: 0;
  font-weight: 700;
}
/* a map's heading, its modifiers under it */
.dt-mgroup + .dt-mgroup {
  margin-top: 18px;
}
.dt-mg-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--color-ash);
}
/* a map that opens by itself (several maps) */
.dt-mg-btn {
  flex-wrap: nowrap;
  width: 100%;
  background: none;
  border-top: 0;
  border-right: 0;
  border-left: 0;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  min-height: var(--tap);
}
.dt-mg-btn .dt-mg-t {
  min-width: 0;
}
.dt-mg-n {
  flex: none;
  font-size: max(var(--text-sm), var(--text-floor));
  color: var(--color-smoke);
}
.dt-mg-chev {
  flex: none;
  width: 18px;
  height: 18px;
  color: var(--color-smoke);
  transition: transform var(--dur-state) var(--ease-forge);
}
.dt-mg-btn[aria-expanded='true'] .dt-mg-chev {
  transform: rotate(180deg);
}
.dt-mg-btn:focus-visible .dt-mg-t {
  color: var(--color-bone);
}
@media (hover: hover) and (pointer: fine) {
  .dt-mg-btn:hover .dt-mg-t {
    color: var(--color-bone);
  }
}
.dt-thumb.dt-mg-pic {
  width: 56px;
  height: 32px;
}
.dt-mg-t {
  flex: 1;
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-gold);
}
.dt-hex {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 45px;
  color: var(--color-bone);
  background: color-mix(in srgb, var(--color-magma) 70%, var(--color-obsidian));
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
.dt-hex img {
  width: 32px;
  height: 32px;
}
.dt-hex.is-b {
  background: color-mix(in srgb, var(--color-drake) 55%, var(--color-obsidian));
}
/* not allowed: the blessing greyed on a dark hexagon */
.dt-hex.is-x {
  background: var(--color-pitch);
}
.dt-hex.is-x img {
  filter: grayscale(1) opacity(0.55);
}
.dt-ban-note {
  margin-top: 0.4rem;
}
</style>
