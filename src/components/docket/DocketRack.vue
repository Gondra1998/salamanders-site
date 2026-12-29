<script setup>
// The ribbon rack: the member's rank, company and every honour earned, marked here or held by a Discord role; the Discord
// banner draws only what the roles confirm, as Discord shows it (user, 2026-12-21). In the order of the guild's Discord roles (engine RORD), top row first. A Totalum is worn for the accolades it is made of, as on Discord: they stay
// earned and counted, without a ribbon of their own. A ribbon opens its card.
import { computed } from 'vue'
import { useDocket } from '../../stores/docket'
import { ALL, BY, TOTALUM, createRules, hasRibbon } from '../../lib/docket/rules'
import DocketRibbon from './DocketRibbon.vue'
import ForgeMark from '../ForgeMark.vue'
import DocketBanner from './DocketBanner.vue'

defineEmits(['goto'])
const docket = useDocket()

// the rules of a record that holds only what the roles confirm (a Totalum with its parts), for what outranks what
const proven = computed(() => createRules(Object.fromEntries([...docket.verified].map((k) => [k, { on: true, n: 1 }]))))
// and of the record with those added: everything earned
const earned = computed(() => {
  const r = docket.record
  const add = [...docket.verified].filter((k) => !r[k]?.on).map((k) => [k, { ...r[k], on: true, n: r[k]?.n || 1 }])
  return add.length ? createRules({ ...r, ...Object.fromEntries(add) }) : docket.rules
})
const wornBy = (p) => {
  const e = docket.engine
  const covered = new Set(Object.keys(TOTALUM).flatMap((k) => (p.done(BY[k]) ? TOTALUM[k] : [])))
  // Draconis Medals (Cuprum up to Infinitus, in catalogue order): only the highest one held is worn
  const dms = ALL.filter((a) => /^dm[A-Z]/.test(a.k) && p.done(a))
  dms.slice(0, -1).forEach((a) => covered.add(a.k))
  // no ranks: the highest leads the rack
  const won = ALL.filter(
    // a Totalum or a higher accolade (over, or higher in its chain) replaces the ribbons it outranks
    (a) => a.track !== 3 && hasRibbon(a) && !covered.has(a.k) && p.done(a) && !p.supBy(a),
  ).sort((x, y) => e.RORD(x) - e.RORD(y))
  const co = e.coRib()
  const top = docket.rules.topRank()
  return [...(top ? [top] : []), ...(co ? [co] : []), ...won]
}
const worn = computed(() => wornBy(earned.value))
const onDiscord = computed(() => wornBy(proven.value))
// at least seven to a row, then as many as there are rows: a full rack grows wider with its count, not only taller
const cols = computed(() => Math.max(Math.ceil(Math.sqrt(worn.value.length)), 7))
const label = (a) => a.n + ((docket.record[a.k]?.n || 1) > 1 ? ` ×${docket.record[a.k].n}` : '')
</script>

<template>
  <div class="rack" :aria-label="`Earned honours, ${worn.length}`" role="group">
    <div class="rack-head">
      <h2>Honours display</h2>
      <DocketBanner v-if="onDiscord.length" :worn="onDiscord" />
    </div>
    <div v-if="worn.length" class="ribs" :style="{ '--wide-cols': cols }">
      <button
        v-for="a in [...worn].reverse()"
        :key="a.k"
        type="button"
        class="rk"
        :title="label(a)"
        :disabled="a.k.startsWith('_')"
        @click="$emit('goto', a.k)"
      >
        <span class="sr-only">{{ label(a) }}</span>
        <DocketRibbon :item="a" />
      </button>
    </div>
    <p v-else class="empty"><ForgeMark muted /> No honours earned yet. Mark a card earned, or once a role is given, its ribbon lands here.</p>
  </div>
</template>

<style scoped>
.rack {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 1rem;
}
.rack-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}
.rack-head h2 {
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-bone);
}
.ribs {
  --cols: 7;
  display: flex;
  flex-direction: row-reverse;
  flex-wrap: wrap-reverse;
  justify-content: center;
  gap: 5px 3px;
  width: 100%;
  max-width: calc(var(--cols) * 86px);
  margin: 0 auto;
}
.rk {
  flex: 0 0 calc((100% - (var(--cols) - 1) * 3px) / var(--cols));
  aspect-ratio: 3.6 / 1;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  transition: transform var(--dur-press) var(--ease-forge);
}
.rk:disabled {
  cursor: default;
}
.rk:active:not(:disabled) {
  transform: scale(0.97);
}
.empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  margin: 0;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
/* a rule between the profile and the rack: beside it on a wide screen, above it on a narrow one */
.rack {
  padding-top: 1.2rem;
  border-top: 1px solid var(--color-ash);
}
@media (min-width: 900px) {
  .rack {
    padding: 0 0 0 1.4rem;
    border-top: 0;
    border-left: 1px solid var(--color-ash);
  }
  .ribs {
    --cols: var(--wide-cols);
  }
}
@media (prefers-reduced-motion: reduce) {
  .rk:active:not(:disabled) {
    transform: none;
  }
}
</style>
