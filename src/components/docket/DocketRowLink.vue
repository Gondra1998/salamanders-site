<script setup>
// A checklist row's report link, kept small: a chip that opens the link, or a quiet "+ Report link" button ("Continue
// report" where unfinished text waits). The field opens only to add or change it, across the row, and closes once the link
// is taken (or on Enter). Escape closes it too, and gives up what was typed.
import { nextTick, ref, useId } from 'vue'
import { computed } from 'vue'
import { channelOf, isLink as https, REPORTS } from '../../lib/docket/links'
import { typed } from '../../lib/docket/rules'
import DocketUrl from './DocketUrl.vue'

const props = defineProps({
  value: { type: String, default: '' },
  label: { type: String, required: true },
  fromPost: { type: Array, default: null }, // [name, url]: the granted post stands in while no link is pasted
  from: { type: String, default: '' }, // the channel its report is posted in (REPORTS), named in the help and checked
  what: { type: String, default: 'report' }, // what the link is: a report, or a build (its post in the Armoury)
  full: { type: Boolean, default: false }, // enough operations of its kind: greyed, nothing to add (user, 2026-12-24)
})
const where = computed(() => REPORTS[props.from])
const What = computed(() => props.what[0].toUpperCase() + props.what.slice(1))
const cont = computed(() => (props.what === 'report' ? 'Continue report' : `Continue ${props.what} link`))
// a Discord message link from another channel: said, not refused (a report may have been moved)
const elsewhere = computed(() => !!where.value && !!channelOf(props.value) && channelOf(props.value) !== where.value[1])
const emit = defineEmits(['change'])
const editing = ref(false)
const help = useId()
const root = ref(null)

async function open() {
  editing.value = true
  await nextTick()
  root.value?.querySelector('input')?.focus()
}
function take(v) {
  if (v !== props.value) emit('change', v)
  editing.value = false
}
// Closed by a key or Done, the field leaves the focus on the row: on the button in its place, or on the tick where the last
// report took its field along. Blurred first, or only some browsers would save what was typed.
async function close() {
  const row = root.value.closest('.dk-row') // none in a detail view's Operation details: there its own button takes it
  root.value.querySelector('input').blur()
  editing.value = false
  await nextTick()
  ;(row ? row.querySelector('.dk-rl button') || row.querySelector('.dk-tick') : root.value.querySelector('button, a'))?.focus()
}
// The field has its old text again before it is left, so that leaving it changes nothing.
function cancel() {
  root.value.querySelector('input').value = props.value
  close()
}
// Tab closes the field only with something typed: Done, where it leads, goes with the field then.
function onKey(e) {
  if (e.key !== 'Enter' && (e.key !== 'Tab' || e.shiftKey || e.target.value === props.value)) return
  e.preventDefault()
  close()
}
</script>

<template>
  <span ref="root" class="dk-rl" :class="{ editing }" @keydown.esc="editing && cancel()">
    <template v-if="editing">
      <DocketUrl
        :value="value"
        :placeholder="`Paste the ${what} link`"
        :aria-label="`${label}: ${what} link`"
        :aria-describedby="help"
        @change="take"
        @keydown="onKey"
      />
      <button type="button" class="dk-rl-btn" @click="close">Done</button>
      <small :id="help" class="dk-rl-help"
        ><template v-if="where"
          >From <a :href="where[2]" target="_blank" rel="noopener">{{ where[0] }} ↗</a>: right-click</template
        ><template v-else>In Discord, right-click</template> the {{ what === 'build' ? 'build’s post' : what }} (long-press on a phone) and choose Copy Message
        Link.</small
      >
    </template>
    <template v-else-if="https(value)">
      <a class="dk-rl-chip" :href="value.trim()" target="_blank" rel="noopener noreferrer">{{ What }} ↗</a>
      <small v-if="elsewhere" class="dk-rl-warn">Not in {{ where[0] }}</small>
      <button type="button" class="dk-rl-btn" :aria-label="`${label}: change the ${what} link`" @click="open">Edit</button>
    </template>
    <template v-else>
      <a v-if="fromPost" class="dk-rl-chip quiet" :href="fromPost[1]" target="_blank" rel="noopener">{{ fromPost[0] }} ↗</a>
      <button
        type="button"
        class="dk-rl-btn add"
        :class="{ pending: typed(value) }"
        :disabled="full && !typed(value)"
        :title="full && !typed(value) ? 'Enough of these: remove another report first' : typed(value) ? cont : `Add a ${what} link`"
        :aria-label="`${label}: ${typed(value) ? cont.toLowerCase() : `add a ${what} link`}`"
        @click="open"
      >
        <span class="dk-rl-pill">{{ typed(value) ? cont : `+ ${What} link` }}</span>
      </button>
    </template>
  </span>
</template>

<style scoped>
.dk-rl {
  display: inline-flex;
  flex-wrap: wrap; /* a long post name and the add button stack rather than overlap */
  align-items: center;
  justify-content: flex-end;
  gap: 0.15rem;
  min-width: 0;
}
.dk-rl.editing {
  grid-column: 1 / -1;
  display: flex;
  gap: 0.5rem;
  padding: 0 0 0.6rem 1.7rem;
}
.dk-rl.editing {
  flex-wrap: wrap;
}
.dk-rl.editing > :deep(.dk-url) {
  flex: 1 1 auto;
}
.dk-rl-warn {
  color: var(--color-ember-light);
  font-size: max(var(--text-xs), var(--text-floor));
}
.dk-rl-help a {
  color: var(--color-drake);
}
.dk-rl-help {
  flex-basis: 100%;
  color: var(--color-faint);
  font-size: max(var(--text-xs), var(--text-floor));
}
.dk-rl-chip,
.dk-rl-btn {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  padding: 0 0.55rem;
  border: 0;
  background: none;
  font: inherit;
  font-size: var(--text-sm);
  white-space: nowrap;
  cursor: pointer;
  transition: color var(--dur-state) var(--ease-forge);
}
.dk-rl-chip {
  color: var(--color-cobalt);
}
.dk-rl-chip.quiet {
  color: color-mix(in srgb, var(--color-cobalt) 65%, var(--color-smoke));
  /* a post's name can be long ("Draconis Medals since October 2025"): it wraps rather than run over the row's text */
  min-width: 0;
  white-space: normal;
  text-align: right;
}
.dk-rl-btn {
  color: var(--color-faint);
}
/* the button keeps a finger's height; the pill inside is what shows: a dashed drake outline, waiting for a link */
.dk-rl-btn.add:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.dk-rl-btn.add {
  padding: 0 0 0 0.4rem;
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.06em;
  color: color-mix(in srgb, var(--color-drake) 72%, var(--color-smoke));
}
.dk-rl-pill {
  padding: 0.22rem 0.6rem;
  border: 1px dashed color-mix(in srgb, var(--color-drake) 45%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-drake) 6%, transparent);
  transition:
    border-color var(--dur-state) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge);
}
.dk-rl-btn.add:focus-visible .dk-rl-pill {
  border-style: solid;
  border-color: var(--color-drake);
}
@media (hover: hover) and (pointer: fine) {
  .dk-rl-btn:hover,
  .dk-rl-chip.quiet:hover {
    color: var(--color-bone);
  }
  .dk-rl-chip:not(.quiet):hover {
    color: var(--color-bone);
  }
  .dk-rl-btn.add:hover .dk-rl-pill {
    border-style: solid;
    border-color: color-mix(in srgb, var(--color-drake) 80%, transparent);
    background: color-mix(in srgb, var(--color-drake) 12%, transparent);
  }
}
</style>
