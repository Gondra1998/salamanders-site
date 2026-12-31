<script setup>
// Dominus Minister: the brothers helped, in two groups (your company: one full set needed, room for 4; other
// companies: two, room for 8). Each brother takes four operations: the mission, the Dominus class it was run as (they
// may differ) and its report. Four whole ones are a full set (lib/docket/minister.js), and the card's rows tick from them.
import { computed } from 'vue'
import { useDocket } from '../../stores/docket'
import { DOM_MISSIONS, MINISTER, SET_OPS, fullSets, isOp } from '../../lib/docket/minister'
import { CLASSES } from '../../lib/docket/catalogue'
import DocketTeam from './DocketTeam.vue'
import DocketHold from './DocketHold.vue'
import DocketUrl from './DocketUrl.vue'

const props = defineProps({ k: { type: String, required: true } })
const docket = useDocket()
const list = computed(() => docket.record?.[props.k]?.mb || [])
const GROUPS = [
  { home: true, title: 'Your company', max: MINISTER.home, need: 1 },
  { home: false, title: 'Other companies', max: MINISTER.other, need: 2 },
]
// each entry with its place in the stored list, so edits reach the right one
const of = (home) => list.value.map((b, i) => [b, i]).filter(([b]) => !!b.home === home)
// brothers already named, so one is not picked twice
const taken = computed(() => list.value.map((b) => b.w).filter(Boolean))

const edit = (fn) =>
  docket.edit(props.k, (x) => {
    x.mb = Array.isArray(x.mb) ? x.mb : []
    fn(x.mb)
  })
const add = (home) => edit((mb) => mb.push(home ? { w: '', home: true } : { w: '' }))
const set = (i, field, v) =>
  edit((mb) => {
    const t = typeof v === 'string' ? v.trim() : v
    if (t) mb[i][field] = t
    else delete mb[i][field]
  })
const remove = (i) => edit((mb) => mb.splice(i, 1))
// an operation of a brother by its place (0…3); an emptied field is dropped, the place kept
const opOf = (b, j) => b.ops?.[j] || {}
const done = (b) => (b.ops || []).filter(isOp).length
const setOp = (i, j, field, v) =>
  edit((mb) => {
    const ops = (mb[i].ops = Array.isArray(mb[i].ops) ? mb[i].ops : [])
    while (ops.length <= j) ops.push({})
    const t = typeof v === 'string' ? v.trim() : v
    if (t === '' || t == null) delete ops[j][field]
    else ops[j][field] = field === 'm' ? Number(t) : t
  })
</script>

<template>
  <div class="dk-bros">
    <div v-for="g in GROUPS" :key="g.title" class="dk-bros-group" role="group" :aria-label="g.title">
      <div class="dk-bros-head">
        <h4>{{ g.title }}</h4>
        <span class="dk-bros-n" :class="{ ok: fullSets(list, g.home).length >= g.need }"
          >{{ Math.min(fullSets(list, g.home).length, g.need) }} / {{ g.need }} full {{ g.need === 1 ? 'set' : 'sets' }} · {{ of(g.home).length }} /
          {{ g.max }}</span
        >
        <button v-if="of(g.home).length < g.max" type="button" class="dk-bros-add" @click="add(g.home)">
          <span>+ Add brother</span>
        </button>
      </div>
      <p v-if="!of(g.home).length" class="dk-bros-empty">
        {{
          g.home
            ? 'One brother of your company: the four operations you ran with them, each with its report.'
            : 'Two different brothers outside your company: four operations each, each with its report.'
        }}
      </p>
      <div v-for="[b, i] in of(g.home)" :key="i" class="dk-bro" data-by-place>
        <DocketTeam :value="b.w" single :taken="taken" label="Brother" ask="Who did you help? Type a name" @change="set(i, 'w', $event)" />
        <div class="dk-bro-ops" role="group" :aria-label="`Operations with brother ${i + 1}`">
          <span class="dk-bro-n" :class="{ ok: done(b) >= SET_OPS }">{{ Math.min(done(b), SET_OPS) }} / {{ SET_OPS }} operations</span>
          <div v-for="j in SET_OPS" :key="j" class="dk-bro-op">
            <select
              class="field-forge"
              :aria-label="`Operation ${j}: mission`"
              :value="opOf(b, j - 1).m ?? ''"
              @change="setOp(i, j - 1, 'm', $event.target.value)"
            >
              <option value="">Mission</option>
              <option v-for="[[name], m] in DOM_MISSIONS" :key="m" :value="m">{{ name }}</option>
            </select>
            <select
              class="field-forge"
              :aria-label="`Operation ${j}: Dominus class`"
              :value="opOf(b, j - 1).c ?? ''"
              @change="setOp(i, j - 1, 'c', $event.target.value)"
            >
              <option value="">Class</option>
              <option v-for="[cls, dom] in CLASSES" :key="dom" :value="dom">{{ cls }}</option>
            </select>
            <DocketUrl
              :value="opOf(b, j - 1).u || ''"
              placeholder="Operation report link"
              :aria-label="`Operation ${j}: report link`"
              @change="setOp(i, j - 1, 'u', $event)"
            />
          </div>
        </div>
        <DocketHold :of="b" :aria-label="`Hold to remove brother ${i + 1}`" @done="remove(i)">Hold to remove</DocketHold>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dk-bros {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: 0.8rem 1.2rem;
}
.dk-bros-group {
  display: grid;
  align-content: start;
  gap: 0.5rem;
  padding: 0.7rem 0.9rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
}
.dk-bros-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.7rem;
}
.dk-bros-head h4 {
  margin: 0;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-bone);
}
.dk-bros-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-faint);
}
.dk-bros-n.ok,
.dk-bro-n.ok {
  color: var(--color-drake);
}
/* the same quiet dashed pill as "+ Report link" */
.dk-bros-add {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0;
  border: 0;
  background: none;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.06em;
  color: color-mix(in srgb, var(--color-drake) 72%, var(--color-smoke));
  cursor: pointer;
}
.dk-bros-add span {
  padding: 0.22rem 0.6rem;
  border: 1px dashed color-mix(in srgb, var(--color-drake) 45%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-drake) 6%, transparent);
}
.dk-bros-add:focus-visible span {
  border-style: solid;
  border-color: var(--color-drake);
}
.dk-bros-empty {
  margin: 0;
  font-size: var(--text-sm);
  color: var(--color-faint);
}
.dk-bro {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: end;
  gap: 0.4rem 0.6rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--color-ash);
}
.dk-bro > :first-child {
  grid-column: 1 / -1;
}
.dk-bro-ops {
  grid-column: 1 / -1;
  display: grid;
  gap: 0.35rem;
}
.dk-bro-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-faint);
}
/* mission and class side by side, the report under them on a narrow group */
.dk-bro-op {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.3rem;
}
.dk-bro-op > :last-child {
  grid-column: 1 / -1;
}
.dk-bro-op select {
  min-height: var(--tap);
  min-width: 0;
}
</style>
