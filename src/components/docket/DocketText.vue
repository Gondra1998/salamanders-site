<script setup>
// Catalogue text with its {EmojiName} tokens drawn as the guild's emoji. The ids come from the server
// (docketReference.js); an emoji it does not know is left out rather than shown as a code. No v-html. With marks, Discord's
// **bold** and __underline__ too (a detail view's rule texts, as the guild post writes them). A bold name with a card or tab of
// its own links there, in blue; other bold stays bright: blue is only what can be clicked (user, 2026-12-24).
import { computed } from 'vue'
import { useDocket } from '../../stores/docket'
import { OURS } from '../../lib/docket/discord'
import { NAVG } from '../../lib/docket/catalogue'
import { ALL } from '../../lib/docket/rules'

// links: false draws a name bold only, where the line above links it already (the Requirements' plain lines; user, 2026-12-24)
// tabs: false links cards only, never a tab (a card's checks; user, 2026-12-25). skip: names a line above linked already, bold only here (a card's Gameplay Requirements; user, 2026-12-25)
const props = defineProps({
  text: { type: String, default: '' },
  marks: { type: Boolean, default: false },
  links: { type: Boolean, default: true },
  tabs: { type: Boolean, default: true },
  skip: { type: Array, default: () => [] },
})
const docket = useDocket()

// by name: a card ('#key', its hash opens it) or a tab; the posts name some short, so these by hand. The Reclusiam goes to its ranks:
// every text names it for its members and ranks (user, 2026-12-24)
const TERMS = new Map([
  ...NAVG.flatMap(([, tabs]) => tabs).map(([id, n]) => [n.toLowerCase(), '/docket/' + id]), // a later tab of one name wins: the accolades'
  ...ALL.filter((a) => !a.in).map((a) => [a.n.toLowerCase(), '#' + a.k]),
  ...Object.entries({
    judiciar: '#rkJudiciarChaplain',
    biologis: '#rkApothecaryBiologis',
    chaplain: '/docket/rkreclusiam',
    reclusiam: '/docket/rkreclusiam',
    librarius: '/docket/librarium',
    mechanicus: '/docket/rkarmoury',
    'promethean accolades': '/docket/promethean',
  }),
])
const termTo = (t) => TERMS.get(t.trim().toLowerCase())

const SPLIT = /(\{\w+\})/
const SPLIT_MARKS = /(\{\w+\}|\*\*[^*]+\*\*|__[^_]+__|\[[^\]]+\]\(_\w+\))/
const parts = computed(() =>
  props.text.split(props.marks ? SPLIT_MARKS : SPLIT).flatMap((p) => {
    // with marks, [label](_key): a guild post from links.js, opened outside; left as its label where the key is unknown
    const post = props.marks && /^\[([^\]]+)\]\((_\w+)\)$/.exec(p)
    if (post) return [docket.links?.[post[2]] ? { text: post[1], href: docket.links[post[2]] } : { text: post[1] }]
    const m = props.marks && /^(\*\*|__)(.+)\1$/.exec(p)
    const to = props.links && m?.[1] === '**' && !props.skip.includes(m[2].trim().toLowerCase()) && termTo(m[2])
    if (to && !props.tabs && !to.startsWith('#')) return [{ text: m[2], tag: 'b' }]
    if (to) return [{ text: m[2], to: to.startsWith('#') ? { hash: to } : to }]
    if (m) return [{ text: m[2], tag: m[1] === '**' ? 'b' : 'u' }]
    const name = /^\{(\w+)\}$/.exec(p)?.[1]
    if (!name) return p ? [{ text: p }] : []
    // our own first, as the posts (user, 2026-12-23); but the page shows the other server's Absolute, never our zAbsolute (user, 2026-12-26)
    const e = (name !== 'AbsoluteDifficulty' && docket.emoji[OURS[name]]) || docket.emoji[name]
    return e ? [{ src: `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? 'gif' : 'webp'}?size=48`, name }] : []
  }),
)
</script>

<template>
  <span class="dk-text"
    ><template v-for="(p, i) in parts" :key="i"
      ><img v-if="p.src" class="dk-emoji" :src="p.src" :alt="p.name" loading="lazy" decoding="async" /><a
        v-else-if="p.href"
        class="dk-term"
        :href="p.href"
        target="_blank"
        rel="noopener"
        >{{ p.text }} ↗</a
      ><RouterLink v-else-if="p.to" class="dk-term" :to="p.to">{{ p.text }}</RouterLink
      ><component :is="p.tag" v-else-if="p.tag">{{ p.text }}</component
      ><template v-else>{{ p.text }}</template></template
    ></span
  >
</template>

<style scoped>
.dk-text {
  white-space: pre-line;
}
.dk-term {
  font-weight: 700;
  color: var(--color-cobalt);
  text-decoration: none;
}
.dk-term:focus-visible {
  text-decoration: underline;
  text-underline-offset: 2px;
}
@media (hover: hover) and (pointer: fine) {
  .dk-term:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}
.dk-emoji {
  display: inline-block;
  width: 1.25em;
  height: 1.25em;
  vertical-align: -0.25em;
  margin: 0 0.1em;
  object-fit: contain;
}
</style>
