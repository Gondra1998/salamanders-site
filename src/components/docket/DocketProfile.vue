<script setup>
// Who the record belongs to, beside the ribbon rack: their Discord picture, name, rank, company, the
// honours earned and under way, and the Draconis medals. No total: nobody can hold every company's, specialty's and rung's honours at once.
import { computed } from 'vue'
import { useAuth } from '../../stores/auth'
import { useDocket } from '../../stores/docket'
import { ALL } from '../../lib/docket/rules'

const auth = useAuth()
const docket = useDocket()

// the name the guild shows; the account name until the server could read it
const name = computed(() => docket.me?.name || auth.member?.username || '')
const rank = computed(() => docket.rules.topRank())
const company = computed(() => docket.engine.coRib())
// the roster's picture is a 64px one for lists; this circle is 88px, on a sharp screen twice that
const avatar = computed(() => docket.me?.avatar?.replace('?size=64', '?size=256'))
// without a Discord picture: the company's emblem, else the rank's, else the initial
const emblem = computed(() => {
  const x = docket.emoji[company.value?.e] || docket.emoji[rank.value?.e]
  return x ? `https://cdn.discordapp.com/emojis/${x.id}.webp?size=128` : null
})

// The honours: every accolade that counts (not tracked steps, ranks or deeds).
const honours = ALL.filter((a) => !a.track && !a.act)
const tally = computed(() => {
  const by = { earned: 0, prog: 0 }
  for (const a of honours) {
    const s = docket.rules.status(a)
    if (s in by) by[s]++
  }
  return by
})
const MEDALS = ALL.filter((a) => a.nocheck && a.k.startsWith('dm'))
const medals = computed(() => MEDALS.reduce((n, a) => n + (docket.record[a.k]?.n || 0), 0))
</script>

<template>
  <section class="pf" aria-label="Profile">
    <div class="pf-who">
      <span class="pf-emblem" aria-hidden="true">
        <img v-if="avatar" class="pf-avatar" :src="avatar" alt="" decoding="async" />
        <img v-else-if="emblem" :src="emblem" alt="" decoding="async" />
        <template v-else>{{ name.slice(0, 1) }}</template>
      </span>
      <div class="pf-id">
        <h2 class="pf-name" :class="{ long: name.length > 12 }">{{ name }}</h2>
        <p v-if="rank" class="pf-rank">{{ rank.n }}</p>
        <p v-if="company" class="pf-co">{{ company.n }}</p>
      </div>
    </div>
    <div class="pf-stats">
      <p>
        <span class="pf-n">{{ tally.earned }}</span> <span class="pf-label">Honours earned</span>
      </p>
      <p class="is-prog">
        <span class="pf-n">{{ tally.prog }}</span> <span class="pf-label">In progress</span>
      </p>
      <p class="is-medals">
        <span class="pf-n">{{ medals }}</span> <span class="pf-label">Draconis medals</span>
      </p>
    </div>
  </section>
</template>

<style scoped>
.pf {
  display: grid;
  align-content: center;
  gap: 1.1rem;
  min-width: 0;
}
.pf p {
  margin: 0;
}
.pf-who {
  display: flex;
  align-items: center;
  gap: 1.1rem;
  padding-bottom: 1.1rem;
  border-bottom: 1px solid var(--color-ash);
}
.pf-emblem {
  flex: none;
  display: grid;
  place-items: center;
  width: 5.5rem;
  height: 5.5rem;
  border: 1px solid var(--color-gold);
  border-radius: 50%;
  background: var(--color-obsidian);
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  text-transform: uppercase;
  color: var(--color-gold);
}
.pf-emblem img {
  width: 68%;
  height: 68%;
  object-fit: contain;
}
.pf-emblem .pf-avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.pf-id {
  min-width: 0;
}
.pf-name {
  margin: 0;
  overflow-wrap: anywhere;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  font-weight: 700;
  line-height: 1.15;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  color: var(--color-bone);
}
/* guild names carry the rank ("Firedrake Ancient …"), up to 32 characters: two lines, three on a phone */
.pf-name.long {
  font-size: var(--text-xl);
  text-wrap: balance;
}
.pf-rank {
  font-weight: 600;
  color: var(--color-gold);
}
.pf-co {
  font-size: var(--text-sm);
  color: var(--color-pewter);
}
.pf-stats {
  display: grid;
  grid-template-columns: repeat(3, auto);
  justify-content: space-between;
}
.pf-stats p + p {
  padding-left: 1rem;
  border-left: 1px solid var(--color-ash);
}
.pf-n,
.pf-label {
  display: block;
}
.pf-n {
  font-weight: 700;
  font-family: var(--font-display);
  font-size: var(--text-2xl);
  line-height: 1.2;
  color: var(--color-gold);
}
.pf-label {
  font-size: max(var(--text-xs), var(--text-floor));
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--color-pewter);
}
.is-prog .pf-n {
  color: var(--color-drake);
}
.is-medals .pf-n {
  color: var(--color-ember);
}
</style>
