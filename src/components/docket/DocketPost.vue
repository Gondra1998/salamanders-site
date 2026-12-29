<script setup>
// The text the Docket writes for Discord (an application, a post, a runs table, the honours list), one box per message,
// editable before copying. Copy answers on the button itself.
import { computed, nextTick, ref, watch } from 'vue'
import { useDocket } from '../../stores/docket'
import { limitOf, splitMessage } from '../../lib/docket/discord'

const props = defineProps({
  title: { type: String, default: '' },
  hint: { type: String, default: '' },
  texts: { type: Array, default: () => [] }, // one string per Discord message; empty closes the dialog
})
const emit = defineEmits(['close'])

const dialog = ref(null)
const drafts = ref([])
const copied = ref(-1)
// an application without a command to ping (no company, no specialty): who gets the @ varies, so it is asked here
const CMD = /^(\*\*Command Designation\*\* :).*$/m
const askCmd = ref(false)
const cmd = ref('')
const setCmd = (v) => {
  cmd.value = v
  drafts.value = drafts.value.map((d) => d.replace(CMD, (_, head) => head + ' ' + v.trim()))
}

watch(
  () => props.texts,
  async (texts) => {
    drafts.value = [...texts]
    copied.value = -1
    askCmd.value = texts.some((t) => /^\*\*Command Designation\*\* : *$/m.test(t))
    cmd.value = ''
    await nextTick()
    if (!dialog.value) return
    if (texts.length && !dialog.value.open) dialog.value.showModal()
    else if (!texts.length && dialog.value.open) dialog.value.close()
  },
  { immediate: true },
)

async function copy(i, el) {
  try {
    await navigator.clipboard.writeText(drafts.value[i])
    copied.value = i
    setTimeout(() => copied.value === i && (copied.value = -1), 2000)
  } catch {
    el?.select()
  }
}
// over the limit: the member chooses to split the message, or says they have Nitro (kept, even if Discord says not)
const docket = useDocket()
const nitro = computed(() => !!docket.record?._me?.nitro)
const max = computed(() => limitOf(nitro.value))
const num = (n) => n.toLocaleString('en')
const limit = (t) =>
  t.length > max.value ? `${num(t.length)} characters: over Discord's ${num(max.value)} limit` : `${num(t.length)} of ${num(max.value)} characters`
const nitroHelps = (t) => !nitro.value && t.length <= limitOf(true)
const split = (i) => drafts.value.splice(i, 1, ...splitMessage(drafts.value[i], max.value))
const haveNitro = () =>
  docket.edit('_me', (m) => {
    m.nitro = true
    m.nitroSaid = true
  })
</script>

<template>
  <dialog ref="dialog" class="dk-post surface" :aria-label="title" @close="emit('close')">
    <header class="dk-post-head">
      <h2>{{ title }}</h2>
      <button type="button" class="btn-ghost btn-sm" @click="dialog.close()">Close</button>
    </header>
    <p v-if="hint" class="dk-post-hint">{{ hint }}</p>
    <label v-if="askCmd" class="dk-post-cmd">
      <span>Command designation: who should get the @ for this post?</span>
      <input class="field-forge" :value="cmd" placeholder="@Command role or @name" @input="setCmd($event.target.value)" />
    </label>
    <div v-for="(_, i) in drafts" :key="i" class="dk-post-msg">
      <textarea v-model="drafts[i]" class="field-forge" rows="10" :aria-label="`Message ${i + 1}`"></textarea>
      <div class="dk-post-row">
        <span class="dk-post-len" :class="{ over: drafts[i].length > max }">{{ limit(drafts[i]) }}</span>
        <button
          type="button"
          class="btn-ember btn-md dk-copy"
          :class="{ done: copied === i }"
          @click="copy(i, $event.target.closest('.dk-post-msg').querySelector('textarea'))"
        >
          <span>{{ copied === i ? 'Copied' : drafts.length > 1 ? `Copy message ${i + 1}` : 'Copy text' }}</span>
        </button>
      </div>
      <div v-if="drafts[i].length > max" class="dk-post-over" role="alert">
        <span>{{ nitroHelps(drafts[i]) ? 'Discord will not send this. Split it, or do you have Nitro?' : 'Discord will not send this. Split it?' }}</span>
        <button type="button" class="btn-drake btn-sm" @click="split(i)">Split into {{ splitMessage(drafts[i], max).length }} messages</button>
        <button v-if="nitroHelps(drafts[i])" type="button" class="btn-ghost btn-sm" @click="haveNitro">I have Nitro (4,000)</button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.dk-post {
  width: min(44rem, calc(100vw - 2rem));
  margin: auto;
  max-height: calc(100dvh - 2rem);
  padding: 1.2rem;
  border-radius: var(--radius-md);
  color: var(--color-bone);
}
.dk-post[open] {
  animation: dk-in var(--dur-view) var(--ease-forge);
}
.dk-post::backdrop {
  background: rgba(5, 10, 8, 0.7);
}
@keyframes dk-in {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
.dk-post-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.dk-post-head h2 {
  margin: 0;
  font-family: var(--font-display);
  text-transform: uppercase;
  font-size: var(--text-xl);
}
.dk-post-hint {
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.dk-post-cmd {
  display: grid;
  gap: 0.35rem;
  margin-top: 0.8rem;
  font-size: var(--text-sm);
  color: var(--color-pewter);
}
.dk-post-msg {
  display: grid;
  gap: 0.5rem;
  margin-top: 0.8rem;
}
.dk-post-msg textarea {
  width: 100%;
  font-family: var(--font-mono);
  font-size: max(16px, var(--text-sm));
  resize: vertical;
}
.dk-post-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.dk-post-len {
  font-family: var(--font-mono);
  font-size: max(var(--text-xs), var(--text-floor));
  color: var(--color-faint);
}
.dk-post-len.over {
  color: var(--color-ember-light);
}
.dk-post-over {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.8rem;
  color: var(--color-bone);
  font-size: var(--text-sm);
}
.dk-copy span {
  transition: filter var(--dur-state) var(--ease-forge);
}
@media (prefers-reduced-motion: reduce) {
  .dk-post[open] {
    animation: none;
  }
}
</style>
