<script setup>
// A rank's way on (user, 2026-12-27): the ranks before it, this one, the ranks after it, drawn as a path of ribbons and not as
// text in a box; the titles and other paths open from it under it, then whatever its Advancement says in words. From RANK_PATH.
import { computed } from 'vue'
import { useDocket } from '../../../stores/docket'
import DocketRibbon from '../DocketRibbon.vue'
import DocketText from '../DocketText.vue'
import sprite from './icons.svg?url'

const props = defineProps({
  item: { type: Object, required: true },
  path: { type: Object, required: true }, // { groups: [[label, [[name, key]]]], text: [lines], prev: [keys] }
  uid: { type: String, required: true },
})
const docket = useDocket()
const BY = computed(() => docket.engine.BY)
const steps = computed(() => [
  ...(props.path.prev.length ? [[props.path.prev.length > 1 ? 'Previous ranks' : 'Previous rank', props.path.prev.map((k) => [BY.value[k].n, k])]] : []),
  ['This rank', [[props.item.n, props.item.k]], true],
  ...nextStep.value,
])
// every way on in one step, side by side, never one after another: "Next Role" and "Next Rank" (Company Veteran) as "Next Role or Rank"
const nextStep = computed(() => {
  const next = props.path.groups.filter(([l]) => /^Next/.test(l))
  if (next.length < 2) return next
  const what = [...new Set(next.map(([l]) => l.replace(/^Next /, '').replace(/s$/, '')))]
  return [['Next ' + what.join(' or '), next.flatMap(([, named]) => named)]]
})
const side = computed(() => props.path.groups.filter(([l]) => !/^Next/.test(l)))
// reached: held now, or held before (a former rank)
const reached = (k) => ['earned', 'passed'].includes(docket.rules.status(BY.value[k]))
// its words: numbered steps and bullets keep their mark, a quote's ">" goes
const lines = computed(() =>
  props.path.text
    .map((l) => l.replace(/^>\s?/, ''))
    .filter((l) => l.trim())
    .map((l) => {
      const n = /^(\d+)\.\s+(.*)$/.exec(l)
      if (n) return { mark: n[1], text: n[2] }
      const b = /^-\s+(.*)$/.exec(l)
      return b ? { mark: '•', text: b[1] } : { mark: '', text: l }
    }),
)
const shown = computed(() => steps.value.length > 1 || side.value.length || lines.value.length)
</script>

<template>
  <section v-if="shown" class="dt-path" :aria-labelledby="uid + '-path'">
    <h4 :id="uid + '-path'" class="dt-path-t">
      <svg class="dt-path-ico" aria-hidden="true"><use :href="sprite + '#target'" /></svg>Advancement
    </h4>
    <ol v-if="steps.length > 1" class="dt-path-row">
      <li v-for="([label, named, here], n) in steps" :key="label" class="dt-step" :class="{ 'is-here': here }">
        <span v-if="n" class="dt-step-join" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg
        ></span>
        <div class="dt-step-body">
          <span class="dt-step-l">{{ label }}</span>
          <ul class="dt-nodes">
            <li v-for="[name, k] in named" :key="k">
              <span v-if="here" class="dt-node" aria-current="step">
                <span class="dt-node-rib"><DocketRibbon :item="BY[k]" /></span>
                <span class="dt-node-n">{{ name }}</span>
              </span>
              <RouterLink v-else class="dt-node" :to="{ hash: '#' + k }">
                <span class="dt-node-rib"><DocketRibbon :item="BY[k]" :dim="!reached(k)" /></span>
                <span class="dt-node-n">{{ name }}</span>
                <svg v-if="reached(k)" class="dt-node-ok" aria-hidden="true"><use :href="sprite + '#tick'" /></svg>
                <span v-if="reached(k)" class="sr-only">(reached)</span>
              </RouterLink>
            </li>
          </ul>
        </div>
      </li>
    </ol>
    <dl v-if="side.length" class="dt-path-side">
      <div v-for="[label, named] in side" :key="label" class="dt-side">
        <dt>{{ label }}</dt>
        <dd>
          <RouterLink v-for="[name, k] in named" :key="k" class="dt-node is-small" :to="{ hash: '#' + k }">
            <span class="dt-node-rib"><DocketRibbon :item="BY[k]" :dim="!reached(k)" /></span>
            <span class="dt-node-n">{{ name }}</span>
          </RouterLink>
        </dd>
      </div>
    </dl>
    <div v-if="lines.length" class="dt-path-text">
      <p v-for="(l, n) in lines" :key="n" :class="{ 'has-mark': l.mark }">
        <span v-if="l.mark" class="dt-path-mark" aria-hidden="true">{{ l.mark }}</span><DocketText :text="l.text" marks />
      </p>
    </div>
  </section>
</template>

<style scoped>
.dt-path {
  container: dtpath / inline-size;
  display: grid;
  gap: 18px;
  padding: 8px 26px 6px;
}
@container (max-width: 520px) {
  .dt-path {
    padding-inline: 18px;
  }
}
.dt-path-t {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0;
  font-family: var(--font-display);
  font-size: var(--text-xl);
  font-weight: 700;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  color: var(--color-bone);
}
.dt-path-ico {
  width: 22px;
  height: 22px;
  flex: none;
  color: var(--color-gold);
}
.dt-path-row {
  display: flex;
  align-items: stretch;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-step {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}
.dt-step-join {
  display: grid;
  place-items: center;
  width: 44px;
  flex: none;
  /* level with the first ribbon: under the label */
  margin-top: 26px;
  height: 26px;
  color: color-mix(in srgb, var(--color-gold) 70%, transparent);
}
.dt-step-join svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.dt-step-body {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.dt-step-l {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--color-smoke);
}
.is-here .dt-step-l {
  color: var(--color-gold);
}
.dt-nodes {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dt-node {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 26px;
  color: var(--color-pewter);
  text-decoration: none;
}
a.dt-node {
  border-radius: 3px;
  transition: color var(--dur-state) var(--ease-forge);
}
a.dt-node:focus-visible {
  outline: 2px solid var(--color-cobalt);
  outline-offset: 3px;
}
@media (hover: hover) and (pointer: fine) {
  a.dt-node:hover {
    color: var(--color-cobalt);
  }
}
.dt-node-rib {
  display: block;
  flex: none;
  width: 52px;
  height: 15px;
}
.dt-node-n {
  font-size: var(--text-base);
  line-height: 1.25;
}
.is-here .dt-node-rib {
  width: 64px;
  height: 18px;
}
.is-here .dt-node-n {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  color: var(--color-gold);
}
.dt-node-ok {
  width: 14px;
  height: 14px;
  flex: none;
  color: var(--color-drake);
}
.dt-path-side {
  display: grid;
  gap: 10px;
  margin: 0;
  padding-top: 14px;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 60%, transparent);
}
.dt-side {
  display: grid;
  grid-template-columns: 16rem 1fr;
  align-items: center;
  gap: 6px 16px;
}
.dt-side dt {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--color-smoke);
}
.dt-side dd {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
  margin: 0;
}
.dt-node.is-small .dt-node-rib {
  width: 40px;
  height: 12px;
}
.dt-node.is-small .dt-node-n {
  font-size: var(--text-sm);
}
.dt-path-text {
  display: grid;
  gap: 8px;
  max-width: 68ch;
  color: var(--color-pewter);
  font-size: var(--text-base);
  line-height: 1.55;
}
.dt-path-text p {
  margin: 0;
}
.dt-path-text p.has-mark {
  display: grid;
  grid-template-columns: 1.6rem 1fr;
}
.dt-path-mark {
  font-family: var(--font-mono);
  color: var(--color-gold);
}
/* a narrow card: the path runs down, its turns pointing down */
@container dtpath (max-width: 560px) {
  .dt-path-row {
    flex-direction: column;
  }
  .dt-step {
    flex-direction: column;
  }
  .dt-step-join {
    width: 52px;
    height: 28px;
    margin: 2px 0;
    transform: rotate(90deg);
  }
  .dt-side {
    grid-template-columns: 1fr;
  }
}
</style>
