<script setup>
// The banner of a detail view, and of every card with `hero` in the catalogue (the Apothecarion, user 2026-12-23): the ribbon
// (no medal: the emoji blurs at this size, user 2026-12-23), the branches, the name, Read lore (its dialog) and the guild post. More buttons go in the slot, before the post.
// It follows the width of the nearest container named dt (the detail view, or the card's body).
import { computed, onMounted, ref } from 'vue'
import DocketRibbon from '../DocketRibbon.vue'
import { useDocket } from '../../../stores/docket'
import { TONE } from '../../../lib/docket/banner'
import { NAVG } from '../../../lib/docket/catalogue'
import { bannerOf } from './art'
import sprite from './icons.svg?url'

const props = defineProps({
  item: { type: Object, required: true },
  reqLink: { type: String, default: '' },
  uid: { type: String, required: true },
})
const banner = computed(() => bannerOf(props.item))
// no official picture (all but the Apothecarion, 1st Company and Deathwatch; user, 2026-12-25): the ribbon's cloth is the picture,
// toned as the ribbon itself (TONE, banner.js)
const docket = useDocket()
const cloth = computed(() => {
  const stops = !banner.value && docket.engine.RIBG[props.item.k]
  return stops ? [...TONE.map((c) => `linear-gradient(${c},${c})`), `linear-gradient(90deg,${stops})`].join(',') : ''
})
const loreBox = ref(null)

// Earned by (user, 2026-12-28): every Legion member whose Discord role proves this card, from the server's roster cache; nobody
// opts in, as Discord shows every member these roles already. Only a card with a Discord role (tracked), or one such a role covers, has the line.
const CO = Object.fromEntries(
  NAVG.find((g) => g[0] === 'Companies')[1]
    .filter(([id]) => /^co[1-7]$/.test(id))
    .map(([id, label]) => [Number(id.slice(2)), label]),
)
onMounted(() => docket.loadHolders())
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
const holders = computed(() => [...(docket.holdersBy[props.item.k] || [])].sort(byName))
// a long list (the Xenosbane Sigil: some 80 members; user, 2026-12-28) gets a search and stands by company, each with its count
const MANY = 12
const holderFind = ref('')
const holderGroups = computed(() => {
  const q = holderFind.value.trim().toLowerCase()
  const shown = holders.value.filter((m) => !q || m.name.toLowerCase().includes(q))
  if (holders.value.length <= MANY) return [['', shown]]
  const by = new Map()
  for (const m of [...shown].sort((a, b) => (a.company || 99) - (b.company || 99) || byName(a, b)))
    by.set(CO[m.company] || 'No company', [...(by.get(CO[m.company] || 'No company') || []), m])
  return [...by]
})
const holdersShown = computed(() => docket.holders.status === 'ready' && (holders.value.length > 0 || docket.tracked.includes(props.item.k)))
const heldWord = computed(() => (props.item.track === 3 ? 'Held by' : 'Earned by'))
const holdersBox = ref(null)
</script>

<template>
  <header class="dt-hero" :style="{ '--dt-banner': banner ? `url(${banner})` : 'none' }">
    <div v-if="cloth" class="dt-cloth" :style="{ backgroundImage: cloth }" aria-hidden="true"></div>
    <span class="dt-corner bl" aria-hidden="true"></span><span class="dt-corner br" aria-hidden="true"></span>
    <div class="dt-hero-text">
      <p v-if="item.hero?.eyebrow" class="dt-eyebrow">
        <template v-for="(b, j) in item.hero.eyebrow" :key="b"><span v-if="j" class="dt-diamond" aria-hidden="true">◆</span>{{ b }}</template>
      </p>
      <p class="dt-title">{{ item.n }}</p>
      <div class="dt-hero-acts">
        <!-- the ribbon first, in the row of the buttons (user, 2026-12-23) -->
        <span class="dt-ribbon"><DocketRibbon :item="item" /></span>
        <button v-if="item.lore" type="button" class="dt-btn" aria-haspopup="dialog" @click="loreBox.showModal()">
          <svg aria-hidden="true"><use :href="sprite + '#book'" /></svg>Read lore
        </button>
        <slot />
        <a v-if="reqLink" class="dt-btn" :href="reqLink" target="_blank" rel="noopener">
          <svg aria-hidden="true"><use :href="sprite + '#discord'" /></svg>Post on Discord
        </a>
      </div>
      <template v-if="holdersShown">
        <button v-if="holders.length" type="button" class="dt-holders" aria-haspopup="dialog" @click="holdersBox.showModal()">
          <span class="dt-faces" aria-hidden="true">
            <template v-for="(m, j) in holders.slice(0, 5)" :key="j">
              <img v-if="m.avatar" class="dt-face" :src="m.avatar" alt="" loading="lazy" decoding="async" />
              <span v-else class="dt-face is-initial">{{ m.name.slice(0, 1) }}</span>
            </template>
          </span>
          {{ heldWord }} {{ holders.length }} {{ holders.length === 1 ? 'member' : 'members' }}
        </button>
        <p v-else class="dt-holders is-none">{{ heldWord }} no one yet</p>
      </template>
    </div>
    <dialog v-if="holdersShown && holders.length" ref="holdersBox" class="dt-dialog" :aria-labelledby="uid + '-holders'">
      <h4 :id="uid + '-holders'" class="dt-panel-like">{{ heldWord }} · {{ item.n }}</h4>
      <input
        v-if="holders.length > MANY"
        v-model="holderFind"
        type="search"
        class="field-forge dt-holder-find"
        placeholder="Find a member"
        aria-label="Find a member"
        autocomplete="off"
      />
      <div class="dt-holder-scroll">
        <template v-for="[co, list] in holderGroups" :key="co">
          <h5 v-if="co" class="dt-holder-co-hd">
            {{ co }} <span>{{ list.length }}</span>
          </h5>
          <ul class="dt-holder-list">
            <li v-for="(m, j) in list" :key="j">
              <img v-if="m.avatar" class="dt-face" :src="m.avatar" alt="" loading="lazy" decoding="async" />
              <span v-else class="dt-face is-initial" aria-hidden="true">{{ m.name.slice(0, 1) }}</span>
              <span class="dt-holder-name"
                ><b>{{ m.name }}</b
                ><span v-if="m.me"> (you)</span></span
              >
              <span v-if="!co && CO[m.company]" class="dt-holder-co">{{ CO[m.company] }}</span>
            </li>
          </ul>
        </template>
        <p v-if="!holderGroups.some(([, list]) => list.length)" class="dt-holder-note">No member by that name.</p>
      </div>
      <p class="dt-holder-note">From the Discord roles.</p>
      <form method="dialog"><button class="btn-drake btn-sm">Close</button></form>
    </dialog>
    <dialog v-if="item.lore" ref="loreBox" class="dt-dialog" :aria-labelledby="uid + '-lore'">
      <!-- no picture of its own: the ribbon's cloth stands in for now (user, 2026-12-28) -->
      <div
        class="dt-dialog-art"
        :class="{ 'is-cloth': !banner }"
        :style="{ backgroundImage: banner ? `url(${banner})` : cloth || 'none' }"
        aria-hidden="true"
      ></div>
      <h4 :id="uid + '-lore'" class="dt-panel-like">Lore · {{ item.n }}</h4>
      <p>{{ item.lore }}</p>
      <form method="dialog"><button class="btn-drake btn-sm">Close</button></form>
    </dialog>
  </header>
</template>

<style scoped>
.dt-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 28px;
  min-height: 205px;
  padding: 28px 28px;
  color: var(--color-bone);
  line-height: 1.55;
  border: 1px solid color-mix(in srgb, var(--color-gold) 45%, var(--color-ash));
  border-radius: var(--radius-lg);
  background:
    linear-gradient(90deg, var(--color-obsidian) 0%, color-mix(in srgb, var(--color-obsidian) 88%, transparent) 30%, transparent 68%),
    var(--dt-banner) 50% 32% / cover no-repeat,
    var(--color-pitch);
  overflow: hidden;
}
.dt-hero :is(button, a):focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 2px;
}
.dt-hero svg {
  width: 18px;
  height: 18px;
  flex: none;
}
.dt-corner,
.dt-hero::before,
.dt-hero::after {
  position: absolute;
  width: 19px;
  height: 19px;
  border-color: var(--color-gold);
  border-style: solid;
  border-width: 0;
  content: '';
  pointer-events: none;
}
.dt-hero::before {
  top: 8px;
  left: 8px;
  border-top-width: 1px;
  border-left-width: 1px;
}
.dt-hero::after {
  top: 8px;
  right: 8px;
  border-top-width: 1px;
  border-right-width: 1px;
}
.dt-corner {
  bottom: 8px;
  border-bottom-width: 1px;
}
.dt-corner.bl {
  left: 8px;
  border-left-width: 1px;
}
.dt-corner.br {
  right: 8px;
  border-right-width: 1px;
}
/* the ribbon's cloth as the picture: woven as the ribbon, darkened on the side of the text and at the foot */
.dt-cloth {
  position: absolute;
  inset: 0 0 0 36%; /* the whole ribbon, both edges and its centre, beside the text */
  background-blend-mode: multiply, screen, normal;
}
.dt-cloth::before,
.dt-cloth::after {
  position: absolute;
  inset: 0;
  content: '';
}
.dt-cloth::before {
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.12) 0 1px, transparent 1px 4px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 3px),
    linear-gradient(180deg, rgba(255, 255, 255, 0.14), transparent 40%, rgba(0, 0, 0, 0.35));
}
.dt-cloth::after {
  background: linear-gradient(
    90deg,
    var(--color-obsidian),
    color-mix(in srgb, var(--color-obsidian) 55%, transparent) 30%,
    color-mix(in srgb, var(--color-obsidian) 15%, transparent) 60%
  );
}
/* the ribbon fills its box */
.dt-ribbon {
  display: block;
  flex: none;
  width: 150px;
  height: 26px;
  margin-right: 6px;
  filter: drop-shadow(0 4px 10px #000a);
}
.dt-hero-text {
  position: relative;
  min-width: 0;
}
.dt-eyebrow {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 600;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--color-gold);
}
.dt-diamond {
  margin: 0 0.6em;
  font-size: 0.7em;
}
.dt-title {
  margin: 0.1rem 0 0.9rem;
  font-family: var(--font-display);
  font-size: clamp(2.2rem, 7cqi, 4.08rem);
  font-weight: 700;
  line-height: 0.98;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-shadow: 0 2px 14px #000c;
}
.dt-hero-acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
/* a button here, or one a card puts in the slot */
.dt-hero-acts :deep(.dt-btn),
.dt-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 16px;
  font-family: var(--font-display);
  font-size: var(--text-sm);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-bone);
  background: color-mix(in srgb, var(--color-obsidian) 78%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-gold) 40%, var(--color-ash));
  border-radius: var(--radius-md);
  text-decoration: none;
  cursor: pointer;
  transition:
    border-color var(--dur-state) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge);
}
.dt-hero-acts :deep(.dt-btn svg),
.dt-btn svg {
  width: 18px;
  height: 18px;
  flex: none;
  color: var(--color-gold);
}
@media (hover: hover) and (pointer: fine) {
  .dt-hero-acts :deep(.dt-btn:hover),
  .dt-btn:hover {
    border-color: var(--color-gold);
  }
}

/* the lore */
.dt-dialog {
  margin: auto; /* the reset takes the browser's own, which centres a modal dialog */
  width: min(495px, calc(100vw - 32px));
  max-height: 92dvh;
  padding: 0 0 18px;
  color: var(--color-bone);
  background: var(--color-basalt);
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-lg);
  overflow: auto;
}
.dt-dialog::backdrop {
  background: #000b;
}
.dt-dialog > :not(.dt-dialog-art) {
  margin-inline: 20px;
}
.dt-dialog-art {
  height: 150px;
  background: 50% 32% / cover no-repeat;
}
.dt-dialog-art.is-cloth {
  position: relative;
  background-blend-mode: multiply, screen, normal; /* as .dt-cloth: the tones blend into the stripes instead of covering them */
}
/* woven and darkened as the banner's cloth, so a white ribbon is no bare white field */
.dt-dialog-art.is-cloth::after {
  position: absolute;
  inset: 0;
  content: '';
  background:
    repeating-linear-gradient(90deg, rgba(0, 0, 0, 0.12) 0 1px, transparent 1px 4px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 3px),
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-obsidian) 35%, transparent),
      color-mix(in srgb, var(--color-obsidian) 55%, transparent) 60%,
      var(--color-basalt)
    );
}
/* Earned by: a row of faces and the count, under the buttons */
.dt-holders {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0 0;
  padding: 0;
  color: color-mix(in srgb, var(--color-bone) 82%, var(--color-smoke));
  font-size: var(--text-sm);
  background: none;
  border: 0;
  cursor: pointer;
}
.dt-holders.is-none {
  cursor: default;
  color: var(--color-smoke);
}
button.dt-holders:focus-visible {
  outline: 2px solid var(--color-gold);
  outline-offset: 3px;
}
@media (hover: hover) and (pointer: fine) {
  button.dt-holders:hover {
    color: var(--color-bone);
  }
}
.dt-faces {
  display: inline-flex;
}
.dt-faces > .dt-face + .dt-face {
  margin-left: -8px;
}
.dt-face {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  object-fit: cover;
  border: 1px solid var(--color-basalt);
}
.dt-face.is-initial {
  display: inline-grid;
  place-items: center;
  background: var(--color-drake-deep);
  color: var(--color-drake);
  font-family: var(--font-display);
  font-size: var(--text-xs);
}
.dt-holder-find {
  display: block;
  width: calc(100% - 40px);
  margin-top: 14px;
}
/* the list scrolls inside the dialog, so its title, search and Close stay in view */
.dt-holder-scroll {
  max-height: min(55dvh, 520px);
  margin-top: 14px;
  padding-right: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.dt-holder-co-hd {
  margin: 14px 0 8px;
  color: var(--color-gold);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.dt-holder-co-hd:first-child {
  margin-top: 0;
}
.dt-holder-co-hd span {
  margin-left: 6px;
  color: var(--color-smoke);
  font-family: var(--font-mono);
}
.dt-holder-list {
  display: grid;
  gap: 8px;
  margin-top: 0;
  margin-bottom: 0;
  padding: 0;
  list-style: none;
}
.dt-holder-list li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dt-holder-list .dt-face {
  width: 32px;
  height: 32px;
}
.dt-holder-name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.dt-holder-co,
.dt-holder-note {
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dt-holder-note {
  margin-top: 12px;
}
.dt-panel-like {
  margin-top: 16px;
  margin-bottom: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  text-transform: uppercase;
}
.dt-dialog form {
  display: flex;
  justify-content: flex-end;
}

@container dt (max-width: 560px) {
  .dt-hero {
    flex-direction: column;
    align-items: flex-start;
    gap: 14px;
    min-height: 184px;
    padding: 20px 18px;
  }
  /* the text stands over the cloth there: all of it, darker */
  .dt-cloth {
    inset: 0;
  }
  .dt-cloth::after {
    background: color-mix(in srgb, var(--color-obsidian) 62%, transparent);
  }
  /* on a phone the ribbon stands on a line of its own, the buttons under it (user, 2026-12-23) */
  .dt-ribbon {
    width: 126px;
    height: 22px;
    margin-right: calc(100% - 126px);
  }
}
@container dt (max-width: 420px) {
  .dt-title {
    font-size: clamp(1.7rem, 9cqi, 2.4rem);
  }
}
/* a tap target on a phone or touch screen: --tap (44 px), as DESIGN.md asks */
@media (pointer: coarse), (max-width: 768px) {
  .dt-hero-acts :deep(.dt-btn),
  .dt-btn {
    min-height: var(--tap);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dt-hero * {
    transition: none !important;
  }
}
</style>
