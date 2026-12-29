<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { usePlanner } from '../stores/planner'
import { useAuth } from '../stores/auth'
import { usePerkCorrections } from '../stores/perkCorrections'
import { useNavLinks } from '../lib/useNavLinks'

const open = ref(false)
// Which bar menu is open: a group's label, 'profile', or null. One at a time.
const menu = ref(null)
const bar = ref(null)
const route = useRoute()
const router = useRouter()
const planner = usePlanner()
const auth = useAuth()
const corrections = usePerkCorrections()
const DISCORD = 'https://discord.gg/salamanders'

// Shared with the footer; see src/lib/useNavLinks.js.
const links = useNavLinks()

// The bar groups the flat list; the footer keeps it flat. Version History lives in the profile
// menu. A link no group names stays a link of its own, and a group with one link left is shown as that link.
const GROUPS = [
  { label: 'Forge', paths: ['/armoury', '/builds'] },
  { label: 'Chapter', paths: ['/companies', '/accolades', '/ranks', '/reliquarium'] },
]
// One line under each page in a group menu, in the words of the page's own header.
const BLURB = {
  '/armoury': 'Every weapon and its perk tree',
  '/builds': 'Builds the Chapter has posted',
  '/companies': 'The companies, sections and their brothers',
  '/accolades': 'The Legion Archive of accolades',
  '/ranks': 'What each rank requires',
  '/reliquarium': 'The Librarius, clips and artwork from the Legion',
}
const OWN = ['/history']
const entries = computed(() => {
  const out = []
  for (const l of links.value) {
    if (OWN.includes(l.to)) continue
    const g = GROUPS.find((x) => x.paths.includes(l.to))
    if (!g) out.push({ link: l })
    else if (!out.some((e) => e.group === g.label)) out.push({ group: g.label, links: links.value.filter((x) => g.paths.includes(x.to)) })
  }
  return out.map((e) => (e.group && e.links.length === 1 ? { link: e.links[0] } : e))
})
const history = computed(() => links.value.find((l) => l.to === '/history') ?? null)
// The Personal Docket is the member's profile page; the entry appears once its route exists.
const docket = computed(() => (router.hasRoute('docket') ? '/docket' : null))
const initial = computed(() => (auth.member?.username ?? '?').trim().charAt(0).toUpperCase() || '?')

const inPath = (to) => route.path === to || route.path.startsWith(`${to}/`)
const groupActive = (e) => e.links.some((l) => inPath(l.to))

function toggle(id) {
  menu.value = menu.value === id ? null : id
}
function onKey(e) {
  if (e.key !== 'Escape' || !menu.value) return
  const id = menu.value
  menu.value = null
  bar.value?.querySelector(`[data-menu="${id}"]`)?.focus()
}
function onPointer(e) {
  if (menu.value && !bar.value?.contains(e.target)) menu.value = null
}

// Close every menu on navigation.
watch(
  () => route.fullPath,
  () => {
    open.value = false
    menu.value = null
  },
)

onMounted(() => {
  corrections.load()
  document.addEventListener('keydown', onKey)
  document.addEventListener('pointerdown', onPointer)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('pointerdown', onPointer)
})
// auth.token reads storage and isn't reactive; auth.member is (sign-out clears it).
watch(
  () => auth.member,
  () => corrections.loadPrivileges(auth.token),
  { immediate: true },
)

// The nav title is the one place on the site people expect a hard reset —
// "take me back to a blank Perk Builder," not "resume whatever's loaded."
// Same-route clicks don't trigger a navigation at all by default, so a build
// applied from the library (or loaded from a share link) would otherwise
// just sit there forever once you're already on the page.
function freshPlanner() {
  planner.resetClass()
  if (route.path === '/planner' && Object.keys(route.query).length) {
    router.replace({ path: '/planner', query: {} })
  }
  open.value = false
}
function signOut() {
  menu.value = null
  auth.signOut()
}
</script>

<template>
  <header class="nav">
    <div ref="bar" class="nav-bar">
      <RouterLink to="/" class="brand" @click="open = false">
        <span class="brand-diamond" aria-hidden="true" />
        <span class="brand-text">Salamanders</span>
        <span class="brand-legion" aria-hidden="true">XVIII</span>
      </RouterLink>

      <nav class="nav-links" aria-label="Primary">
        <template v-for="e in entries" :key="e.group ?? e.link.to">
          <div v-if="e.group" class="nav-group">
            <button
              type="button"
              class="nav-link nav-trigger"
              :class="{ 'is-active': groupActive(e) }"
              :data-menu="e.group"
              :aria-expanded="menu === e.group"
              :aria-controls="`nav-menu-${e.group}`"
              @click="toggle(e.group)"
            >
              {{ e.group }}
              <svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
            </button>
            <transition name="drop">
              <ul v-if="menu === e.group" :id="`nav-menu-${e.group}`" class="nav-menu nav-menu-wide">
                <li v-for="l in e.links" :key="l.to">
                  <RouterLink
                    :to="l.to"
                    class="nav-menu-link"
                    :exact-active-class="l.section ? '' : 'is-active'"
                    :active-class="l.section ? 'is-active' : ''"
                    @click="l.to === '/planner' && freshPlanner()"
                  >
                    <span class="item-name">{{ l.label }}</span>
                    <span v-if="BLURB[l.to]" class="item-blurb">{{ BLURB[l.to] }}</span>
                  </RouterLink>
                </li>
              </ul>
            </transition>
          </div>
          <RouterLink
            v-else
            :to="e.link.to"
            class="nav-link"
            :exact-active-class="e.link.section ? '' : 'is-active'"
            :active-class="e.link.section ? 'is-active' : ''"
            @click="e.link.to === '/planner' && freshPlanner()"
          >
            {{ e.link.label }}
          </RouterLink>
        </template>
      </nav>

      <a class="btn-ember nav-cta" :href="DISCORD" target="_blank" rel="noopener"> Join </a>

      <RouterLink v-if="auth.signedIn && docket" :to="docket" class="docket-btn" active-class="is-active">
        <svg class="docket-icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2h10v12l-5-3-5 3z" /></svg>
        <span class="docket-label">Docket</span>
      </RouterLink>
      <div v-if="auth.signedIn" class="nav-group profile">
        <button
          type="button"
          class="profile-btn"
          data-menu="profile"
          :aria-expanded="menu === 'profile'"
          aria-controls="nav-menu-profile"
          @click="toggle('profile')"
        >
          <span class="sigil" aria-hidden="true">{{ initial }}</span>
          <span class="who">
            <span class="auth-name">{{ auth.member.username }}</span>
          </span>
          <svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
        </button>
        <transition name="drop">
          <div v-if="menu === 'profile'" id="nav-menu-profile" class="nav-menu nav-menu-profile">
            <ul class="profile-list">
              <li v-if="history">
                <RouterLink :to="history.to" class="nav-menu-link" active-class="is-active">{{ history.label }}</RouterLink>
              </li>
              <li><button type="button" class="nav-menu-link signout" @click="signOut">Sign out</button></li>
            </ul>
          </div>
        </transition>
      </div>
      <button v-else class="auth-btn auth-signin rm-fade" type="button" @click="auth.signIn()">Sign in</button>

      <button class="burger" :aria-expanded="open" aria-label="Toggle menu" @click="open = !open">
        <span :class="{ x: open }" />
        <span :class="{ x: open }" />
        <span :class="{ x: open }" />
      </button>
    </div>

    <transition name="sheet">
      <nav v-if="open" class="nav-mobile" aria-label="Mobile">
        <div v-if="auth.signedIn" class="profile-head profile-head-mobile">
          <span class="sigil sigil-lg" aria-hidden="true">{{ initial }}</span>
          <span class="profile-id">
            <span class="profile-name">{{ auth.member.username }}</span>
          </span>
        </div>
        <RouterLink v-if="auth.signedIn && docket" :to="docket" class="nav-mobile-link nav-mobile-docket" active-class="is-active">
          Personal Docket
        </RouterLink>
        <template v-for="e in entries" :key="e.group ?? e.link.to">
          <template v-if="e.group">
            <p class="nav-mobile-group">{{ e.group }}</p>
            <RouterLink
              v-for="l in e.links"
              :key="l.to"
              :to="l.to"
              class="nav-mobile-link"
              :exact-active-class="l.section ? '' : 'is-active'"
              :active-class="l.section ? 'is-active' : ''"
              @click="l.to === '/planner' && freshPlanner()"
            >
              {{ l.label }}
            </RouterLink>
          </template>
          <RouterLink
            v-else
            :to="e.link.to"
            class="nav-mobile-link nav-mobile-solo"
            :exact-active-class="e.link.section ? '' : 'is-active'"
            :active-class="e.link.section ? 'is-active' : ''"
          >
            {{ e.link.label }}
          </RouterLink>
        </template>
        <RouterLink v-if="history" :to="history.to" class="nav-mobile-link nav-mobile-solo" active-class="is-active">
          {{ history.label }}
        </RouterLink>
        <a class="btn-ember nav-mobile-cta" :href="DISCORD" target="_blank" rel="noopener"> Join the Chapter </a>
        <button v-if="auth.signedIn" class="auth-btn auth-mobile rm-fade" type="button" @click="auth.signOut()">Sign out</button>
        <button v-else class="auth-btn auth-signin auth-mobile rm-fade" type="button" @click="auth.signIn()">Sign in with Discord</button>
      </nav>
    </transition>
  </header>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(5, 10, 8, 0.72);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--color-ash);
}
.nav-bar {
  max-width: 76rem;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.7rem 1.25rem;
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-right: auto;
  min-height: var(--tap);
}
.brand-text {
  font-family: var(--font-display);
  text-transform: uppercase;
  font-weight: 700;
  letter-spacing: 0.14em;
  font-size: var(--text-base);
  color: var(--color-bone);
}
.brand-diamond {
  width: 12px;
  height: 12px;
  transform: rotate(45deg);
  background: linear-gradient(180deg, var(--color-ember-light), var(--color-ember));
  box-shadow: 0 0 10px rgba(255, 106, 43, 0.6);
  flex: none;
}
.brand-legion {
  font-family: var(--font-mono);
  font-size: max(0.6rem, var(--text-floor));
  letter-spacing: 0.2em;
  color: var(--color-gold);
  border: 1px solid rgba(223, 184, 91, 0.4);
  padding: 1px 5px;
  border-radius: 2px;
}
.nav-links {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}
.nav-link {
  position: relative;
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: var(--text-sm);
  color: var(--color-smoke);
  padding: 0.5rem 0.7rem;
  border-radius: 2px;
  transition:
    color var(--dur-state) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge);
}
@media (hover: hover) and (pointer: fine) {
  .nav-link:hover {
    color: var(--color-bone);
    background: rgba(89, 214, 108, 0.06);
  }
}
.nav-link.is-active {
  color: var(--color-drake);
}
.nav-link.is-active::after {
  content: '';
  position: absolute;
  left: 0.7rem;
  right: 0.7rem;
  bottom: -0.2rem;
  height: 2px;
  background: var(--color-ember);
  box-shadow: 0 0 8px rgba(255, 106, 43, 0.6);
}
.nav-cta {
  padding: 0.5rem 1.1rem;
  border-radius: 2px;
  font-size: var(--text-sm);
}

.auth {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.auth-name {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--color-smoke);
  max-width: 8rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.auth-btn {
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: var(--text-sm);
  font-weight: 700;
  color: var(--color-smoke);
  background: transparent;
  border: 1px solid var(--color-ash);
  border-radius: 2px;
  padding: 0.45rem 0.8rem;
  cursor: pointer;
  transition:
    color var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge),
    transform var(--dur-press) var(--ease-forge);
}
.auth-btn:active {
  transform: scale(0.97);
}
@media (hover: hover) and (pointer: fine) {
  .auth-btn:hover {
    color: var(--color-bone);
    border-color: var(--color-ash-2);
  }
}
.auth-signin {
  color: var(--color-drake);
  border-color: rgba(89, 214, 108, 0.35);
}
@media (hover: hover) and (pointer: fine) {
  .auth-signin:hover {
    color: var(--color-bone);
    border-color: var(--color-drake);
  }
}
.auth-mobile {
  margin-top: 0.6rem;
  justify-content: center;
}

.burger {
  display: none;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
  width: 44px;
  height: 44px;
  background: transparent;
  border: 1px solid var(--color-ash);
  border-radius: 3px;
  cursor: pointer;
  transition: transform var(--dur-press) var(--ease-forge);
}
.burger:active {
  transform: scale(0.97);
}
.burger span {
  display: block;
  height: 2px;
  width: 20px;
  margin: 0 auto;
  background: var(--color-bone);
  transition:
    transform var(--dur-state) var(--ease-forge),
    opacity var(--dur-state) var(--ease-forge);
}
.burger span.x:nth-child(1) {
  transform: translateY(7px) rotate(45deg);
}
.burger span.x:nth-child(2) {
  opacity: 0;
}
.burger span.x:nth-child(3) {
  transform: translateY(-7px) rotate(-45deg);
}

.nav-mobile {
  display: flex;
  flex-direction: column;
  padding: 0.5rem 1rem 1.25rem;
  gap: 0.15rem;
  border-top: 1px solid var(--color-ash);
}
.nav-mobile-link {
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-bone);
  padding: 0.9rem 0.5rem;
  border-bottom: 1px solid rgba(38, 55, 47, 0.5);
}
.nav-mobile-link.is-active {
  color: var(--color-drake);
}
.nav-mobile-cta {
  margin-top: 0.9rem;
  justify-content: center;
  padding: 0.9rem;
  border-radius: 2px;
}

.sheet-enter-active {
  transition:
    opacity var(--dur-view) var(--ease-forge),
    transform var(--dur-view) var(--ease-forge);
}
.sheet-leave-active {
  transition:
    opacity var(--dur-state) var(--ease-forge),
    transform var(--dur-state) var(--ease-forge);
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@media (max-width: 860px) {
  .nav-links,
  .nav-cta,
  .docket-btn,
  .nav-bar > .profile,
  .nav-bar > .auth-btn {
    display: none;
  }
  .burger {
    display: flex;
  }
}
/* Groups open a menu under their name. One menu at a time; Escape, a tap outside or a navigation closes it. */
.nav-group {
  position: relative;
}
.nav-trigger {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  min-height: var(--tap);
  background: transparent;
  border: 0;
  font-weight: 400;
  cursor: pointer;
}
.nav-trigger[aria-expanded='true'] {
  color: var(--color-bone);
}
.chev {
  width: 10px;
  height: 6px;
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  transition: transform var(--dur-state) var(--ease-forge);
}
[aria-expanded='true'] > .chev {
  transform: rotate(180deg);
}
.nav-menu {
  position: absolute;
  top: calc(100% + 0.55rem);
  left: 0;
  z-index: 60;
  min-width: 13rem;
  margin: 0;
  padding: 0.35rem;
  list-style: none;
  background: rgba(11, 21, 17, 0.97);
  backdrop-filter: blur(10px);
  border: 1px solid var(--color-ash);
  border-radius: 3px;
  box-shadow: 0 14px 32px -12px rgba(0, 0, 0, 0.85);
  transform-origin: top left;
}
.nav-menu-link {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 40px;
  padding: 0.55rem 0.75rem;
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: var(--text-sm);
  color: var(--color-smoke);
  background: transparent;
  border: 0;
  border-radius: 2px;
  text-align: left;
  cursor: pointer;
  transition:
    color var(--dur-state) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge);
}
.nav-menu-link:active {
  transform: scale(0.97);
}
@media (hover: hover) and (pointer: fine) {
  .nav-menu-link:hover {
    color: var(--color-bone);
    background: rgba(89, 214, 108, 0.06);
  }
}
.nav-menu-link.is-active {
  position: relative;
  color: var(--color-drake);
}
/* the header's mark, under the label */
.nav-menu-link.is-active::after {
  content: '';
  position: absolute;
  left: 0.75rem;
  bottom: 0.3rem;
  width: 1.5rem;
  height: 2px;
  background: var(--color-ember);
  box-shadow: 0 0 8px rgba(255, 106, 43, 0.6);
}

/* The profile: a sigil with the member's initial and their name; its menu holds Version History and Sign out (the Docket has its own button). */
.profile-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-height: var(--tap);
  padding: 0.3rem 0.6rem 0.3rem 0.3rem;
  background: transparent;
  border: 1px solid var(--color-ash);
  border-radius: 2px;
  color: var(--color-smoke);
  cursor: pointer;
  transition:
    color var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge),
    transform var(--dur-press) var(--ease-forge);
}
.profile-btn:active {
  transform: scale(0.97);
}
@media (hover: hover) and (pointer: fine) {
  .profile-btn:hover {
    color: var(--color-bone);
    border-color: var(--color-ash-2);
  }
}
.profile-btn[aria-expanded='true'] {
  color: var(--color-bone);
  border-color: var(--color-ash-2);
}
.sigil {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-sm);
  color: var(--color-drake);
  background: var(--color-drake-deep);
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
}
.sigil-lg {
  width: 40px;
  height: 40px;
  font-size: var(--text-base);
}
.nav-menu-profile {
  left: auto;
  right: 0;
  min-width: 15rem;
  transform-origin: top right;
}
.profile-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 0.6rem 0.75rem;
  border-bottom: 1px solid var(--color-ash);
  margin-bottom: 0.35rem;
  border-radius: 2px;
}
.profile-id {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}
.profile-name {
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-bone);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.signout {
  color: var(--color-faint);
}

.drop-enter-active {
  transition:
    opacity var(--dur-view) var(--ease-forge),
    transform var(--dur-view) var(--ease-forge);
}
.drop-leave-active {
  transition:
    opacity var(--dur-state) var(--ease-forge),
    transform var(--dur-state) var(--ease-forge);
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(0.98);
}

.nav-mobile-group {
  margin: 1rem 0 0.2rem;
  padding: 0 0.5rem;
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  letter-spacing: 0.32em;
  text-transform: uppercase;
  color: var(--color-faint);
}
.nav-mobile-solo {
  margin-top: 0.6rem;
}
.nav-menu-wide {
  min-width: 19rem;
}
.nav-menu-wide .nav-menu-link {
  display: grid;
  gap: 0.15rem;
  padding: 0.6rem 0.75rem 0.65rem;
}
.item-blurb {
  font-family: var(--font-sans);
  text-transform: none;
  letter-spacing: 0;
  font-size: var(--text-sm);
  color: var(--color-faint);
}
.nav-menu-wide .nav-menu-link.is-active::after {
  bottom: 0.25rem;
}

/* The Docket: the member's own record, one tap from every page. */
.docket-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  min-height: var(--tap);
  padding: 0.5rem 0.95rem;
  font-family: var(--font-display);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 700;
  font-size: var(--text-sm);
  color: var(--color-drake);
  background: rgba(89, 214, 108, 0.06);
  border: 1px solid rgba(89, 214, 108, 0.45);
  border-radius: 2px;
  transition:
    color var(--dur-state) var(--ease-forge),
    background-color var(--dur-state) var(--ease-forge),
    border-color var(--dur-state) var(--ease-forge),
    transform var(--dur-press) var(--ease-forge);
}
.docket-btn:active {
  transform: scale(0.97);
}
@media (hover: hover) and (pointer: fine) {
  .docket-btn:hover {
    color: var(--color-bone);
    border-color: var(--color-drake);
    background: rgba(89, 214, 108, 0.12);
  }
}
.docket-btn.is-active {
  color: var(--color-bone);
  border-color: var(--color-drake);
  background: rgba(89, 214, 108, 0.14);
}
.docket-icon {
  width: 13px;
  height: 13px;
  fill: currentColor;
}

.who {
  display: grid;
  text-align: left;
  line-height: 1.15;
  min-width: 0;
}
@media (max-width: 1000px) {
  /* the icon alone, so the name keeps its room; the label stays for screen readers */
  .docket-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .docket-btn {
    padding: 0.5rem 0.7rem;
  }
}
.profile,
.docket-btn,
.nav-cta {
  flex: none;
}
.nav-mobile-docket {
  color: var(--color-drake);
}
.profile-head-mobile {
  margin: 0.4rem 0 0.2rem;
  padding: 0.75rem 0.5rem;
}
</style>
