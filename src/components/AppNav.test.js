// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'
import { reactive } from 'vue'

const state = vi.hoisted(() => ({ links: [], auth: null, path: '/', routes: [] }))
vi.mock('../lib/useNavLinks', () => ({ useNavLinks: () => ({ get value() { return state.links } }) }))
vi.mock('../stores/auth', () => ({ useAuth: () => state.auth }))
vi.mock('../stores/docket', () => ({ useDocket: () => ({ summary: null }) }))
vi.mock('../stores/planner', () => ({ usePlanner: () => ({ resetClass() {} }) }))
vi.mock('../stores/perkCorrections', () => ({ usePerkCorrections: () => ({ load() {}, loadPrivileges() {} }) }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ get path() { return state.path }, get fullPath() { return state.path }, query: {} }),
  useRouter: () => ({ replace() {}, hasRoute: (n) => state.routes.includes(n) }),
}))
import AppNav from './AppNav.vue'

const BASE = [
  { to: '/', label: 'Home' },
  { to: '/planner', label: 'Perk Builder' },
  { to: '/armoury', label: 'Armoury' },
  { to: '/builds', label: 'Builds' },
  { to: '/companies', label: 'Companies' },
]
const MEMBER = [
  ...BASE,
  { to: '/accolades', label: 'Accolades', section: true },
  { to: '/ranks', label: 'Ranks', section: true },
  { to: '/reliquarium', label: 'Reliquarium', section: true },
  { to: '/reports', label: 'Reports', section: true },
  { to: '/history', label: 'Version History', section: true },
]
const render = () => mount(AppNav, { attachTo: document.body, global: { stubs: { RouterLink: RouterLinkStub, transition: false } } })
const bar = (w) => w.find('.nav-links')
const barItems = (w) => bar(w).findAll(':scope > .nav-group > button, :scope > a').map((e) => e.text())

beforeEach(() => {
  state.links = BASE
  state.auth = reactive({ signedIn: false, member: null, signOut: vi.fn(), signIn: vi.fn() })
  state.path = '/'
  state.routes = []
  document.body.innerHTML = ''
})

describe('AppNav', () => {
  it('groups a visitor\'s links into the Forge and a plain Companies link (a group of one is a link)', () => {
    expect(barItems(render())).toEqual(['Home', 'Perk Builder', 'Forge', 'Companies'])
  })

  it('gives a member Home, Perk Builder, Forge, Chapter and Reports; Version History sits in the profile menu', () => {
    state.links = MEMBER
    state.auth.signedIn = true
    state.auth.member = { username: 'Brother Test' }
    expect(barItems(render())).toEqual(['Home', 'Perk Builder', 'Forge', 'Chapter', 'Reports'])
  })

  it('opens one menu at a time with its links, and closes it on Escape', async () => {
    state.links = MEMBER
    const w = render()
    await bar(w).find('[data-menu="Chapter"]').trigger('click')
    const routes = () => w.findAll('.nav-menu').flatMap((m) => m.findAllComponents(RouterLinkStub).map((l) => l.props('to')))
    expect(routes()).toEqual(['/companies', '/accolades', '/ranks', '/reliquarium'])
    await bar(w).find('[data-menu="Forge"]').trigger('click')
    expect(routes()).toEqual(['/armoury', '/builds'])
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await w.vm.$nextTick()
    expect(bar(w).findAll('[aria-expanded="true"]')).toHaveLength(0)
  })

  it('marks a group active when the page is one of its links', () => {
    state.path = '/ranks/123456789012345678'
    state.links = MEMBER
    expect(render().find('[data-menu="Chapter"]').classes()).toContain('is-active')
  })

  it('puts the member in a profile menu with Version History and Sign out; the Docket is only its own button', async () => {
    state.links = MEMBER
    state.auth.signedIn = true
    state.auth.member = { username: 'brother' }
    let w = render()
    expect(w.find('.profile-btn .sigil').text()).toBe('B')
    expect(w.find('.nav-cta').text()).toBe('Join')
    await w.find('[data-menu="profile"]').trigger('click')
    expect(w.find('.nav-menu-profile').text()).toContain('Version History')
    expect(w.find('.nav-menu-profile a.profile-head').exists()).toBe(false)
    await w.find('.signout').trigger('click')
    expect(state.auth.signOut).toHaveBeenCalled()
    w.unmount()

    state.routes = ['docket']
    w = render()
    await w.find('[data-menu="profile"]').trigger('click')
    const docketLinks = w.findAllComponents(RouterLinkStub).filter((l) => l.props('to') === '/docket').map((l) => l.text())
    expect(docketLinks).toEqual(['Docket'])
    expect(w.find('.nav-menu-profile').text()).not.toContain('Personal Docket')
  })

  it('shows Join and Sign in to a visitor', () => {
    const w = render()
    expect(w.find('.nav-cta').text()).toBe('Join')
    expect(w.find('.auth-signin').text()).toBe('Sign in')
  })
})
