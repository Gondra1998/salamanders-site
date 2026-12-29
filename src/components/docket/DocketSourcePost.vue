<script setup>
// The card's requirements post, shown from the Legion Archive inside the card, so the rules and the ticks sit in one
// place. Found through the card's requirements link: a message link shows that message, a thread link the thread.
// The archive loads when this is shown (the card is open), with the same sign-in as /accolades. It takes room only
// when the post is there: otherwise the card's Requirements post link is the way to it.
// With text (lib/docket/posts.js) it shows that instead, and the archive is not asked. A fallback (the Docket's own
// summary) shows only while the archive has no post for the link: signed out, still loading, or not archived.
// The checks slot is the card's ticks: inside a text at its CHECKS mark, above an archive post (and there without one).
import { computed, h, ref, watch } from 'vue'
import { useAuth } from '../../stores/auth'
import { useArchive } from '../../stores/archive'
import { useDocket } from '../../stores/docket'
import { BELOW, CARD, CHECKS, linkCards } from '../../lib/docket/posts'
import { parse } from '../../lib/archive/markdown'
import { dropDeadLines } from '../../lib/archive/prune'
import { classifyHref, emojiFile, attachmentFile, mentionLabel } from '../../lib/archive/model'
import ArchiveMarkdown from '../archive/ArchiveMarkdown'
import ArchiveImage from '../archive/ArchiveImage.vue'

const props = defineProps({
  href: { type: String, default: '' },
  text: { type: String, default: '' },
  fallback: { type: String, default: '' },
  self: { type: String, default: '' }, // the card showing the post: it links every other card it names
})
const auth = useAuth()
const archive = useArchive()
const docket = useDocket()

watch(
  () => [auth.signedIn, archive.status],
  () => !props.text && auth.signedIn && archive.status === 'idle' && archive.load(auth.token),
  { immediate: true },
)

// { col, entry, msgId, to } for the link, or null when the archive doesn't hold it.
const found = computed(() => {
  if (props.text || archive.status !== 'ready') return null
  const r = classifyHref(props.href, archive.archive)
  if (r.kind !== 'route') return null
  const [, key, threadId] = r.to.path.split('/')
  const col = archive.archive.collections.get(key)
  const entry = col?.threads.get(threadId)
  if (!entry) return null
  return { col, entry, msgId: r.to.hash.replace('#m-', '') || null, to: r.to }
})

const shown = computed(() => props.text || (found.value ? '' : props.fallback))
const kind = (href) => (href.startsWith(CARD) ? 'route' : classifyHref(href, archive.archive).kind)
// an emoji the server does not know is left out, as in DocketText
const withEmoji = (text) =>
  text.replace(/\{(\w+)\} ?/g, (_, name) => {
    const x = docket.emoji[name]
    return x ? `<${x.animated ? 'a' : ''}:${name}:${x.id}> ` : ''
  })
// a post's opening lore (its quoted lines before the first heading) folds behind Read more past LORE_SHUT characters:
// the fold shows about 400, so only lore with a good deal more is folded, never one for a few words
const LORE_SHUT = 750
const loreOpen = ref(false)
const splitLore = (text) => {
  const m = /^(?:>[^\n]*\n)+/.exec(text)
  return m && m[0].length > LORE_SHUT ? [m[0], text.slice(m[0].length)] : ['', text]
}
const messages = computed(() => {
  if (shown.value)
    return withEmoji(linkCards(shown.value, props.self) + '\n') // the ticks may be the last line
      .split(CHECKS)
      .map((part, id) => {
        const [lore, rest] = id ? ['', part] : splitLore(part)
        return {
          m: { id },
          lore: lore && parse(lore, { oneLine: true }),
          ast: parse(rest, { oneLine: true }),
          attachments: [],
        }
      })
  if (!found.value) return []
  const { entry, msgId } = found.value
  const picked = msgId ? entry.messages.filter((m) => m.id === msgId) : entry.messages
  return picked
    .map((m) => ({
      m,
      ast: dropDeadLines(parse(linkCards(m.content ?? '', props.self), { oneLine: true }), kind),
      attachments: m.attachments ?? [],
    }))
    .filter(({ ast, attachments }) => ast.some((n) => n.type !== 'blank') || attachments.length)
})

// "(see below)": to this post's Modifier Requirements heading
const toModifiers = (e) => {
  e.preventDefault()
  const at = [...e.currentTarget.closest('.dk-post').querySelectorAll('.md-h')].find((x) => /Modifier/.test(x.textContent))
  if (!at) return
  at.tabIndex = -1
  at.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  at.focus({ preventScroll: true })
}

const ctx = computed(() => ({
  link: (href) => {
    if (href === BELOW) return { kind: 'jump', onClick: toModifiers }
    // another card (in an archive post too, from linkCards): Docket.vue opens the one the hash names
    if (href.startsWith(CARD)) return { kind: 'route', to: { hash: '#' + href.slice(CARD.length) } }
    // a post on the guild opens in Discord
    if (shown.value) {
      return href.startsWith('https://discord.com/channels/') ? { kind: 'external', href } : { kind: 'text' }
    }
    const r = classifyHref(href, archive.archive)
    return r.kind === 'unaccounted' ? { kind: 'text' } : r
  },
  emoji: (n) => {
    if (shown.value)
      return h('img', {
        class: 'dk-emoji',
        src: `https://cdn.discordapp.com/emojis/${n.id}.${n.animated ? 'gif' : 'webp'}?size=48`,
        alt: '',
        loading: 'lazy',
        decoding: 'async',
      })
    const file = emojiFile(found.value.col, n.id, n.animated)
    return file ? h(ArchiveImage, { collectionKey: found.value.col.key, file, alt: `:${n.name}:` }) : `:${n.name}:`
  },
  mention: (n) => mentionLabel(found.value.col, archive.archive, n),
}))
</script>

<template>
  <section v-if="found || shown || $slots.checks">
    <slot v-if="!shown" name="checks" />
    <div v-if="found || shown" class="dk-post">
      <div v-for="{ m, lore, ast, attachments } in messages" :key="m.id" class="dk-post-msg">
        <div v-if="m.id === 1 && $slots.checks" class="dk-post-checks"><slot name="checks" /></div>
        <template v-if="lore">
          <div class="dk-lore" :class="{ shut: !loreOpen }"><ArchiveMarkdown :nodes="lore" :ctx="ctx" /></div>
          <button type="button" class="dk-lore-more" :aria-expanded="loreOpen" @click="loreOpen = !loreOpen">
            {{ loreOpen ? 'Show less' : 'Read more' }}
          </button>
        </template>
        <ArchiveMarkdown :nodes="ast" :ctx="ctx" />
        <template v-for="att in attachments" :key="att.id ?? att.url">
          <ArchiveImage
            v-if="attachmentFile(found.col, att.url)"
            :collection-key="found.col.key"
            :file="attachmentFile(found.col, att.url)"
            :alt="att.filename ?? 'attachment'"
            kind="attachment"
          />
        </template>
      </div>
      <RouterLink v-if="found" :to="found.to" class="dk-link">{{ found.entry.thread.name }} in the archive →</RouterLink>
    </div>
  </section>
</template>

<style scoped>
/* shortcut: a compact copy of ArchiveThread's markdown look (scoped there); share it if that look changes */
/* a brass-framed plate, as the Legion Archive shows its posts: an honour, so the one warm frame in the card */
.dk-post {
  position: relative;
  padding: 1.1rem 1.1rem 0.9rem;
  border: 1px solid color-mix(in srgb, var(--color-averland) 22%, transparent);
  border-radius: var(--radius-md);
  background: rgba(0, 0, 0, 0.32);
  box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.55);
  color: var(--color-pewter);
  line-height: 1.6;
}
/* the brass inlay line along the top, cut like the archive's */
.dk-post::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 8%;
  right: 8%;
  height: 2px;
  background: linear-gradient(90deg, transparent, #7a4c12 12%, var(--color-averland) 50%, #7a4c12 88%, transparent);
}
.dk-post-checks {
  display: grid;
  gap: 1rem;
  margin: 0.2rem 0 1.2rem;
  padding: 0.9rem 0.9rem 0.6rem;
  border: 1px solid color-mix(in srgb, var(--color-drake) 38%, transparent);
  border-radius: var(--radius-md);
  background: color-mix(in srgb, var(--color-drake) 6%, transparent);
}
.dk-post-msg:not(:has(> .dk-post-checks)) + .dk-post-msg:not(:has(> .dk-post-checks)) {
  margin-top: 0.8rem;
  padding-top: 0.8rem;
  border-top: 1px solid rgba(253, 184, 37, 0.2);
}
.dk-link {
  color: var(--color-cobalt);
}
/* long lore: a few lines, fading out, until Read more */
.dk-lore.shut {
  max-height: 7.5em;
  overflow: hidden;
  mask-image: linear-gradient(to bottom, #000 55%, transparent);
}
.dk-lore-more {
  margin: 0.15rem 0 0.4rem;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-cobalt);
  font-size: var(--text-sm);
  cursor: pointer;
}
@media (hover: hover) and (pointer: fine) {
  .dk-lore-more:hover {
    text-decoration: underline;
  }
}
.dk-lore-more:focus-visible {
  outline: 2px solid var(--color-averland);
  outline-offset: 2px;
}
.dk-post > .dk-link {
  display: inline-block;
  margin-top: 0.6rem;
  font-size: var(--text-sm);
}
:deep(.dk-emoji) {
  display: inline-block;
  width: 1.35em;
  height: 1.35em;
  vertical-align: -0.3em;
  object-fit: contain;
}
:deep(.md-h) {
  scroll-margin-top: 6rem; /* "(see below)" lands clear of the sticky bar */
  font-family: var(--font-display);
  font-weight: 700;
  line-height: 1.15;
  margin: 1rem 0 0.4rem;
  color: var(--color-averland);
}
:deep(.md-h1) {
  font-size: 1.3rem;
  text-transform: uppercase;
}
:deep(.md-h2) {
  font-size: 1.12rem;
  text-transform: uppercase;
}
:deep(.md-h3) {
  font-size: 1rem;
  color: var(--color-bone);
}
:deep(.md > :first-child) {
  margin-top: 0;
}
:deep(.md-line) {
  margin: 0.15rem 0;
}
:deep(.md-blank) {
  height: 0.6rem;
}
:deep(.md-sub) {
  font-family: var(--font-mono);
  font-size: 0.74rem;
  color: var(--color-smoke);
}
/* the posts bold nearly every value: only a line's label stays bold, the rest stands out by colour */
:deep(strong) {
  color: var(--color-bone);
  font-weight: 500;
}
:deep(li > .md-line > strong:first-child),
:deep(.md-line > strong:only-child) {
  font-weight: 700;
}
/* a modifier's description after its name (posts.js mod()): smaller, upright */
:deep(li > .md-line > strong + em:last-child) {
  font-size: 0.88em;
  font-style: normal;
}
:deep(.md-quote) {
  margin: 0.5rem 0;
  padding: 0.45rem 0.9rem;
  background: rgba(0, 0, 0, 0.3);
  border-left: 2px solid rgba(89, 214, 108, 0.55);
}
:deep(ul.md-list) {
  list-style: none;
  padding-left: 1.3rem;
  margin: 0.3rem 0;
}
:deep(ul.md-list > li) {
  position: relative;
}
/* forge marks, cooling with depth, as on the archive pages */
:deep(ul.md-list > li)::before {
  content: '';
  position: absolute;
  left: -1rem;
  top: 0.62em;
  width: 6px;
  height: 6px;
  transform: rotate(45deg);
  background: var(--color-ember);
  box-shadow: 0 0 6px rgba(255, 106, 43, 0.7);
}
:deep(ul.md-list ul.md-list > li)::before {
  background: #a0643a;
  box-shadow: none;
}
:deep(ol.md-list) {
  list-style: decimal;
  padding-left: 1.5rem;
  margin: 0.3rem 0;
}
/* links blue, as Discord draws them; the faint underline keeps them apart from the bold words, which are light too */
:deep(.md-link) {
  color: var(--color-cobalt);
  text-decoration: underline;
  text-decoration-color: color-mix(in srgb, var(--color-cobalt) 35%, transparent);
  text-underline-offset: 3px;
}
:deep(.md-ext)::after {
  content: '\2197';
  font-size: 0.75em;
  margin-left: 0.15em;
  color: var(--color-smoke);
}
:deep(.md-code) {
  font-family: var(--font-mono);
  font-size: 0.85em;
  background: rgba(0, 0, 0, 0.45);
  padding: 0 0.3em;
}
:deep(.md-pre) {
  font-family: var(--font-mono);
  font-size: 0.85rem;
  background: rgba(0, 0, 0, 0.5);
  padding: 0.7rem 0.9rem;
  overflow-x: auto;
}
:deep(.md-mention) {
  background: color-mix(in srgb, var(--role, #5865f2) 22%, transparent);
  color: var(--role, #c9cdfb);
  border-radius: 3px;
  padding: 0 0.25em;
  font-weight: 600;
}
:deep(.md-spoiler) {
  color: transparent;
  cursor: pointer;
  background: repeating-linear-gradient(135deg, #1d1b18 0 5px, #28231d 5px 10px);
}
:deep(.md-spoiler) * {
  visibility: hidden;
}
:deep(.md-spoiler.is-shown) {
  background: rgba(255, 255, 255, 0.06);
  color: inherit;
  cursor: auto;
}
:deep(.md-spoiler.is-shown) * {
  visibility: visible;
}
/* on a phone the ticks take the plate's full width: an operation and its link fit on one line */
@media (max-width: 640px) {
  .dk-post {
    padding-inline: 0.75rem;
  }
  .dk-post-checks {
    margin-inline: -0.75rem;
    padding-inline: 0.6rem;
    border-inline: 0;
    border-radius: 0;
  }
}
@media (hover: hover) and (pointer: fine) {
  :deep(.md-link:hover) {
    color: #fff;
    text-decoration-color: var(--color-cobalt);
  }
}
</style>
