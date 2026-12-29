<script setup>
// "Discord banner": draws the profile banner from the rack (lib/docket/banner.js), previews it, and downloads the PNG.
import { onBeforeUnmount, ref } from 'vue'
import { useDocket } from '../../stores/docket'
import { useAuth } from '../../stores/auth'
import { drawBanner } from '../../lib/docket/banner'
import { pictureOf } from './pictures'

const props = defineProps({ worn: { type: Array, required: true } })
const docket = useDocket()
const dialog = ref(null)
const url = ref('')
const note = ref('')
const busy = ref(false)

const icon = (name) => {
  const x = name && docket.emoji[name]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.webp?size=96` : null // a canvas draws a still anyway
}
async function make() {
  busy.value = true
  note.value = ''
  try {
    const e = docket.engine
    const { blob, missing } = await drawBanner({
      worn: props.worn,
      me: { ...docket.record._me, rank: e.rankLine(), name: docket.me?.name || useAuth().member?.username },
      ribbon: (k) => e.RIBG[k],
      held: (k) => e.nHeld(k),
      icon,
      picture: pictureOf, // a rank's icon kept with the page
    })
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = URL.createObjectURL(blob)
    if (missing) note.value = `${missing} ${missing === 1 ? "icon wouldn't" : "icons wouldn't"} load here and ${missing === 1 ? 'is' : 'are'} left off.`
    dialog.value.showModal()
  } catch {
    note.value = "Couldn't make the banner here."
  } finally {
    busy.value = false
  }
}
onBeforeUnmount(() => url.value && URL.revokeObjectURL(url.value))
</script>

<template>
  <div class="bn">
    <button type="button" class="btn-ghost btn-sm" aria-haspopup="dialog" :disabled="busy || !worn.length" @click="make">
      {{ busy ? 'Drawing…' : 'Discord banner' }}
    </button>
    <p v-if="note && !url" class="bn-note" role="status">{{ note }}</p>
    <dialog ref="dialog" class="bn-dialog surface" aria-labelledby="bn-title">
      <div class="bn-head">
        <h2 id="bn-title">Discord banner</h2>
        <button type="button" class="btn-ghost btn-sm" @click="dialog.close()">Close</button>
      </div>
      <p class="bn-note">
        A profile banner from your rack. It draws only what your Discord roles confirm, with your rank and company; an accolade you marked earned without its
        role is left out. Discord covers the lower left with your avatar.
      </p>
      <div class="bn-view">
        <img v-if="url" :src="url" alt="Preview of your Discord banner" />
        <span class="bn-avatar" aria-hidden="true">Avatar</span>
      </div>
      <p v-if="note" class="bn-note" role="status">{{ note }}</p>
      <div class="bn-actions">
        <a class="btn-ember btn-md" :href="url" download="salamanders-service-record-banner.png">Download PNG</a>
      </div>
    </dialog>
  </div>
</template>

<style scoped>
.bn {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
}
.bn-note {
  margin: 0;
  color: var(--color-smoke);
  font-size: var(--text-sm);
}
.bn-dialog {
  width: min(52rem, calc(100vw - 2rem));
  margin: auto;
  padding: 1.2rem;
  border-radius: var(--radius-md);
  color: var(--color-bone);
}
.bn-dialog[open] {
  animation: bn-in var(--dur-view) var(--ease-forge);
}
.bn-dialog::backdrop {
  background: rgba(5, 10, 8, 0.7);
}
@keyframes bn-in {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
.bn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.bn-head h2 {
  margin: 0;
  font-family: var(--font-display);
  text-transform: uppercase;
  font-size: var(--text-xl);
}
.bn-view {
  position: relative;
  margin: 0.8rem 0;
  overflow: hidden;
  border: 1px solid var(--color-ash);
  border-radius: var(--radius-sm);
  line-height: 0;
}
.bn-view img {
  display: block;
  width: 100%;
  aspect-ratio: 17 / 6;
  border-radius: var(--radius-sm);
}
/* where Discord puts the avatar, as in the standalone tool's preview */
.bn-avatar {
  position: absolute;
  left: 2%;
  top: 52%;
  width: 30%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 2px dashed rgba(241, 237, 226, 0.75);
  background: rgba(5, 10, 8, 0.55);
  color: var(--color-pewter);
  line-height: 1;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
}
.bn-actions {
  display: flex;
  justify-content: flex-end;
}
@media (prefers-reduced-motion: reduce) {
  .bn-dialog[open] {
    animation: none;
  }
}
</style>
