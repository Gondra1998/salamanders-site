<script setup>
// The Team members field: type a name, pick the member, and the record keeps their Discord mention (lib/docket/team.js).
// The names come from the Legion roster, asked for once. Without it, or for a guest, the text is kept as typed.
import { computed, onMounted, ref, useId } from 'vue'
import { useAuth } from '../../stores/auth'
import { useDocket } from '../../stores/docket'
import { useRoster } from '../../stores/roster'
import { membersOf, readTeam, suggest } from '../../lib/docket/team'

const props = defineProps({
  value: { type: String, default: '' },
  label: { type: String, default: 'Team members' },
  ask: { type: String, default: 'Who was with you? Type a name' },
  single: { type: Boolean, default: false }, // one name only: the field goes once it is chosen
  max: { type: Number, default: 0 }, // at most so many names (a card's teamMax): the field goes once they are named; 0: any
  taken: { type: Array, default: () => [] }, // mentions named elsewhere, left out of the suggestions
})
const emit = defineEmits(['change'])
const docket = useDocket()
const roster = useRoster()
const id = useId()
const SHOWN = 8

onMounted(() => {
  if (!roster.roster && roster.status !== 'loading') roster.load(useAuth().token)
})

const members = computed(() => membersOf(roster.roster))
const team = computed(() => readTeam(props.value, docket.find))
const typed = ref('')
const at = ref(0)
const closed = ref(false)
const matches = computed(() => {
  const there = new Set([...team.value.map((x) => x.text), ...props.taken])
  return suggest(members.value, typed.value).filter((m) => !there.has(`<@${m.id}>`))
})
const list = computed(() => (closed.value ? [] : matches.value.slice(0, SHOWN)))

const pauldron = (company) => {
  const x = docket.emoji[docket.engine.COART['co' + company]]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.webp?size=48` : null
}
const save = (entries) => emit('change', entries.map((x) => x.text).join(', '))
function add(text) {
  const there = new Set(team.value.map((x) => x.text))
  const fresh = readTeam(text, docket.find).filter((x) => !there.has(x.text))
  typed.value = ''
  at.value = 0
  if (fresh.length) save(props.single ? fresh.slice(0, 1) : [...team.value, ...fresh].slice(0, props.max || undefined))
}
const pick = (m) => add(`<@${m.id}>`)
const remove = (i) => save(team.value.filter((_, j) => j !== i))

function input(event) {
  typed.value = event.target.value
  at.value = 0
  closed.value = false
}
function key(event) {
  const n = list.value.length
  if (event.key === 'Enter' && typed.value.trim()) {
    event.preventDefault()
    if (n) pick(list.value[at.value])
    else add(typed.value)
  } else if (n && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    event.preventDefault()
    at.value = (at.value + (event.key === 'ArrowDown' ? 1 : n - 1)) % n
  } else if (n && event.key === 'Escape') {
    event.stopPropagation()
    closed.value = true
  } else if (event.key === 'Backspace' && !typed.value && team.value.length) remove(team.value.length - 1)
}
// What is left in the field is not lost: the one member it can mean, else the text itself.
function leave() {
  if (!typed.value.trim()) return
  if (matches.value.length === 1) pick(matches.value[0])
  else add(typed.value)
}
</script>

<template>
  <div class="dk-team">
    <ul v-if="team.length" class="dk-team-list" :aria-label="label">
      <li v-for="(x, i) in team" :key="x.text">
        <img v-if="pauldron(x.company)" :src="pauldron(x.company)" alt="" loading="lazy" decoding="async" />
        <span>{{ x.name }}</span>
        <button type="button" :aria-label="`Remove ${x.name}`" @click="remove(i)">×</button>
      </li>
    </ul>
    <div v-if="!(single && team.length) && !(max && team.length >= max)" class="dk-team-field">
      <input
        class="field-forge"
        role="combobox"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-label="label"
        :aria-expanded="list.length > 0"
        :aria-controls="id"
        :aria-activedescendant="list.length ? `${id}-${at}` : undefined"
        :value="typed"
        :placeholder="team.length ? 'Add another name' : ask"
        @input="input"
        @keydown="key"
        @blur="leave"
      />
      <ul v-show="list.length" :id="id" class="dk-team-menu" role="listbox" :aria-label="`${label}: suggestions`">
        <!-- mousedown keeps the focus in the field, so a click picks before the field is left -->
        <li
          v-for="(m, i) in list"
          :id="`${id}-${i}`"
          :key="m.id"
          role="option"
          :aria-selected="i === at"
          @mousedown.prevent
          @mousemove="at = i"
          @click="pick(m)"
        >
          <img v-if="pauldron(m.company)" :src="pauldron(m.company)" alt="" decoding="async" />
          <span>{{ m.name }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.dk-team {
  display: grid;
  gap: 0.5rem;
}
.dk-team-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dk-team-list > li {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  padding-left: 0.6rem;
  border: 1px solid color-mix(in srgb, var(--color-drake) 38%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-drake) 9%, transparent);
  color: var(--color-bone);
  font-size: var(--text-sm);
}
.dk-team-list span,
.dk-team-menu span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dk-team img {
  flex: none;
  width: 1.35rem;
  height: 1.35rem;
  object-fit: contain;
}
.dk-team-list button {
  flex: none;
  width: 2rem;
  min-width: var(--tap);
  height: 2rem;
  min-height: var(--tap);
  color: var(--color-pewter);
  font-size: var(--text-base);
  cursor: pointer;
}
.dk-team-field {
  position: relative;
}
.dk-team-field input {
  width: 100%;
  font-size: max(16px, var(--text-base));
}
.dk-team-menu {
  position: absolute;
  z-index: 20;
  inset: calc(100% + 0.25rem) 0 auto;
  max-height: 20rem;
  overflow-y: auto;
  margin: 0;
  padding: 0.3rem;
  list-style: none;
  border: 1px solid color-mix(in srgb, var(--color-drake) 45%, transparent);
  border-radius: var(--radius-md);
  background: var(--color-obsidian);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6);
}
.dk-team-menu > li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: var(--tap);
  padding: 0.45rem 0.6rem;
  border-radius: var(--radius-sm, 4px);
  color: var(--color-pewter);
  font-size: var(--text-sm);
  cursor: pointer;
}
.dk-team-menu > li[aria-selected='true'] {
  background: color-mix(in srgb, var(--color-drake) 16%, transparent);
  color: var(--color-bone);
}
@media (hover: hover) and (pointer: fine) {
  .dk-team-list button:hover {
    color: var(--color-bone);
  }
}
</style>
