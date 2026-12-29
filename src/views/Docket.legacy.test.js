// @vitest-environment jsdom
// Cards taken off the page (SHELVED): It's also a Hammer, the last legacy accolade (user, 2026-12-25), and AA:L with the Events.
// What a member recorded on them stays, and nothing shows them.
// On the real page, with the real router, store and cards.
import { it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'

vi.mock('../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(async () => ({})),
  putDocketRecord: vi.fn(async (_t, _r, v) => ({ version: v + 1 })),
  getDocketEarned: vi.fn(),
  getRoster: vi.fn(async () => null),
}))
vi.mock('../lib/discordAuth', async (real) => ({ ...(await real()), getAccessToken: () => 'invented' }))
import { getDocketRecord, putDocketRecord } from '../lib/buildsApi'
import { readBackup } from '../lib/docket/backup'
import { CATS } from '../lib/docket/catalogue'
import { BY } from '../lib/docket/rules'
import { useArchive } from '../stores/archive'
import { useAuth } from '../stores/auth'
import { useDocket } from '../stores/docket'
import Docket from './Docket.vue'

// Invented ids and records only.
const ID = '111111111111111111'
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
const ME = { _me: { applicant: `<@${ID}>`, dw: false } }
// AA:L Event Winner (E) is off the page with the Events (user, 2026-12-20): an old record keeps what it holds of it
const [H, E] = ['libHammer', 'aal']
// everything an old record may hold on the Hammer
const DONE = { pin: true, r: { 0: true }, rl: { 0: LINK } }

let docket, w, router
async function page(record, at = '') {
  getDocketRecord.mockResolvedValue({ record: structuredClone({ ...ME, ...record }), version: 2, held: [], tracked: [], me: { name: 'Test Brother One', deathwatch: false } })
  router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/docket/:tab?', name: 'docket', component: Docket }, { path: '/:rest(.*)', component: { template: '<i/>' } }] })
  await router.push('/docket' + at)
  w = mount(Docket, { attachTo: document.body, global: { plugins: [router] } })
  await flushPromises()
  docket = useDocket()
}
const go = async (at) => (await router.push('/docket' + at), await flushPromises())
const cards = () => (w.find('.dk-results').exists() ? w.findAll('.dk-hit').map((b) => b.attributes('data-row')) : w.findAll('.dk-main .dk-card').map((c) => c.attributes('id').slice(5))) // rows while searching
const flat = (x) => x.text().replace(/\s+/g, ' ')
const side = (label) => w.findAll('.dk-side button').map(flat).find((t) => t.startsWith(label))

beforeEach(() => {
  sessionStorage.clear()
  setActivePinia(createPinia())
  useAuth().member = { id: ID, username: 'Test Brother One' }
  useArchive().status = 'unavailable' // the cards' posts are not asked for here
  putDocketRecord.mockClear()
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollBy = vi.fn()
})
afterEach(() => {
  w?.unmount()
  w = null
  docket?.reset()
  delete Element.prototype.scrollIntoView
})

it('takes It\'s also a Hammer off the page: no card, no Legacy section, no hit, no count', async () => {
  await page({ [H]: DONE }, '/librarium')
  expect(BY[H]).toBeUndefined()
  expect(cards()).not.toContain(H)
  expect(w.findAll('.dk-sec-title, h3').map(flat).filter((t) => t.startsWith('Legacy'))).toEqual([])
  expect(w.findAll('.dk-note').map(flat)).toEqual([])
  const n = CATS.find(([id]) => id === 'librarium')[2].flatMap((s) => s[2]).length
  expect(side('Librarium')).toBe(`Librarium 0/${n}`)
  await w.find('.dk-search').setValue('hammer')
  expect(cards()).not.toContain(H)
})

it('reads an old record and a backup as they are, and writes nothing of its own', async () => {
  const old = {
    ...ME,
    [H]: { ...DONE, on: true, date: '2026-01-02', post: LINK, note: 'old', runs: [{ t: 'Test Brother Two', d: '2026-01-01', u: LINK, m: {}, l: {} }] },
    [E]: { pin: true, on: true, date: '2025-05-05', u: 'pending' },
  }
  await page(old)
  for (const at of ['/librarium', '#' + H, '']) await go(at)
  await docket.flush()
  expect([docket.record, docket.undo, docket.save]).toEqual([old, [], 'saved'])
  expect(putDocketRecord).not.toHaveBeenCalled()
  expect(w.find('.rack').text()).not.toContain("It's also a Hammer") // nothing shows it, earned or not
  const { record, error } = readBackup(JSON.stringify({ _docket: 1, ...old, [H]: DONE }))
  expect([error, record[H]]).toEqual([undefined, DONE])
  docket.replace(record)
  expect([docket.record[H], docket.record[E]]).toEqual([DONE, old[E]])
  docket.undoLast()
  expect(docket.record).toEqual(old)
})

// not about Legacy: the side list's phone form (user, 2026-12-20), on the same real page
it('offers an open nest’s tabs as one choice too, the tab shown picked, with its count', async () => {
  await page({}, '/survivalist')
  const pickEl = w.find('.dk-nest-pick')
  expect(pickEl.attributes('aria-label')).toBe('Legion Wide')
  expect(pickEl.element.value).toBe('survivalist')
  expect(pickEl.findAll('option').map((o) => o.text())[0]).toMatch(/^Survivalist · \d+\/\d+$/)
  await pickEl.setValue('peritus')
  await flushPromises()
  expect(router.currentRoute.value.params.tab).toBe('peritus')
  expect(w.find('.dk-nest-pick').element.value).toBe('peritus')
})
