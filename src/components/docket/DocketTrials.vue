<script setup>
// Mechadendrite Expert: a build's trial operations (a row with `squad`), as the other cards list operations: in their groups
// (two Chaos, two Tyranid), each mission with its picture and a tick; a full group locks the rest. A ticked one takes its
// report (the link icon) and its squad; a squad the same as another trial's of this build is pointed out, as each operation
// needs at least one different squad member (user, 2026-12-21).
// Stored by place, as the row's grouped fields: a tick puts its mission at the group's first free place (tm), its report and
// squad go at that place (ll, sq), so the post, the next step and the missing links read them as before. Unticking empties
// that place (Undo brings it back).
import { computed } from 'vue'
import { useDocket } from '../../stores/docket'
import { FOE, MISSIONS } from '../../lib/docket/catalogue'
import { readTeam } from '../../lib/docket/team'
import { asReq, BY, countedAt, twinsIn } from '../../lib/docket/rules'
import DocketRowLink from './DocketRowLink.vue'
import DocketTeam from './DocketTeam.vue'
import DocketText from './DocketText.vue'

const props = defineProps({
  k: { type: String, required: true },
  q: { type: Object, required: true }, // the card's row: i, per, need, links, label
})
const docket = useDocket()
const s = computed(() => docket.record?.[props.k] || {})
const n = computed(() => props.q.need / props.q.per.length)
const plain = (g) => g.replace(/\{\w+\}\s?/g, '')
const foeOf = (g) => /^\{(\w+)\}/.exec(g)?.[1]
// only the missions of that enemy, no mixed ones (user, 2026-12-21); one ticked before stays, so it can be taken back
const missionsOf = (g, gi) => MISSIONS.map((x, m) => m).filter((m) => FOE[MISSIONS[m][0]] === foeOf(g) || placeOf(gi, m) >= 0)
const places = (gi) => [...Array(n.value)].map((_, j) => gi * n.value + j)
const tmOf = (p) => s.value.tm?.[props.q.i]?.[p]
const linkOf = (p) => props.q.links[p] || ''
const squadOf = (p) => s.value.sq?.[props.q.i]?.[p] || ''
// the place a mission holds in this group, else -1; a place is free while it holds nothing at all (an older report stays)
const placeOf = (gi, m) => places(gi).find((p) => tmOf(p) === m) ?? -1
const free = (gi) => places(gi).filter((p) => tmOf(p) == null && !linkOf(p).trim() && !squadOf(p))
// a report or squad kept at a place without its mission (from before missions were ticked): shown, and the next tick of
// its group gives it its mission
const orphans = (gi) => places(gi).filter((p) => tmOf(p) == null && (linkOf(p).trim() || squadOf(p)))
const taken = (gi) => places(gi).filter((p) => tmOf(p) != null).length
// each post once, as the card's other rows count it (countedAt; Codex 25)
const counted = computed(() => new Set(countedAt(asReq(BY[props.k].req[props.q.i]), props.q.links)))
const twins = computed(() => twinsIn(asReq(BY[props.k].req[props.q.i]), props.q.links))
const reported = (gi) => places(gi).filter((p) => tmOf(p) != null && counted.value.has(p)).length

const edit = (fn) => docket.edit(props.k, fn)
const setList = (x, p, value) => {
  const list = [...props.q.links]
  while (list.length <= p) list.push('')
  list[p] = value.trim()
  while (list.length && !list.at(-1)) list.pop()
  ;(x.ll ||= {})[props.q.i] = list
  if (!list.length) delete x.ll[props.q.i]
}
const setAt = (x, field, p, value) => {
  const o = ((x[field] ||= {})[props.q.i] ||= {})
  if (value === '' || value == null) delete o[p]
  else o[p] = value
  if (!Object.keys(o).length) delete x[field][props.q.i]
}
function tick(gi, m) {
  const at = placeOf(gi, m)
  if (at >= 0)
    return edit((x) => {
      setAt(x, 'tm', at, null)
      setAt(x, 'sq', at, null)
      setList(x, at, '')
    })
  const p = orphans(gi)[0] ?? free(gi)[0]
  if (p != null) edit((x) => setAt(x, 'tm', p, m))
}
const setLink = (p, value) => edit((x) => setList(x, p, value))
const setSquad = (p, value) => edit((x) => setAt(x, 'sq', p, value))
// the first other trial of this build played by exactly the same squad
const sameAs = (p) => {
  const key = (t) =>
    readTeam(squadOf(t), docket.find)
      .map((x) => x.text)
      .sort()
      .join('|')
  const mine = key(p)
  if (!mine) return ''
  const other = props.q.per.flatMap((_, gi) => places(gi)).find((t) => t !== p && tmOf(t) != null && key(t) === mine)
  return other == null ? '' : MISSIONS[tmOf(other)][0]
}
// the step's field for a place no mission holds yet (ll-<row>-<place>): the group's first free place, on its first mission
// not ticked, so the member ticks the one they played
const freeAt = (g, gi, m) => {
  const p = free(gi)[0]
  return p != null && missionsOf(g, gi).find((x) => placeOf(gi, x) < 0) === m ? `ll-${props.q.i}-${p}` : undefined
}
</script>

<template>
  <div class="dk-trials">
    <div v-for="(g, gi) in q.per" :key="g" class="dk-trials-group" role="group" :aria-label="`${q.label}: ${plain(g)} operations`">
      <div class="dk-trials-head">
        <h5><DocketText :text="g" /> operations</h5>
        <span class="dk-trials-n" :class="{ ok: taken(gi) >= n }">{{ taken(gi) }} / {{ n }}</span>
        <span v-if="taken(gi)" class="dk-trials-n" :class="{ ok: reported(gi) >= taken(gi) }"
          >· {{ reported(gi) }} {{ reported(gi) === 1 ? 'report' : 'reports' }}</span
        >
      </div>
      <div v-for="p in orphans(gi)" :key="'o' + p" class="dk-trial dk-trial-orphan">
        <span class="dk-trial-o">{{ plain(g) }} report {{ p - gi * n + 1 }}: tick the mission it was</span>
        <DocketRowLink :value="linkOf(p)" :label="`${plain(g)} report ${p - gi * n + 1}`" :data-at="`ll-${q.i}-${p}`" @change="setLink(p, $event)" />
        <DocketTeam
          class="dk-trial-squad"
          :value="squadOf(p)"
          :label="`${plain(g)} report ${p - gi * n + 1}: squad`"
          ask="Squad: who played it with you?"
          @change="setSquad(p, $event)"
        />
      </div>
      <div v-for="m in missionsOf(g, gi)" :key="m" class="dk-trial" :class="{ on: placeOf(gi, m) >= 0 }">
        <button
          type="button"
          class="dk-trial-tick"
          :aria-pressed="placeOf(gi, m) >= 0"
          :aria-label="`${plain(g)}: ${MISSIONS[m][0]}`"
          :disabled="placeOf(gi, m) < 0 && taken(gi) >= n"
          :title="placeOf(gi, m) < 0 && taken(gi) >= n ? 'Enough of these ticked: untick one first' : undefined"
          :data-at="freeAt(g, gi, m)"
          @click="tick(gi, m)"
        >
          <span class="dk-trial-box" aria-hidden="true"></span><DocketText :text="`{${MISSIONS[m][1]}} ${MISSIONS[m][0]}`" />
        </button>
        <template v-if="placeOf(gi, m) >= 0">
          <DocketRowLink
            from="ops"
            :value="linkOf(placeOf(gi, m))"
            :label="`${plain(g)}: ${MISSIONS[m][0]}`"
            :data-at="`ll-${q.i}-${placeOf(gi, m)}`"
            @change="setLink(placeOf(gi, m), $event)"
          />
          <p v-if="twins.includes(placeOf(gi, m))" class="dk-twin-note">This report is already linked. Add a different report.</p>
          <DocketTeam
            class="dk-trial-squad"
            :value="squadOf(placeOf(gi, m))"
            :label="`${MISSIONS[m][0]}: squad`"
            ask="Squad: who played it with you?"
            @change="setSquad(placeOf(gi, m), $event)"
          />
          <p v-if="sameAs(placeOf(gi, m))" class="dk-trial-warn">
            Same squad as {{ sameAs(placeOf(gi, m)) }}: each operation needs at least one different squad member.
          </p>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* a report linked twice counts once (Codex 25), as on the card */
.dk-twin-note {
  margin: 0.2rem 0 0;
  color: var(--color-ember);
  font-size: var(--text-sm);
}
.dk-trials {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  gap: 0.8rem 1.2rem;
  margin-top: 0.4rem;
}
.dk-trials-group {
  display: grid;
  align-content: start;
  padding: 0.6rem 0.9rem 0.4rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
}
.dk-trials-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.5rem;
  padding-bottom: 0.4rem;
}
.dk-trials-head h5 {
  margin: 0 0.2rem 0 0;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--color-bone);
}
.dk-trials-n {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-faint);
}
.dk-trials-n.ok {
  color: var(--color-drake);
}
/* a mission: its tick at the left, the link icon at the right, the squad under them once ticked */
.dk-trial {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 0.6rem;
  border-top: 1px solid color-mix(in srgb, var(--color-ash) 34%, transparent);
}
.dk-trial > .dk-trial-squad,
.dk-trial > .dk-trial-warn {
  grid-column: 1 / -1;
}
.dk-trial > .dk-trial-squad {
  margin-bottom: 0.5rem;
}
.dk-trial-tick {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: var(--tap);
  padding: 0.3rem 0;
  background: none;
  border: 0;
  color: var(--color-pewter);
  font: inherit;
  font-size: var(--text-md);
  text-align: left;
  cursor: pointer;
}
/* the mission's picture, as the operations of the other cards show it */
.dk-trial-tick :deep(.dk-emoji) {
  width: 1.7rem;
  height: 1.7rem;
  object-fit: cover;
  border-radius: var(--radius-sm);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.6);
}
.dk-trial-tick :deep(.dk-text) {
  display: inline-flex;
  align-items: center;
  gap: 0.6rem;
  font-family: var(--font-display);
}
.dk-trial-tick:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dk-trial-box {
  flex: none;
  width: 1.1rem;
  height: 1.1rem;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  background: var(--color-obsidian);
  transition:
    transform var(--dur-press) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge);
}
.dk-trial-tick:not(:disabled):active .dk-trial-box {
  transform: scale(0.88);
}
.dk-trial.on .dk-trial-box {
  background: var(--color-drake);
  border-color: var(--color-drake);
  box-shadow: inset 0 0 0 3px var(--color-obsidian);
}
.dk-trial.on .dk-trial-tick {
  color: var(--color-bone);
}
.dk-trial-o {
  padding: 0.5rem 0;
  font-size: var(--text-sm);
  color: var(--color-ember);
}
.dk-trial-warn {
  margin: -0.2rem 0 0.5rem;
  font-size: var(--text-sm);
  color: var(--color-ember);
}
</style>
