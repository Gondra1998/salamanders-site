<script setup>
// What a search found (Phase 10.6): one row per card, grouped by category, with the reason it was found. A row opens its card
// under it (the page draws the card in the slot and leads to the field); the first forty show, the rest on request.
import { computed, nextTick, ref, watch } from 'vue'
import { marks } from '../../lib/docket/search'
import { useDocket } from '../../stores/docket'
import SectionTitle from '../SectionTitle.vue'
import { pictureOf } from './pictures'

// found: search() of lib/docket/search.js; shown: the row whose card is open
const props = defineProps({ found: { type: Object, required: true }, shown: { type: String, default: '' } })
const emit = defineEmits(['pick'])
const docket = useDocket()

const LIMIT = 40
const all = ref(false)
watch(
  () => props.found.words.join(' '),
  () => (all.value = false),
)
// the first forty rows in the order found, across the categories; each heading counts all of its own
const groups = computed(() => {
  let left = all.value ? Infinity : LIMIT
  return props.found.groups.flatMap(([title, units]) => {
    const rows = units.slice(0, Math.max(0, left))
    left -= rows.length
    return rows.length ? [[title, rows, units.length]] : []
  })
})
const box = ref(null)
// the focus goes on to the first row that was not there, in the middle of the window (clear of the sticky bar)
async function showAll() {
  all.value = true
  await nextTick()
  const el = box.value.querySelectorAll('.dk-hit')[LIMIT]
  el?.scrollIntoView({ block: 'center' })
  el?.focus({ preventScroll: true })
}

const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const medal = (a) => {
  const x = a.e && docket.emoji[a.e]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.${x.animated && !still ? 'gif' : 'webp'}?size=64` : pictureOf(a.e) || pictureOf(a.k)
}
const STATE = { earned: 'Earned', sup: 'Superseded', passed: 'Former', legacy: 'No longer awarded', open: 'Open' }
const stand = (a) => {
  const s = docket.rules.status(a)
  if (s === 'earned' && a.of) return 'Completed' // a tracker (a team's report) is no accolade of its own
  return s === 'prog' ? `${Math.round(docket.rules.prog(a) * 100)}%` : STATE[s] || ''
}
const parts = (text) => marks(text, props.found.words)
</script>

<template>
  <div ref="box" class="dk-results">
    <section v-for="[title, rows, n] in groups" :key="title" class="dk-section">
      <SectionTitle :count="n">{{ title }}</SectionTitle>
      <ul class="dk-hits">
        <template v-for="u in rows" :key="u.a.k">
          <li>
            <button
              type="button"
              class="dk-hit"
              :class="{ 'is-earned': docket.rules.done(u.item) }"
              :data-row="u.a.k"
              :aria-expanded="shown === u.a.k"
              @click="emit('pick', u, $event.currentTarget)"
            >
              <span class="dk-hit-medal"
                ><img v-if="medal(u.a)" :src="medal(u.a)" alt="" /><template v-else>{{ docket.engine.ini(u.a.n) }}</template></span
              >
              <span class="dk-hit-t">
                <span class="dk-hit-head">
                  <b
                    ><template v-for="(p, i) in parts(u.a.n)" :key="i"
                      ><mark v-if="p.m">{{ p.t }}</mark
                      ><template v-else>{{ p.t }}</template></template
                    ></b
                  >
                  <span class="dk-hit-stand">{{ stand(u.item) }}</span>
                </span>
                <span v-if="u.inside" class="dk-hit-in">Inside {{ u.inside.n }}</span>
                <span v-if="u.why.text" class="dk-hit-why"
                  ><span v-if="u.why.label" class="dk-hit-label">{{ u.why.label }}: </span
                  ><template v-for="(p, i) in parts(u.why.text)" :key="i"
                    ><mark v-if="p.m">{{ p.t }}</mark
                    ><template v-else>{{ p.t }}</template></template
                  ></span
                >
                <span v-if="u.more" class="dk-hit-more">and {{ u.more }} more {{ u.more === 1 ? 'place' : 'places' }}</span>
              </span>
            </button>
          </li>
          <li v-if="shown === u.a.k" class="dk-hit-card"><slot :u="u" /></li>
        </template>
      </ul>
    </section>
    <button v-if="!all && found.count > LIMIT" type="button" class="btn-ghost btn-md dk-hits-all" @click="showAll">Show all ({{ found.count }})</button>
  </div>
</template>

<style scoped>
.dk-section {
  margin-bottom: 2rem; /* as the page's own sections */
}
.dk-hits {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(22rem, 100%), 1fr));
  gap: 0.4rem 1.2rem;
  align-items: start;
  margin: 0.8rem 0 0;
  padding: 0;
  list-style: none;
}
.dk-hit-card {
  grid-column: 1 / -1; /* an open card takes the whole width, under its row */
}
.dk-hit {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  width: 100%;
  min-height: var(--tap);
  padding: 0.5rem 0.6rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-basalt-2) 40%, transparent);
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.dk-hit[aria-expanded='true'] {
  border-color: var(--color-drake);
}
@media (hover: hover) and (pointer: fine) {
  .dk-hit:hover {
    border-color: var(--color-ash-2);
  }
}
.dk-hit-medal {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.4rem;
  height: 2.4rem;
  border: 1px solid var(--color-ash);
  border-radius: 50%;
  background: var(--color-obsidian);
  font-family: var(--font-display);
  font-size: var(--text-sm);
  color: var(--color-smoke);
}
.dk-hit-medal img {
  width: 1.85rem;
  height: 1.85rem;
  object-fit: contain;
}
.dk-hit:not(.is-earned) .dk-hit-medal img {
  filter: grayscale(0.6) brightness(0.8);
}
.is-earned .dk-hit-medal {
  border-color: color-mix(in srgb, var(--color-gold) 55%, var(--color-ash));
}
.dk-hit-t {
  display: grid;
  gap: 0.2rem;
  flex: 1;
  min-width: 0;
}
.dk-hit-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.6rem;
}
.dk-hit-head b {
  font-family: var(--font-display);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  line-height: 1.15;
  color: var(--color-bone);
}
.is-earned .dk-hit-head b {
  color: var(--color-gold);
}
.dk-hit-stand {
  flex: none;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-drake);
}
/* the whole sentence, never cut: a "not" or "don't count" stays with the name it is about */
.dk-hit-why,
.dk-hit-in,
.dk-hit-more {
  font-size: var(--text-sm);
  line-height: 1.4;
  color: var(--color-smoke);
  overflow-wrap: anywhere;
}
.dk-hit-label {
  color: var(--color-pewter);
  font-weight: 600;
}
.dk-hit-more {
  color: var(--color-faint);
}
mark {
  padding: 0 0.1em;
  border-radius: 2px;
  background: color-mix(in srgb, var(--color-drake) 28%, transparent);
  color: var(--color-bone);
}
.dk-hits-all {
  margin-bottom: 2rem;
}
</style>
