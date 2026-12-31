// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useDocket } from '../../stores/docket'
import { ALL, asReq, autoRow, BY, linkTicks, msOf, ROLE_ONLY } from '../../lib/docket/rules'
import { missingLinks, nextStep } from '../../lib/docket/next'
import DocketCard from './DocketCard.vue'
import { POSTS, SUMMARY } from '../../lib/docket/posts'
import { CATS, CLASSES, FOE, MISSIONS } from '../../lib/docket/catalogue'
import { getDocketEarned, putDocketRecord } from '../../lib/buildsApi'
import DocketOverview from './DocketOverview.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

// Invented ids and records only.
let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, {
    status: 'ready',
    record: {},
    emoji: { AcIraeDraconis: { id: '400000000000000001', animated: false } },
  })
})
// The store's save timer belongs to its module, not to one pinia: left running, it saves in the middle of a later test.
afterEach(() => {
  docket.reset()
  vi.clearAllMocks()
})
enableAutoUnmount(afterEach)
// the card's own element, not one of the same name in the tracker open inside it (Sergeant-at-Arms, Company Dragonguard)
const own = (w, sel) => w.findAll(sel).find((x) => x.element.closest('.dk-card') === w.element) ?? w.find('#nothing-' + Math.random().toString(36).slice(2))
// the new design (user, 2026-12-25): the requirements text's button and the guild post's link stand in the banner, Write and its
// hint in Current run; the Draconis medals and personal deeds keep the old bar
// the post's text: a panel of its own in the new design (the banner holds only Read lore and Discord, user 2026-12-25), else the bar's button
// the cards a row leads to: linked in its text where it names them (user, 2026-12-25), else Open card beside it
const goes = (w) => w.findAllComponents({ name: 'RouterLink' }).map((c) => (c.props('to') ?? c.vm.$attrs.to)?.hash).filter((h) => BY[h?.slice(1)]).map((h) => BY[h.slice(1)].n)
const reqBtn = (w) => w.find('.dt-p-text .dt-panel-fold, .dk-req-btn')
const bannerBtns = (w) => w.findAll('.dt-hero .dt-btn').map((b) => b.text())
const fullOf = (w) => w.find('.dt-hero a.dt-btn, .dk-tabs a.dk-full')
const report = async (w, i, v) => {
  await w.find(`.dk-ops [data-at="l-${i}"] .dk-rl-btn`).trigger('click')
  const input = w.find(`.dk-ops [data-at="l-${i}"] input`)
  await input.setValue(v)
  await input.trigger('change')
}
const hintOf = (w) => w.find('#' + w.find('[data-at="write"]').attributes('aria-describedby'))
const card = (k, open = false) =>
  mount(DocketCard, { props: { item: BY[k], open }, global: { stubs: { RouterLink: true } } })
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'

it('says in the team field how many it takes: a duo partner, up to two, or any', () => {
  docket.record = {}
  const ask = (k) => card(k, true).find('[data-at="team"] input').attributes('placeholder')
  expect([ask('divineWard'), ask('blackHelm'), ask('recShield'), ask('libPyriel'), ask('irae')]).toEqual([
    'Add your duo partner',
    'Add your duo partner',
    'Add team members', // a card with hero: "up to 2" stands in the Battle-brothers heading under Current run
    'Add team members', // Pyriel Memorium too (shell since 2026-12-25)
    expect.not.stringMatching(/duo|up to/),
  ])
})

it('shows beside a Discord count row what the report links on the cards make of it, and enough of them tick it', async () => {
  const day = (d) => `https://discord.com/channels/900000000000000001/1322056090468356099/${(BigInt(new Date(d + 'T12:00').getTime() - 1420070400000) << 22n).toString()}`
  const reliquary = MISSIONS.findIndex(([m]) => m === 'Reliquary')
  docket.record = { rkBattleBrother: { on: true, date: '2026-04-01' }, irae: { l: { [reliquary]: day('2026-05-02') } } }
  const i = BY.rkLexicanium.req.findIndex((x) => x?.opsBy)
  const w = card('rkLexicanium', true)
  const ops = w.find('.dk-ops')
  expect(ops.find('summary').text()).toBe('1 / 10 on your cards')
  expect(ops.find('.dk-ops-how').text()).toBe('Chaos · Ruthless or higher · since 1 Apr 2026')
  expect(ops.find('.dk-ops-list').text()).toMatch(/Reliquary ↗\s*Irae Draconis\s*2 May 2026/)
  expect([docket.rules.rOn(BY.rkLexicanium, i), ops.element.parentElement.textContent]).toEqual([false, expect.stringContaining('Checked in Discord')])
  // ten Chaos reports on ten cards of Absolute: met, and its tick is the rules' (an older one by hand could still be taken back)
  const cards = ['irae', 'numquam', 'ultrix', 'iraeTechnicus', 'domLegionarii', 'domOppugnatores', 'domSpeculatores', 'domSignifer', 'domSagittarii', 'domPrincipii']
  docket.record = { rkBattleBrother: { on: true, date: '2026-04-01' }, ...Object.fromEntries(cards.map((k, n) => [k, { l: { [reliquary]: day('2026-05-0' + (n % 9 + 1)) + n } }])) }
  const met = card('rkLexicanium', true)
  expect([docket.rules.rOn(BY.rkLexicanium, i), met.find('.dk-ops summary').text()]).toEqual([true, '10 / 10 on your cards'])
  expect(met.find('.dk-ops').element.parentElement.querySelector('b').textContent).toBe('Automatic')
})

// Codex 15 (2026-12-29): a report in doubt counts nowhere, and the count row says so and leads to each place it stands
it('names under a count row a report linked to different operations, with a link to each place', () => {
  const U = 'https://discord.com/channels/900000000000000001/1322056090468356099/900000000000000070'
  const at = (name) => MISSIONS.findIndex(([m]) => m === name)
  const run = { id: 'r', t: '', d: '', u: '', m: {}, l: { [at('Inferno')]: U } }
  docket.record = { irae: { l: { [at('Reliquary')]: U } }, numquam: { runs: [run] } }
  const hint = card('rkLexicanium', true).find('.dk-doubt')
  expect(hint.find('summary').text()).toBe('1 report needs your attention')
  expect(hint.findAll('a').map((a) => [a.text(), a.attributes('href')])).toEqual([
    ['Irae Draconis · Reliquary', '#irae.l-' + at('Reliquary')],
    ['Numquam Amicus · Run 1 · Inferno', '#numquam'],
  ])
  docket.record = { irae: { l: { [at('Reliquary')]: U } } }
  expect(card('rkLexicanium', true).find('.dk-doubt').exists()).toBe(false)
})

// Codex 17 (2026-12-29): a report in doubt under Mixed classes ('' in byCls) is a class filed away: named so, the link leads to the card
it('names a report in doubt under Mixed classes as such and leads to its card, not to the class shown', () => {
  const U = 'https://discord.com/channels/900000000000000001/1322056090468356099/900000000000000071'
  const V = 'https://discord.com/channels/900000000000000001/1322056090468356099/900000000000000072'
  const at = (name) => MISSIONS.findIndex(([m]) => m === name)
  const run = { id: 'r', t: '', d: '', u: '', m: {}, l: { [at('Inferno')]: U } }
  docket.record = { irae: { cls: 'Heavy', l: { [at('Reliquary')]: V }, byCls: { '': { l: { [at('Reliquary')]: U } } } }, numquam: { runs: [run] } }
  const links = card('rkLexicanium', true).findAll('.dk-doubt a').map((a) => [a.text(), a.attributes('href')])
  expect(links).toEqual([
    ['Irae Draconis · Mixed classes · Reliquary', '#irae'],
    ['Numquam Amicus · Run 1 · Inferno', '#numquam'],
  ])
})

// The route (user, 2026-12-22): every requirement a station on one line that ends at Write. The station next carries
// an ember ring: the operations until enough are ticked, then the first row not met.
it('marks the station that is next on the route, and ends it at Write', async () => {
  docket.record = {}
  let w = card('stormProven', true)
  expect(w.find('.dk-st-ops .dk-node').classes()).toContain('now')
  expect(w.findAll('.dk-row.now')).toHaveLength(0)
  expect(w.find('.dt-p-run [data-at="write"]').exists()).toBe(true) // the new design (user, 2026-12-25): Write in Current run
  w.unmount()
  const four = Object.fromEntries(BY.stormProven.ms.slice(0, 4).map((m) => [m, true]))
  // its Requirements met (they stand in their own panel since its post's words are in the card, 2026-12-27): the next is a row
  docket.record = { stormProven: { m: four }, rkFiredrakesstCompany: { on: true }, crux: { on: true } }
  w = card('stormProven', true)
  const now = w.findAll('.dk-row.now')
  expect([w.find('.dk-st-ops .dk-node').classes(), now.length]).toEqual([['dk-node', 'done'], 1])
  expect(now[0].find('.dk-tick').attributes('aria-pressed')).toBe('false')
})

// In the new design (user, 2026-12-25) the Requirements are a panel of their own with its count, and nothing folds under it: the
// group fold of 2026-12-21 is the old design's. Peritus Comperio: its Requirements are a tick by hand and a row Peritus Totalum meets.
it('shows the Requirements as a panel with its count, open, and the Gameplay Requirements after it', async () => {
  const i = BY.perComperio.req.findIndex((x) => x.sec && !x.a)
  docket.record = { perTotalum: { on: true }, perComperio: { r: { [i]: true } } }
  const w = card('perComperio', true)
  expect(w.findAll('.dk-run-title').map((h) => h.text().replace(/\s+/g, ' '))).toEqual(['Requirements 2 / 2', expect.stringMatching(/^Gameplay Requirements \d+ \/ \d+$/)])
  expect(w.find('[data-fold]').exists()).toBe(false)
  await w.find(`[data-at="r-${i}"]`).trigger('click') // its tick by hand still works there
  expect(docket.record.perComperio.r?.[i]).toBeFalsy()
})

it('keeps Irae Draconis and the class Iraes in two tabs of one card, each with its own record', async () => {
  docket.record = { irae: { on: true }, iraeLegionarii: { on: true }, iraeTechnicus: { m: { 0: true, 1: true } } }
  const w = card('irae', true)
  const btn = (c) => w.findAll('.dk-cls-btn').find((b) => b.text().includes(c))
  const tab = (n) => w.findAll('.dk-family button')[n]
  expect([tab(0).text(), tab(1).text()]).toEqual(['Irae Draconis', 'Class Iraes'])
  expect(tab(0).attributes('aria-pressed')).toBe('true')
  expect(w.find('.dk-cls').exists()).toBe(false)
  await tab(1).trigger('click')
  expect(w.emitted('swap')).toEqual([['iraeTechnicus']]) // the class under way; the page puts it in this card's place
  await w.setProps({ item: BY.iraeTechnicus })
  expect(tab(1).attributes('aria-pressed')).toBe('true')
  expect(w.findAll('.dk-cls-btn')).toHaveLength(7)
  expect(btn('Tactical').text()).toContain('Earned')
  expect(btn('Techmarine').text()).toContain(`2/${msOf(BY.iraeTechnicus).length}`)
  await btn('Tactical').trigger('click')
  await tab(0).trigger('click')
  expect(w.emitted('swap').slice(1)).toEqual([['iraeLegionarii'], ['irae']])
  expect(btn('Techmarine').attributes('aria-checked')).toBe('true')
  expect(w.find('.dk-name').text()).toBe(BY.iraeTechnicus.n)
  expect(docket.record.irae).toEqual({ on: true }) // looking at a class changes nothing
})

it('gives Numquam Amicus the same two tabs', async () => {
  const w = card('numquam', true)
  const tabs = w.findAll('.dk-family button')
  expect(tabs.map((b) => b.text())).toEqual(['Numquam Amicus', 'Class Numquams'])
  await tabs[1].trigger('click')
  expect(w.emitted('swap')).toEqual([['numquamLegionarii']]) // none under way: the first class
})

it('gives Reliquii Totalum the same two tabs; a class without operations shows how far its rows are', async () => {
  docket.record = { reliquiiSignifer: { r: { 0: true } } }
  const w = card('reliquii', true)
  const tabs = w.findAll('.dk-family button')
  expect(tabs.map((b) => b.text())).toEqual(['Reliquii Totalum', 'Class Reliquii'])
  await tabs[1].trigger('click')
  expect(w.emitted('swap')).toEqual([['reliquiiSignifer']]) // the class under way
  await w.setProps({ item: BY.reliquiiSignifer })
  const pct = `${Math.round(docket.rules.prog(BY.reliquiiSignifer) * 100)}%`
  expect(w.findAll('.dk-cls-btn').map((b) => b.text().replace(/\s+/g, ' ').trim())).toContain(`Bulwark ${pct}`)
  expect(docket.record).toEqual({ reliquiiSignifer: { r: { 0: true } } }) // looking at a class changes nothing
  expect(w.find('.dk-goto').exists()).toBe(false) // a class stands inside Reliquii Totalum: no way there
})

// user, 2026-12-18: Sergeant-at-Arms asks for no report on its Reliquii Totalum row either: the Totalum's granted post proves it
it('asks for no report link on the Reliquii Totalum row of Sergeant-at-Arms, and names the Totalum once held', () => {
  const i = BY.sgtArms.req.findIndex((x) => x.a?.includes('reliquii'))
  expect(card('sgtArms', true).find(`[data-at="rl-${i}"]`).exists()).toBe(false)
  docket.record = { reliquii: { on: true, post: LINK } }
  const row = own(card('sgtArms', true), `[data-at="r-${i}"]`).element.closest('.dk-row')
  expect([row.querySelector(`[data-at="rl-${i}"]`), row.querySelector(`a[href="${LINK}"]`)?.textContent]).toEqual([null, 'Reliquii Totalum ↗'])
  expect(docket.engine.app(BY.sgtArms)).toContain(`[**Reliquii Totalum**](${LINK})`)
})

// user, 2026-12-18: the Totalum's row is proven by screenshots, so it asks for no report link; the granted post stays
it('asks for no report link on Reliquii Totalum, only a screenshot', () => {
  const w = card('reliquii', true)
  const row = w.find('[data-at="r-0"]').element.closest('.dk-row')
  expect([row.querySelector('[data-at="rl-0"]'), row.textContent.includes('Attach a screenshot when posting')]).toEqual([null, true])
})

it('needs no post for a class Reliquii while Reliquii Totalum is held, and says so', async () => {
  docket.record = { reliquii: { on: true } }
  const w = card('reliquiiSignifer', true)
  const write = w.find('[data-at="write"]')
  expect(write.attributes('disabled')).toBeDefined()
  expect(w.find('#' + write.attributes('aria-describedby')).text()).toBe('You hold Reliquii Totalum: it covers this class, so no post is needed.')
  expect(w.text()).not.toContain('Attach a screenshot') // the rows say what ticks them
  expect(w.findAll('.dk-auto').length).toBeGreaterThan(0)
  docket.record = {}
  await w.vm.$nextTick()
  const open = w.find('[data-at="write"]')
  expect([open.attributes('disabled'), w.find('#' + open.attributes('aria-describedby')).text().replace(/ [^.]*↗$/, '')]).toEqual([
    undefined,
    'Writes the post that proves Reliquii Signifer, to post in your own thread: once it is posted, mark it as earned and paste its link under Your record. Dominus Signifer uses it from there.',
  ])
  const irae = card('iraeSignifer', true) // the class Iraes are asked for by no card of their family
  docket.record = { irae: { on: true } }
  await irae.vm.$nextTick()
  expect(irae.find('[data-at="write"]').attributes('disabled')).toBeUndefined()
})

describe('DocketCard', () => {
  it('offers Write on a counted card only when it has a post to apply with', () => {
    expect(card('xenosbane', true).find('.dk-bar').text()).toContain('Write application')
    expect(card('dmCuprum', true).find('.dk-bar').exists()).toBe(false)
  })

  it('writes a post, not an application, for another run of a Survivalist, Siege or Custom Stratagems accolade held', async () => {
    const keys = ALL.filter((a) => a.run).map((a) => a.k)
    expect(keys).toEqual(['irae', 'numquam', 'aeternum', 'punctum', 'immortalis', 'immsolo', 'mors', 'obsidio', 'ultrix', 'probatus', 'obluctor'])
    for (const k of keys) {
      docket.record = {}
      const w = card(k, true)
      expect([k, w.find('[data-at="write"]').text(), hintOf(w).text().replace(/ [^.]*↗$/, '')]).toEqual([k, 'Write application', `Writes your application for ${BY[k].n}, to post in your own thread.`])
      docket.record = { [k]: { on: true } }
      await w.vm.$nextTick()
      const button = w.find('[data-at="write"]')
      const hint = hintOf(w)
      expect([k, button.text(), hint.text().replace(/ [^.]*↗$/, ''), button.attributes('aria-describedby') === hint.attributes('id')]).toEqual([
        k,
        'Write post',
        `You already hold ${BY[k].n}: this writes the post for another run, to post in your own thread, not an application.`,
        true,
      ])
    }
  })

  // where it goes (user, 2026-12-22): the channel of your threads, or your own thread once Settings holds it
  it('links under Write to Rank Aspirations & Accolades, or to your own thread', () => {
    docket.record = {}
    const link = () => card('crux', true).find('#dk-crux-dwrite a')
    expect([link().text(), link().attributes('href')]).toEqual(['Rank Aspirations & Accolades ↗', 'https://discord.com/channels/1322056087792521269/1360660338210766970'])
    docket.record = { _me: { thread: 'https://discord.com/channels/1/2/3' } }
    expect([link().text(), link().attributes('href')]).toEqual(['Your thread ↗', 'https://discord.com/channels/1/2/3'])
  })

  it('says under every Write what it writes, and where a proof post’s link goes', () => {
    const hint = (k, record = {}) => {
      docket.record = record
      const w = card(k, true)
      return w.find('#' + w.find('[data-at="write"]').attributes('aria-describedby')).text().replace(/ [^.]*↗$/, '')
    }
    expect(hint('crux')).toBe('Writes your application for Crux Terminatus, to post in your own thread.')
    expect(hint('rkSergeant')).toBe('Writes your rank aspiration for Sergeant, to post in your own thread.')
    expect(hint('mors', { mors: { on: true } })).toBe('You already hold Mors Draconis: this writes the post for another run, to post in your own thread, not an application.')
    expect(hint('iraeLegionarii')).toBe('Writes the post that proves Irae Legionarii, to post in your own thread: once it is posted, mark it as earned and paste its link under Your record. Peritus Legionarii, Wise Shield and The Engine of Woes use it from there.')
    expect(hint('art1')).toBe(`Writes the post that proves ${BY.art1.n}, to post in your own thread: once it is posted, mark it as earned and paste its link under Your record. Forgefather's Seeker uses it from there.`)
    expect(hint('venatio')).toBe(`Writes the post that proves ${BY.venatio.n}, to post in your own thread: once it is posted, mark it as earned and paste its link under Your record. Vigilia Mortis in Aeternum uses it from there.`)
    expect(hint('soloOps')).toBe(`Writes the post that proves ${BY.soloOps.n}, to post in your own thread.`) // no card asks for it
    expect(hint('dgTeam1')).toBe('Writes this report, to post in your own thread: once it is posted, mark it as completed and paste its post link under Your record.')
    for (const a of ALL.filter((x) => !x.info && !x.legacy && !x.plain && !x.norecord)) {
      docket.record = {}
      const w = card(a.k, true)
      const write = w.find('[data-at="write"]')
      if (write.exists()) expect([a.k, w.find('#' + write.attributes('aria-describedby')).text()]).toEqual([a.k, expect.stringMatching(/^(Writes|You )/)])
      w.unmount()
    }
  }, 60_000)

  it('keeps a note on Mors Draconis and Obsidio Solituus, and nowhere else unless one came along', async () => {
    docket.record = {}
    const w = card('mors', true)
    await w.find('input[placeholder="e.g. Run with the Tactical"]').setValue('Run with the Tactical')
    await w.find('input[placeholder="e.g. Run with the Tactical"]').trigger('change')
    expect(docket.record.mors.note).toBe('Run with the Tactical')
    expect(docket.engine.app(docket.engine.BY.mors).endsWith('\nRun with the Tactical')).toBe(true)
    expect(card('obsidio', true).find('input[placeholder="e.g. Run with the Tactical"]').exists()).toBe(true)
    expect(card('immortalis', true).find('input[placeholder="e.g. Run with the Tactical"]').exists()).toBe(false)
  })

  it('shows the medallion from the server, and the state', () => {
    const w = card('irae')
    expect(w.find('.dk-medal img').attributes('src')).toContain('/emojis/400000000000000001.webp')
    expect(w.find('.dk-state').text()).toMatch(/0 \/ \d+ ops/)
    expect(w.find('.dk-body').exists()).toBe(false)
    expect(w.classes()).not.toContain('is-unfolded') // the status open is not an unfolded card
  })

  it('sums the goals into one bar in the head, as Current run counts them (kit of 2026-12-23, new design of 2026-12-25)', () => {
    const bars = (k) => card(k).findAll('.dk-mt').map((m) => [m.find('.dk-mt-l').text(), m.find('.dk-mt-n').text(), m.findAll('.dk-segs > span').length])
    const dom = BY.domLegionarii
    const all = (dom.need || msOf(dom).length) + docket.rules.rAll(dom)
    expect(bars('domLegionarii')).toEqual([['Requirements', `${docket.rules.rCnt(dom)} / ${all}`, all]])
    expect(card('domLegionarii').find('.dk-state').classes()).toContain('dk-vh') // the words stay for screen readers
  })

  it('wears a ribbon, unless it is only tracked (Irae Draconis by class, the Artefacts) or an Oath', () => {
    expect(card('irae').find('.dk-rib').exists()).toBe(true)
    expect(card('rkScout').find('.dk-rib').exists()).toBe(true)
    expect(card('iraeLegionarii').find('.dk-rib').exists()).toBe(false)
    expect(card('art1').find('.dk-rib').exists()).toBe(false)
    expect(card('provocatio').find('.dk-rib').exists()).toBe(false)
  })

  it('shows a card with a guild post as a tracker: its ticks and modifiers, the whole post on Discord', async () => {
    const w = card('ictus', true)
    // the Deathwatch in the new design (user, 2026-12-25): its post's words in the card, as the specialists', the banner only lore and Discord
    expect(bannerBtns(w)).toEqual(['Read lore', 'Post on Discord'])
    expect(w.find('.dk-post').exists()).toBe(false)
    expect(w.text()).toContain('with two (2) other active members in the')
    expect(w.text()).toMatch(/In\s+Custom Stratagems, on\s+Absolute difficulty/)
    expect(w.find('.dt-shots').exists()).toBe(false) // Verification folded (user, 2026-12-27)
    await w.find('.dt-p-verify .dt-panel-fold').trigger('click')
    expect(['.dt-shots-t', '.dt-shots-total'].map((c) => w.find(c).text())).toEqual(['Screenshots', '6 in total'])
    expect(w.text()).not.toMatch(/[{}_]|\*\*/) // every mark drawn, an emoji outside the bold
    await w.find('.dt-p-mods .dt-panel-fold').trigger('click')
    expect(w.find('.dt-p-mods').text()).toContain('Supremacy of the Strong')
    expect(w.find('.dt-p-mods').text()).toContain('Terminus-level enemies are stronger.')
    expect(w.findAll('.dk-checks .dk-tick')).toHaveLength(2) // the ticks stand open, outside the text
    // the whole post, from the card's bar
    const full = fullOf(w)
    expect(full.text()).toBe('Post on Discord') // in the banner (new design)
    expect(full.attributes('target')).toBe('_blank')
    expect(w.findAll('a[target="_blank"]').filter((x) => (x.attributes('aria-label') || x.text()).includes('on Discord'))).toHaveLength(1)
    // a rank keeps where it leads: as a path of ranks, not in a text panel (user, 2026-12-27)
    const sgt = card('rkSergeant', true)
    expect(sgt.find('.dt-p-text').exists()).toBe(false)
    expect(sgt.findAll('.dt-step-l').map((x) => x.text())).toEqual(['Previous ranks', 'This rank', 'Next Rank'])
    expect(sgt.find('[aria-current="step"]').text()).toBe('Sergeant')
    // every Battle Company rank from Battle Brother up may move into a specialist line (user, 2026-12-28)
    expect(sgt.findAll('.dt-side dt').map((x) => x.text())).toEqual(['Company Titles', 'Alternative Specialty Paths'])
    expect(goes(sgt.find('.dt-path'))).toEqual(['Battle Brother', 'Company Veteran', 'Terminator', 'Veteran Sergeant', 'Company Ancient', 'Company Champion', 'Helix Adept', 'Tech Adept', 'Judiciar Chaplain', 'Lexicanium'])
    // its words stay where the Advancement says more than its ranks (Recruit: how to apply)
    expect(card('rkRecruit', true).find('.dt-path-text').text()).toContain('Forging Trial')
    // without a post the ticks are there all the same
    expect(card('domTechnicus', true).findAll('.dk-tick').length).toBeGreaterThan(5)
    // a counter card with nothing to tick keeps its counter and its Discord link, and no post
    const xb = card('xenosbane', true)
    expect(bannerBtns(xb)).toEqual(['Read lore', 'Post on Discord']) // its words in the card (Deathwatch, 2026-12-25)
    expect(xb.find('.dt-p-notes').text()).toContain('a Long Vigil')
    expect(fullOf(xb).attributes('href')).toBeTruthy()
    // so does every counted card with a guild post (Combat Master, the Draconis medals)
    const counted = ALL.filter((a) => a.nocheck && docket.engine.reqLink(a.k))
    expect(counted.length).toBeGreaterThanOrEqual(7)
    for (const { k } of counted) expect(fullOf(card(k, true)).exists(), k).toBe(true)
    // a text of nothing but its ticks opens the whole post kept with the page (user, 2026-12-22); with none kept, only Discord
    // its post's words in the card (1st Company, then Survivalist and Dominus; 2026-12-27)
    for (const k of ['stormProven', 'irae', 'domMinister']) expect(card(k, true).find('.dt-p-text').exists(), k).toBe(false)
    for (const k of ['rkEpistolary', 'rkReclusiarchChaplain']) {
      const w = card(k, true)
      const btn = reqBtn(w)
      expect(btn.text(), k).toBe('Requirements')
      await btn.trigger('click')
      expect(w.find('.dt-p-text .dk-post').text(), k).toMatch(/Requirements/)
      expect(fullOf(w).exists(), k).toBe(true)
      expect(w.findAll('.dk-checks .dk-tick').length, k).toBeGreaterThan(0)
    }
    for (const k of ['perTotalum', 'sgtArms', 'dragonguard']) {
      const w = card(k, true)
      expect([reqBtn(w).exists(), fullOf(w).exists()], k).toEqual([false, true])
    }
  })

  it('builds a post for every card that has something to say, and none from nothing', () => {
    for (const [k, text] of Object.entries(SUMMARY)) {
      expect(POSTS[k], k).toBeUndefined()
      expect(text, k).toMatch(/^## /)
    }
    expect(SUMMARY.dmCuprum).toBeUndefined() // no notes, ticks or modifiers
  })

  it('shows a seal from the site when the Discord has no emoji for it', () => {
    for (const k of ['ictus', 'decretum', 'venatio']) expect(card(k).find('.dk-medal img').exists()).toBe(true)
  })

  it('folds the requirements text behind one button, and the checks once the card is granted', async () => {
    // named by what it unfolds (user, 2026-12-20)
    // a rank's Advancement is its path since 2026-12-27; a rank whose text says more keeps its panel
    for (const [k, label] of [['rkEpistolary', 'Requirements']]) {
      const w = card(k, true)
      const btn = reqBtn(w)
      expect([btn.text(), btn.attributes('aria-expanded')], k).toEqual([label, 'false'])
      await btn.trigger('click')
      expect(btn.attributes('aria-expanded'), k).toBe('true')
      expect(w.find('.dt-p-text .dk-post').exists(), k).toBe(true) // a panel in the card, not the banner (2026-12-25)
      expect(w.find('section.dk-checks').exists(), k).toBe(true) // open until granted
    }
    useDocket().record.crux = { on: true }
    const done = card('crux', true).find('details.dk-checks')
    expect([done.element.open, done.find('summary').text()]).toEqual([false, 'Requirements']) // the panel's own title in the new design
    expect(card('irae', true).find('section.dk-checks h3').text()).toMatch(/^Gameplay Requirements/) // a card that keeps runs keeps them open
  })

  it('asks for the team under Current run, as the new design does, and shows no empty record section', () => {
    const html = card('ictus', true).html()
    expect(html.indexOf('Battle-brothers')).toBeGreaterThan(html.indexOf('dk-tick'))
    expect(html).not.toContain('"dk-panel-t">Your record') // the panel; a Write hint may name it
    expect(card('numquam', true).find('.dk-team').exists()).toBe(!!BY.numquam.team)
  })

  it('folds a card with a counter like any other, the counter always in reach', async () => {
    const w = card('xenosbane')
    expect(w.find('.dk-body').exists()).toBe(false)
    await w.find('[aria-label="One more"]').trigger('click')
    expect(docket.record.xenosbane.n).toBe(1)
    expect(w.emitted('toggle')).toBeUndefined()
    await w.find('button.dk-open').trigger('click')
    expect(w.emitted('toggle')).toHaveLength(1)
  })

  it('shows the ribbon on a card with a counter too', () => {
    for (const k of ['xenosbane', 'combatMaster']) expect(card(k).find('.dk-rib').exists()).toBe(true)
  })

  it('marks it earned in the record, and the store saves', async () => {
    const w = card('irae')
    await w.find('.dk-earn input').setValue(true)
    expect(docket.record.irae.on).toBe(true)
    expect(docket.save).toBe('pending')
    expect(w.classes()).toContain('is-earned')
  })

  it('gives a rank no tick box: its Discord role holds it', () => {
    expect(card('rkScout').find('.dk-earn input').exists()).toBe(false)
    expect(card('rkScout').find('.dk-role').exists()).toBe(false) // nothing where it is not held (2026-12-28)
    docket.record = { rkScout: { on: true } }
    expect(card('rkScout').find('.dk-role').text()).toBe('Current')
    expect(card('rkScout').find('.dk-state').text()).toBe('Discord role')
  })

  it('only tells about Recruit and Scout: no ticks, no progress, no aspiration to write', () => {
    docket.record = { rkScout: { r: { 0: true } } } // ticked before the card lost its rows
    for (const k of ['rkRecruit', 'rkScout']) {
      const w = card(k, true)
      expect(w.find('.dt-path').exists(), k).toBe(true) // where they lead, as a path (2026-12-27)
      for (const gone of ['.dk-tick', '.dk-meter', '.dk-state']) expect(w.find(gone).exists(), k).toBe(false)
      // nothing to write: only the link to the rank's post
      expect(w.find('[data-at="write"]').exists(), k).toBe(false)
    }
    expect(card('rkBattleBrother', true).find('[data-at="write"]').text()).toContain('Write aspiration')
  })

  it('ticks and unticks an operation by hand on a card of the old design (a personal deed), keeping the record clean', async () => {
    const w = card('soloOps', true)
    const first = w.find('.dk-row .dk-tick')
    await first.trigger('click')
    expect(docket.record.soloOps.m).toStrictEqual({ 0: true })
    expect(first.attributes('aria-pressed')).toBe('true')
    await first.trigger('click')
    expect(docket.record.soloOps.m).toStrictEqual({})
  })

  it('takes no tick by hand on an operation in the new design: its whole report ticks it (user, 2026-12-24)', async () => {
    const w = card('numquam', true)
    const first = w.find('.dk-row .dk-tick')
    expect(first.attributes('aria-disabled')).toBe('true')
    await first.trigger('click')
    expect(docket.record.numquam).toBeUndefined()
  })

  it('ticks an operation when its report link is pasted', async () => {
    const w = card('numquam', true)
    expect(w.find('.dk-row input').exists()).toBe(false) // the field opens only to add a link
    await w.find('.dk-row .dk-rl-btn.add').trigger('click')
    const input = w.find('.dk-row input')
    await input.setValue(LINK)
    await input.trigger('change')
    expect(docket.record.numquam.l).toStrictEqual({ 0: LINK })
    expect(docket.record.numquam.m).toStrictEqual({ 0: true })
    // the field closes again, and the row shows the link
    expect(w.find('.dk-row input').exists()).toBe(false)
    expect(w.find('.dk-row .dk-rl-chip').attributes('href')).toBe(LINK)
  })

  it("sums the contest: each target's time into Stage 1's points, each round's score on top", async () => {
    docket.record = { rkCompanyAncient: {} }
    const w = card('rkCompanyAncient', true)
    const fields = w.findAll('.dk-score input')
    expect(fields).toHaveLength(7) // 4 targets, 3 rounds
    const type = async (f, v) => {
      await f.setValue(v)
      await f.trigger('change')
    }
    for (const f of fields.slice(0, 4)) await type(f, '20') // 80 minutes: 40 under the limit, 2 points
    await type(fields[4], '3–2')
    await type(fields[5], '1–3')
    await type(fields[6], '3–0')
    // each value confirmed by its tick once typed
    docket.record.rkCompanyAncient.r = Object.fromEntries([6, 7, 8, 9, 10, 11, 12].map((i) => [i, true]))
    await nextTick()
    const [one, two] = w.findAll('.dk-calc').map((c) => c.text())
    expect(one).toBe('1:20:00 · 2 points')
    expect(two).toBe('Rounds +1 · total 3 points')
    expect(docket.record.rkCompanyAncient.rs).toMatchObject({ 6: '20', 10: '3–2' })
    const post = docket.engine.app(docket.engine.BY.rkCompanyAncient)
    expect(post).toContain('Total time: 1:20:00 · Points: 2')
    expect(post).toContain('Score: 3–2')
    expect(post).toContain('Points after Stage 2: 3')
    // a confirmed value changed takes its tick back: the new result is provisional until it is ticked again
    await type(fields[0], '45')
    await type(fields[5], '0–3')
    expect(docket.record.rkCompanyAncient.r[6]).toBeUndefined()
    expect(docket.record.rkCompanyAncient.r[11]).toBeUndefined()
    expect(docket.record.rkCompanyAncient.r[7]).toBe(true)
    expect(w.findAll('.dk-calc').map((c) => c.text())).toEqual(['1:45:00 · 1 point · provisional', expect.stringContaining('provisional')])
    expect(docket.engine.app(docket.engine.BY.rkCompanyAncient)).toMatch(/provisional/i)
    // the same value typed again changes nothing
    await type(fields[1], '20')
    expect(docket.record.rkCompanyAncient.r[7]).toBe(true)
  })

  describe.each(['rkCompanyAncient', 'rkCompanyChampion'])('the contest of %s', (k) => {
    const TARGETS = [6, 7, 8, 9]
    const ROUNDS = [10, 11, 12]
    const at = (rows, values) => Object.fromEntries(values.map((v, j) => [rows[j], v]))
    /** times and scores typed, rows ticked → the two sums on the card, and the post. */
    const read = (times, scores = [], ticked = [...TARGETS, ...ROUNDS]) => {
      docket.record = { [k]: { rs: { ...at(TARGETS, times), ...at(ROUNDS, scores) }, r: at(ticked, ticked.map(() => true)) } }
      const [one, two] = card(k, true)
        .findAll('.dk-calc')
        .map((c) => c.text())
      return { one, two, post: docket.engine.app(docket.engine.BY[k]) }
    }

    it('takes one time of four as begun, not as a result', () => {
      const { one, two, post } = read(['25'], ['3–2'], [])
      expect(one).toBe('1 of 4 times · 25:00 so far')
      expect(two).toBe('Rounds +1 · Stage 1 still open')
      expect(docket.rules.status(BY[k])).toBe('prog')
      expect(docket.rules.prog(BY[k])).toBe(0) // nothing is confirmed by typing
      expect(docket.record[k].r).toEqual({})
      expect(post).toContain('1 of 4 times · 25:00 so far (provisional)')
      expect(post).not.toMatch(/\d points?\b|Points/)
    })

    it('marks four times without their ticks as provisional, in the post too, and keeps them', () => {
      const { one, post } = read(['20', '20', '20', '20'], [], TARGETS.slice(0, 2))
      expect(one).toBe('1:20:00 · 2 points · provisional')
      expect(post).toContain('Total time: 1:20:00 · Points: 2 (provisional)')
      expect(post.match(/✅/g)).toHaveLength(2)
      expect(post.match(/Not confirmed yet/g)).toHaveLength(2)
      expect(post.match(/Time: 20/g)).toHaveLength(4)
    })

    it('gives four confirmed times of 20 minutes 2 points, and 3 after two rounds won and one lost', () => {
      const { one, two, post } = read(['20', '20', '20', '20'], ['3–2', '1–3', '3–0'])
      expect(one).toBe('1:20:00 · 2 points')
      expect(two).toBe('Rounds +1 · total 3 points')
      expect(post).toContain('> -# Total time: 1:20:00 · Points: 2\n')
      expect(post).toContain('> -# Points after Stage 2: 3\n')
      expect(post).not.toContain('rovisional')
    })

    it('keeps exactly two hours in the contest, with 0 points', () => {
      const { one, two } = read(['30', '30', '30', '30'], ['3–2', '3–1', '1–3'])
      expect(one).toBe('2:00:00 · 0 points')
      expect(two).toBe('Rounds +1 · total 1 point')
    })

    it('is out over two hours, and no later round makes that a result', () => {
      const { one, two, post } = read(['30', '30', '30', '30:01'], ['3–2', '3–1', '1–3'])
      expect(one).toBe('2:00:01 · over 2 h: out')
      expect(two).toBe('Out after Stage 1')
      expect(post).toContain('Total time: 2:00:01 · over the 2 hour limit: eliminated')
      expect(post).toContain('Eliminated in Stage 1')
      expect(post).not.toContain('Points')
    })

    it('says in the post that 0 points after Stage 2 is out', () => {
      const { two, post } = read(['20', '20', '20', '20'], ['1–3', '1–3', '2–3'])
      expect(two).toBe('Rounds -3 · total -1 point: out')
      expect(post).toContain('Points after Stage 2: -1 · eliminated')
    })

    it('keeps each stage under its heading when its first row is not ticked', () => {
      const { post } = read(['20', '20', '20', '20'], ['3–2', '3–1', '3–0'], [7, 8, 9, 11, 12])
      const lines = post.split('\n')
      const [s1, s2] = ['Stage 1', 'Stage 2'].map((s) => lines.findIndex((l) => l.startsWith('- ' + s)))
      expect(s1).toBeGreaterThan(-1)
      expect(s2).toBeGreaterThan(s1)
      expect(post.match(/^- Stage/gm)).toHaveLength(2)
      expect(lines[s1 + 1]).toContain('(provisional)')
      const first = docket.engine.plain(BY[k].req[6].t)
      expect(lines.find((l) => l.includes(first))).toContain('Not confirmed yet')
      expect(lines.slice(s1, s2).filter((l) => l.includes('✅'))).toHaveLength(3)
      expect(lines.slice(s2).filter((l) => l.includes('✅'))).toHaveLength(2)
    })

    it('counts no round from a score it cannot read, keeps what was typed, and calls nothing final', () => {
      const { two, post } = read(['20', '20', '20', '20'], ['3abc2', '3:2:1', '1–3'])
      expect(two).toBe('Rounds -1 · total 1 point · provisional')
      expect(post).toContain('Points after Stage 2: 1 (provisional)')
      expect(docket.record[k].rs[10]).toBe('3abc2')
    })

    it('is provisional while a draft disputes one of its rows, though every row is ticked', () => {
      docket.drafts = [{ conflict: true, changes: { [k]: { was: { rs: { 6: '20' } }, mine: { rs: { 6: '2' } } } } }]
      const { one, two, post } = read(['20', '20', '20', '20'], ['3–2', '3–2', '3–2'])
      expect(one).toBe('1:20:00 · 2 points · provisional')
      expect(two).toBe('Rounds +3 · total 5 points · provisional')
      expect(post).toContain('Points after Stage 2: 5 (provisional)')
      expect(post.match(/Not confirmed yet/g)).toHaveLength(1)
      docket.dropDraft()
      expect(read(['20', '20', '20', '20'], ['3–2', '3–2', '3–2']).one).toBe('1:20:00 · 2 points')
    })

    it('leaves a stage out of the post that has nothing in it', () => {
      expect(read([], [], []).post).not.toContain('Stage')
    })
  })

  it('names the heading of a group in an application though its first row is not ticked', () => {
    const { furnace } = docket.engine.BY
    docket.record = { furnace: { r: { 1: true, 2: true } } }
    const lines = docket.engine.app(furnace).split('\n')
    const head = lines.indexOf('> - ' + docket.engine.tok(furnace.req[0].hd))
    expect(head).toBeGreaterThan(-1)
    expect(lines[head + 1]).toMatch(/^> {3}- /)
  })

  it('asks for the held rank\'s date on its "held for 30 days" row, names the rank once, and ticks it', async () => {
    docket.record = { rkCompanyVeteran: { on: true } }
    const w = card('rkCompanyAncient', true)
    expect(w.findAll('.dk-auto').filter((x) => x.text().includes('Company Veteran'))).toHaveLength(1)
    const since = w.find('.dk-since input')
    expect(since.element.value).toBe('')
    await since.setValue('2025-01-01')
    await since.trigger('change')
    expect(docket.record.rkCompanyVeteran.date).toBe('2025-01-01') // the rank card's own Held since
    expect(w.find('.dk-since b').text()).toMatch(/^\d+ days$/)
    expect(w.findAll('.dk-row')[1].classes()).toContain('on')
  })

  it('takes every report of a row that asks for several, and ticks it with the last', async () => {
    const k = 'rkBattleBrother'
    docket.record = { [k]: { rl: { 3: LINK + '0' } } } // the one link it took before
    const w = card(k, true)
    const row = () => w.findAll('.dk-row')[3]
    const inputs = () => row().findAll('.dk-links input')
    for (let j = 1; j < 8; j++) {
      expect(row().classes()).not.toContain('on')
      await inputs()[j].setValue(LINK + j)
    }
    expect(inputs()).toHaveLength(8)
    expect(row().classes()).toContain('on')
    expect(docket.record[k].ll[3]).toEqual([...Array(8)].map((_, j) => LINK + j))
    expect(docket.record[k].rl).toEqual({})
    const post = docket.engine.app(docket.engine.BY[k])
    expect(post).toContain(`Reports: [1](${LINK}0) · [2](${LINK}1)`)
    expect(post).toContain(`[8](${LINK}7)`)
    await inputs()[0].setValue('')
    expect(docket.record[k].ll[3]).toHaveLength(7)
    expect(inputs()[0].element.value).toBe(LINK + '1')
  })

  it('asks for no report where only an accolade meets the row of a rank', () => {
    const row = (k, i) => card(k, true).findAll('.dk-solo > .dk-row')[i]
    expect(row('rkTerminator', 1).find('.dk-rl').exists()).toBe(false)
    expect(row('rkTerminator', 1).text()).toContain('Ticks itself from your earned accolade')
    // a screenshot or reports will do as well
    expect(row('rkBattleBrother', 1).find('.dk-rl').exists()).toBe(true)
    expect(row('rkCompanyVeteran', 3).find('.dk-links').exists()).toBe(true)
    docket.record = { [BY.rkTerminator.req[1].a[0]]: { on: true } }
    expect(row('rkTerminator', 1).classes()).toContain('on')
    expect(row('rkTerminator', 1).text()).not.toContain('Ticks itself')
    docket.record = { rkTerminator: { rl: { 1: LINK } } } // pasted before: stays stored, unseen (user, 2026-12-18)
    expect(row('rkTerminator', 1).find('.dk-rl').exists()).toBe(false)
  })

  it('takes the names of those who recommend, ticks the row with the last and writes them in the aspiration', async () => {
    const k = 'rkSergeant'
    const i = BY[k].req.findIndex((x) => x.who)
    const w = card(k, true)
    const row = () => w.find('.dk-row-who').element.closest('.dk-row')
    for (const name of ['@one', '@two', '@three']) {
      expect(row().classList.contains('on')).toBe(false)
      await w.find('.dk-row-who input').setValue(name)
      await w.find('.dk-row-who input').trigger('keydown', { key: 'Enter' })
    }
    expect(row().querySelector('.dk-rl')).toBe(null) // the names are the proof
    expect(docket.record[k].rn).toEqual({ [i]: '@one, @two, @three' })
    expect(row().classList.contains('on')).toBe(true)
    expect(w.find('.dk-row-who').text()).toContain('3 / 3')
    const post = docket.engine.app(docket.engine.BY[k])
    for (const name of ['@one', '@two', '@three']) expect(post).toContain('>   - ' + name)
  })

  it('keeps a personal deed out of the honours, with a post but nothing to apply for', async () => {
    docket.record = { soloOps: { m: allOps('soloOps') } }
    const w = card('soloOps', true)
    expect(w.findAll('.dk-ops .dk-row.on')).toHaveLength(13)
    await w.find('.dk-earn input').setValue(true)
    expect(docket.record.soloOps).toMatchObject({ on: true, m: allOps('soloOps') })
    expect(docket.summary.honours).toBe(0)
    expect(w.find('[data-at="write"]').text()).toBe('Write post')
    expect(w.text()).not.toContain('Granted post')
    const post = docket.engine.app(docket.engine.BY.soloOps)
    expect(post).toContain('**True Solo**')
    expect(post).not.toContain('Applicant')
  })

  it("heads a company accolade's operations with what each must meet, and shows no prose", () => {
    const w = card('gloomWalkers', true)
    expect(w.find('.dk-ops-hd').text()).toContain('one VIP')
    expect(w.findAll('.dk-ops .dk-row')).toHaveLength(BY.gloomWalkers.ms.length)
    expect(BY.gloomWalkers.d).toBeUndefined()
    expect(card('irae', true).find('.dk-ops-hd').exists()).toBe(false)
  })

  it('asks for a screenshot, not a report, on a row a screenshot proves', () => {
    const i = BY.dragonguard.req.findIndex((x) => x.proof)
    const row = card('dragonguard', true).findAll('.dk-row').find((r) => r.text().includes('Extermination Ordeals'))
    expect(i).toBeGreaterThan(-1)
    expect(row.text()).toContain('Attach a screenshot when posting')
    expect(row.text()).not.toContain('Automatic')
    expect(row.find('.dk-rl').exists()).toBe(false)
  })

  it('asks for no report on a deed that screenshots prove', async () => {
    const w = card('ewClasses', true)
    expect(w.findAll('.dk-tick')).toHaveLength(7)
    expect(w.find('.dk-rl').exists()).toBe(false)
    await w.find('.dk-tick').trigger('click')
    const post = docket.engine.app(docket.engine.BY.ewClasses)
    expect(post).not.toContain('attached') // the screenshots show themselves
    expect(post).toContain('> - Tactical at Level 8')
    expect(post).not.toContain('Assault')
  })

  it('asks a Scout for the date; the 15 operations are checked in Discord, so no report fields', async () => {
    docket.record = { rkScout: { on: true } }
    const w = card('rkBattleBrother', true)
    const row = () => w.findAll('.dk-row')[0]
    expect(row().find('.dk-links').exists()).toBe(false)
    await row().find('.dk-since input').setValue('2025-01-01')
    expect(docket.record.rkScout.date).toBe('2025-01-01')
    expect(row().classes()).toContain('on')
  })

  it('groups a post paragraph and the rows it asks for into one block with its count', () => {
    docket.record = { dragonguard: { r: { 2: true } } }
    const w = card('dragonguard', true)
    const blocks = w.findAll('.dk-blk')
    expect(blocks).toHaveLength(1) // the teams' Siege rows stand in their trackers (inTracker)
    expect(blocks[0].findAll('.dk-row')).toHaveLength(3)
    expect(blocks[0].find('.dk-blk-hd .dk-sec-n').text()).toBe('1 / 3')
  })

  it('shows a requirement met by the record as ticked, and says why', () => {
    docket.record = { proTotalum: { on: true } }
    const w = card('rkBattleBrother', true)
    const auto = w.findAll('.dk-tick').filter((t) => t.attributes('title'))
    expect(auto.length).toBeGreaterThan(0)
    expect(auto[0].attributes('aria-pressed')).toBe('true')
  })

  it('counts a Draconis medal up and down, never below zero', async () => {
    const w = card('dmCuprum')
    const [less, more] = w.findAll('.dk-head .dk-count button')
    await more.trigger('click')
    await more.trigger('click')
    await less.trigger('click')
    await less.trigger('click')
    await less.trigger('click')
    expect(docket.record.dmCuprum.n).toBe(0)
    await more.trigger('click')
    expect(w.find('.dk-state').text()).toContain('Earned')
  })

  // Codex 11, 2026-12-30: once the history holds a medal it alone counts them ("Counted from your medal history")
  it('counts a Draconis medal by hand only while the history holds none', () => {
    const h = (p) => ({ _dm: { h: [{ y: '2026', mo: 'January', p, u: LINK, x: '' }] }, dmCuprum: { n: 1, cl_n: { 0: LINK } } })
    const shown = (k) => { const w = card(k, true); return [w.find('.dk-count-n').text(), w.findAll('.dk-count button').length, w.find('.dk-ctr-links').exists()] }
    docket.record = h('25')
    expect(shown('dmCuprum')).toEqual(['1', 0, false])
    docket.record = h('') // a month without its points yet
    expect(shown('dmCuprum')).toEqual(['1', 2, true])
    docket.record = { ...h('25'), xenosbane: { n: 1 } }
    expect(shown('xenosbane')[1]).toBe(2) // any other counted card as before
  })

  // Codex 14, 2026-12-30: a post entered by hand before the history counted is not lost with the count
  it('shows a medal’s post that no month of the history has, until it is taken out', async () => {
    const own = LINK + '7'
    docket.adopt({ _dm: { h: [{ y: '2026', mo: 'January', p: '25', u: LINK, x: '' }] }, dmCuprum: { n: 3, cl_n: { 0: own, 1: LINK } } }, 1)
    const w = card('dmCuprum', true)
    const fields = () => w.findAll('.dk-ctr-links .dk-field input').map((i) => i.element.value)
    expect([w.find('.dk-count-n').text(), fields(), w.find('.dk-ctr-links').text()]).toEqual(['1', [own], expect.stringContaining('no month of your medal history')])
    await w.find('.dk-ctr-links .dk-field input').setValue('')
    await w.vm.$nextTick()
    expect([docket.record.dmCuprum, w.find('.dk-ctr-links').exists()]).toEqual([{ n: 1, cl_n: { 0: LINK } }, false])
  })

  it('shows the notes field only for a note an older record has: it can be changed, and is dropped when emptied', async () => {
    expect(card('numquam', true).find('.dk-field.wide').exists()).toBe(false)
    docket.record = { numquam: { note: 'old' } }
    const w = card('numquam', true)
    const note = w.find('.dk-field.wide input')
    await note.setValue('  with the 3rd  ')
    await note.trigger('change')
    expect(docket.record.numquam.note).toBe('with the 3rd')
    await note.setValue('')
    await note.trigger('change')
    expect(docket.record.numquam).not.toHaveProperty('note')
  })

  const press = (w, text) =>
    w
      .findAll('button')
      .find((b) => b.text() === text)
      .trigger('click')

  it('files the current team and operations as a run, then clears them', async () => {
    docket.record = { irae: { team: '@a, @b', m: { 0: true } } }
    const w = card('irae', true)
    await w
      .findAll('button')
      .find((b) => b.text() === 'Save current run')
      .trigger('click')
    expect(docket.record.irae.team).toBe('@a, @b') // most operations are open: asked first
    await press(w, 'Save anyway')
    expect(docket.record.irae.team).toBe('')
    expect(docket.record.irae).not.toHaveProperty('m')
    expect(w.findAll('.dk-run')).toHaveLength(1)
    expect(w.findAll('.dk-run .dk-team-list span').map((x) => x.text())).toEqual(['@a', '@b']) // the run just filed opens, to add its link
  })

  // the six Siege Mode accolades (user, 2026-12-22): two brothers, and the run's map, Fortress or Hive, filed with it
  it('asks a Siege card for its map and two brothers, and files the map with the run', async () => {
    docket.record = { mors: { on: true, team: '@a', u: 'https://discord.com/channels/1/2/3' } }
    const w = card('mors', true)
    expect(w.find('[data-at="team"] input').attributes('placeholder')).toBe('Add another name') // one of two named, room for the second
    await w.find('[data-at="sm-c-Hive"]').trigger('click')
    expect(docket.record.mors.sm).toEqual({ c: 'Hive' })
    expect(w.find('.dk-save-hint').text()).toContain('the Siege map')
    expect(docket.engine.app(BY.mors)).toContain('> -# Map: :SiegeHive: Siege Hive')
    await press(w, 'Save current run')
    expect(docket.record.mors.runs.at(-1)).toMatchObject({ map: 'Hive' })
    expect(docket.record.mors).not.toHaveProperty('sm')
    expect(w.findAll('.dk-run-line').at(0).text()).toContain('Siege Hive') // newest first
    // the two leaderboards write a report to pass on, not an application
    // and name each member's class: you, then the team (user, 2026-12-22)
    docket.record = { cineres: { team: 'Brother A, Brother B' } }
    const cin = card('cineres', true)
    const picks = () => cin.findAll('.dk-classes select')
    expect(cin.findAll('.dk-class-name').map((x) => x.text())).toEqual(['You', 'Brother A', 'Brother B'])
    await picks()[0].setValue('Heavy')
    await picks()[2].setValue('Sniper')
    expect(docket.record.cineres.tc).toEqual({ me: 'Heavy', 'Brother B': 'Sniper' })
    await picks()[0].setValue('')
    expect(docket.record.cineres.tc).toEqual({ 'Brother B': 'Sniper' })
    expect(card('mors', true).find('.dk-classes').exists()).toBe(false) // only a report that names them
    for (const k of ['ardens', 'cineres']) expect(card(k, true).find('[data-at="write"]').text(), k).toBe('Write report')
    // the channel it is posted in, beside what Write writes
    expect(card('cineres', true).find('#dk-cineres-dwrite a').attributes('href')).toBe('https://discord.com/channels/1322056087792521269/1510039761266671747')
    for (const k of ['immortalis', 'immsolo', 'obsidio', 'ardens', 'cineres']) {
      const c = card(k, true)
      expect([BY[k].teamMax, c.findAll('[data-at^="sm-c-"]').length], k).toEqual([2, 2])
    }
  })

  it('files a siege’s report link and note with its run, then clears them', async () => {
    const u = 'https://discord.com/channels/1/2/3'
    docket.record = { mors: { on: true, team: '@a, @b', u: ` ${u} `, note: ' Run with the Tactical ' } }
    const w = card('mors', true)
    expect(w.find('.dk-save-hint').text()).toContain('the team members, the report link, the note as the next team, then clears them')
    await press(w, 'Save current run')
    // run 1 is the one that earned it, which nobody filed; this one is run 2
    expect(docket.record.mors).toMatchObject({ team: '', runs: [{ t: '', u: '' }, { t: '@a, @b', u, note: 'Run with the Tactical' }] })
    const ids = docket.record.mors.runs.map((r) => r.id)
    expect(ids.every((id) => /^[0-9a-f]{8}$/.test(id)) && ids[0] !== ids[1]).toBe(true) // each run its own, for a draft (draft.js)
    expect(docket.record.mors).not.toHaveProperty('u')
    expect(docket.record.mors).not.toHaveProperty('note')
    const field = w.find('.dk-run-form input:not([type="date"]):not([placeholder])')
    expect(field.element.value).toBe('Run with the Tactical')
    await field.setValue('Run with the Heavy')
    await field.trigger('change')
    expect(docket.record.mors.runs[1].note).toBe('Run with the Heavy')
    expect(docket.engine.runsTable(docket.engine.BY.mors)).toContain('> @b\n> -# Run with the Heavy')
  })

  // Mechadendrite Praeceptor counts the builds of Peritus Comperio (user, 2026-12-22): each run files its build class
  it('files Peritus Comperio’s build class with each run, and lets a run’s class be set', async () => {
    docket.record = { perComperio: { cls: 'Heavy', team: '@a, @b' } }
    const w = card('perComperio', true)
    await w.find('.dk-earn input').setValue(true) // the build that earned it is run 1
    await press(w, 'Mark as earned anyway') // the trials are not ticked: asked first
    expect(docket.record.perComperio.runs.map((r) => r.cls)).toEqual(['Heavy'])
    expect(docket.record.perComperio).not.toHaveProperty('cls') // the next build picks its own
    docket.mutate((en) => Object.assign(en.S('perComperio'), { cls: 'Sniper', team: '@a, @c' }))
    await w.vm.$nextTick()
    expect(w.find('.dk-save-hint').text()).toContain('the build class')
    await press(w, 'Save current run')
    if (w.findAll('button').some((b) => b.text() === 'Save anyway')) await press(w, 'Save anyway')
    expect(docket.record.perComperio.runs.map((r) => r.cls)).toEqual(['Heavy', 'Sniper'])
    expect(w.findAll('.dk-run-line').at(0).text()).toContain('Sniper') // newest first
    await w.find('.dk-run-form select').setValue('Tactical')
    expect(docket.record.perComperio.runs[1].cls).toBe('Tactical')
  })

  // Build Requirements (user, 2026-12-22): the build's post in the Armoury, not a report
  it('asks Comperio and Praeceptor for their builds’ posts in the Armoury', async () => {
    docket.record = {}
    const w = card('perComperio', true)
    const row = w.find('[data-at="rl-1"]')
    expect(row.text()).toContain('+ Build link')
    await row.find('button').trigger('click')
    expect(row.find('input').attributes('placeholder')).toBe('Paste the build link')
    expect(row.find('.dk-rl-help').text()).toBe('From The Armoury ↗: right-click the build’s post (long-press on a phone) and choose Copy Message Link.')
    const p = card('armPraeceptor', true)
    expect(p.find('.dk-links summary').text()).toContain('Builds')
    expect(p.find('[data-at="ll-1-0"]').attributes('placeholder')).toBe('Build 1: Discord message link')
    const u = 'https://discord.com/channels/1322056087792521269/1360757551008059554/3'
    docket.record = { armPraeceptor: { ll: { 1: [u, u + 4, u + 5] } } } // met by its three links, no tick (Codex, 2026-12-26)
    // under Requirements since 2026-12-26: the row, its builds the proof under it
    expect(docket.engine.app(BY.armPraeceptor)).toContain(`## Requirements\n> -# Three own builds (Anvil or Forge) in the Armoury, published or updated in the last 90 days\n> - Builds: [1](${u}) · [2](${u}4) · [3](${u}5)`)
    // user, 2026-12-22: no ✅ under the Gameplay Requirements, which list only what is met; a confirmation under Requirements keeps its own
    docket.record = { perComperio: { r: { 0: true, 1: true }, rl: { 1: u } } }
    const [req, gameplay] = docket.engine.app(BY.perComperio).split('## Gameplay Requirements')
    expect([req.includes('> - ✅'), gameplay.includes('✅')]).toEqual([true, false])
  })

  // three different posts (Codex, 2026-12-26): one linked twice stays editable, counts once and says so
  it('counts a build post linked twice once on Praeceptor, and says so under it', () => {
    const u = 'https://discord.com/channels/1322056087792521269/1360757551008059554/333333333333333333'
    docket.record = { armPraeceptor: { ll: { 1: [u, u + '/', u.replace('333', '444')] } } }
    const w = card('armPraeceptor', true)
    expect(w.find('.dk-req-links summary .dk-sec-n').text()).toBe('2 / 3')
    expect(w.find('.dk-twin-note').text()).toBe('Build 2: This build post is already linked. Add a different build post.')
    expect(w.find('[data-at="ll-1-1"]').attributes('aria-describedby')).toBe(w.find('.dk-twin-note').attributes('id'))
    expect(w.find('.dk-req-links').attributes('open')).toBeDefined() // three links, two posts: open with its note (Codex, 2026-12-27)
  })

  // Codex, round 4 (2026-12-27): an import with a twin past three posts keeps it, shown in a field of its own with its note
  it('shows a stored build link past the three, and folds once three posts are in', () => {
    const u = 'https://discord.com/channels/1322056087792521269/1360757551008059554/333333333333333333'
    docket.record = { armPraeceptor: { ll: { 1: [u, u.replace('333', '444'), u.replace('333', '555'), u] } } }
    const w = card('armPraeceptor', true)
    expect(w.find('.dk-req-links summary .dk-sec-n').text()).toBe('3 / 3')
    expect(w.find('.dk-req-links').attributes('open')).toBeUndefined()
    expect(w.find('[data-at="ll-1-3"]').exists()).toBe(true)
    expect(w.find('.dk-twin-note').text()).toMatch(/^Build 4:/)
  })

  // Medica Ignis (user, 2026-12-22): the ten Forging Trials in a tracker with its own post, as the Final Vault's events
  // the card in the application's order (user, 2026-12-22): Requirements, then Gameplay Requirements with the operations first
  it.each([['perComperio', ['Requirements', 'Gameplay Requirements', 'Operations', 'rows']]])(
    'lays %s out as its application',
    (k, want) => {
      docket.record = {}
      const w = card(k, true)
      // the new design (user, 2026-12-25): a panel each, Requirements, then Gameplay Requirements with the operations first
      expect(w.findAll('.dk-run-title').map((h) => h.text().replace(/\s*\d+ \/ \d+$/, ''))).toEqual(want.slice(0, 2))
      const game = w.findAll('section.dk-checks')[1].element
      const marks = [...game.querySelectorAll('.dk-ops-t, .dk-st-reqs .dk-solo, .dk-st-reqs .dk-blk')].map((e) => (e.matches('.dk-ops-t') ? 'Operations' : 'rows'))
      expect(marks.filter((m, i) => m !== marks[i - 1])).toEqual(want.slice(2)) // runs of rows as one
    },
  )

  // Custis Antiqui (user, 2026-12-22): its modifiers by mission and the Vanguard rule behind the bar's button
  // The Apothecarion as detail views (user, 2026-12-23): the banner and the current run around the card's own checks
  // user, 2026-12-25: official pictures only for the Apothecarion, the 1st Company and the Deathwatch; every other card wears its ribbon's cloth
  // user, 2026-12-25: the modifiers have their panel below, never the banner's text, also where only the post lists them
  it('puts the modifiers a post lists into their panel, not into the banner', async () => {
    docket.record = {}
    for (const k of ['ictus', 'purgatus', 'dracoPrimus']) {
      const w = card(k, true)
      expect([k, w.find('.dt-hero').text()]).not.toEqual([k, expect.stringContaining('Modifier')])
      const panel = w.find('.dt-p-mods')
      expect([k, panel.exists()]).toEqual([k, true])
    }
    const w = card('purgatus', true)
    await w.find('.dt-p-mods .dt-panel-fold').trigger('click') // folded to begin with
    expect(w.findAll('.dt-p-mods .dt-mgroup')).toHaveLength(2) // two sets under one heading stay apart
    expect(bannerBtns(w)).toEqual(['Read lore', 'Post on Discord'])
    expect(w.text().replace(w.find('.dt-p-mods').text(), '')).not.toContain('Technological Revolution')
  })

  it('offers no Write on a rank only command gives, and its next step writes nothing', () => {
    docket.record = {}
    for (const k of ROLE_ONLY) {
      expect([k, card(k, true).findAll('button').map((b) => b.text()).filter((t) => /Write|Aspiration/.test(t))]).toEqual([k, []])
      expect([k, nextStep(BY[k], docket).at]).not.toEqual([k, 'write'])
    }
    expect(card('rkSergeant', true).text()).toContain('Write aspiration') // an ordinary rank keeps it
  })

  it('draws the ribbon as the banner where no official picture is', () => {
    docket.record = {}
    for (const [k, cloth] of [['libWarp', true], ['rkBattleBrother', true], ['irae', true], ['apoVault', false], ['stormProven', false], ['xenosbane', false], ['rkCompanyAncient', false]])
      expect([k, card(k, true).find('.dt-hero .dt-cloth').exists()]).toEqual([k, cloth])
  })

  it.each(['apoVault', 'apoMedica', 'apoCustis', 'apoLitany', 'apoSublata'])('wraps %s in the banner and the current run', (k) => {
    docket.record = {}
    const w = card(k, true)
    expect(w.find('.dt-hero .dt-title').text()).toBe(BY[k].n)
    expect(w.find('.dt-eyebrow').text()).toContain('Apothecarion')
    expect(w.find('.dk-tabs').exists()).toBe(false) // its buttons are in the banner
    expect(w.find('.dk-checks-foot').exists()).toBe(false) // Write and Save are in the current run
    expect(w.findAll('[data-at="write"]')).toHaveLength(1)
    expect(w.find('.dt-p-run [data-at="write"]').exists()).toBe(true)
    expect(w.find('.dt-p-run .dt-big').text()).toMatch(/^\d+ \/ \d+$/)
  })

  // the shell's checks as the detail views': Requirements and Gameplay Requirements apart, each with its count (user, 2026-12-23)
  it.each(['apoVault', 'apoMedica'])('splits %s into Requirements and Gameplay Requirements', (k) => {
    docket.record = {}
    const w = card(k, true)
    // the Requirements in the post's words, as the detail views show them
    expect(w.find('.dt-p-req .dt-panel-t').text()).toBe('Requirements')
    expect(w.findAll('.dt-p-req .dt-line')).toHaveLength(BY[k].hero.reqs.length)
    expect(w.findAll('.dt-p-req .dt-line').length).toBe(BY[k].req.filter((x) => x.sec).length)
    const heads = w.findAll('.dk-checks .dk-run-title').map((h) => h.text().replace(/\s+/g, ' '))
    expect(heads).toEqual([expect.stringMatching(/^Gameplay Requirements \d+ \/ \d+$/)])
    expect(w.find('.dk-ful').exists()).toBe(false) // the count is in the head
    expect(w.findAll('.dt-sub').map((x) => x.text())).toEqual((BY[k].hero.notes || []).map(([t]) => t)) // the post's notes
  })

  // Verification folds in a panel of its own, as Modifier requirements does (user, 2026-12-27); the other notes stay open
  it('folds the Deathwatch’s Verification and opens it on a click', async () => {
    docket.record = {}
    const w = card('tresVictoriae', true)
    const notes = BY.tresVictoriae.hero.notes
    expect(w.findAll('.dt-sub').map((x) => x.text())).toEqual(notes.map(([t]) => t).filter((t) => t !== 'Verification'))
    // one flow (user, 2026-12-27): what every operation asks stands under the lead over the operations, Siege Mode heads its rows
    expect(w.find('.dt-sub').exists()).toBe(false)
    expect(w.findAll('.dt-lead .dt-lead-lines li').map((x) => x.text())).toEqual([
      expect.stringContaining('Geneseed'),
      expect.stringContaining('incapacitations for each Operation'),
    ])
    const siege = w.find('.dk-blk-hd.is-lead')
    expect(siege.text()).toMatch(/^In\s+Siege Mode, complete the following requirements:\s*0 \/ 3$/)
    expect(siege.element.closest('.dk-blk').querySelectorAll('.dk-row')).toHaveLength(3)
    const fold = w.find('.dt-p-verify .dt-panel-fold')
    expect([fold.text(), fold.attributes('aria-expanded')]).toEqual(['Verification', 'false'])
    expect(w.find('.dt-p-verify .dt-line').exists()).toBe(false)
    await fold.trigger('click')
    // its screenshots as a small table, total in the caption, the loadout rule under it (user, 2026-12-27)
    expect(['.dt-shots-t', '.dt-shots-total'].map((c) => w.find(c).text())).toEqual(['Screenshots', '8–9 in total'])
    expect(w.findAll('.dt-shot-n [aria-hidden]').map((x) => x.text())).toEqual(['1', '3', '1', '1', '3'])
    expect(w.find('.dt-shot').text()).toContain('Victory (Objectives) screen')
    expect(w.find('.dt-shots-note').text()).toBe('Reports with missing screenshots will not be counted.')
    // where the report goes with them (user, 2026-12-27)
    expect(w.find('.dt-shots-where a').attributes('href')).toBe('https://discord.com/channels/1322056087792521269/1322056090468356099')
    expect(w.findAll('.dt-p-verify .dt-line').map((x) => x.text())).toEqual([expect.stringMatching(/^All three loadout slots/), expect.stringMatching(/^For example/)])
  })

  // Final Vault's notes stand over their rows, none below (user, 2026-12-24); on the card only, never in the post
  // one row, Host two Apothecarion events, met by its two events' reports, which have no circle of their own (user, 2026-12-25)
  it('ticks Final Vault’s events row by its two reports alone', async () => {
    docket.record = { apoVault: {} }
    const w = card('apoVault', true)
    const head = () => w.find('[data-at="r-14"]').attributes('aria-pressed')
    const sub = w.findAll('.dk-row.is-sub')
    expect([sub.length, sub[0].find('.dk-tick').attributes('aria-disabled'), head()]).toEqual([2, 'true', 'false'])
    await sub[0].find('.dk-tick').trigger('click')
    expect(docket.record.apoVault.r).toBeUndefined() // no tick by hand
    for (const i of [4, 5]) {
      await w.find(`[data-at="rl-${i}"] .dk-rl-btn`).trigger('click')
      await w.find(`[data-at="rl-${i}"] input`).setValue(LINK + i)
    }
    expect(head()).toBe('true')
    await w.find('[data-at="rl-5"] .dk-rl-btn').trigger('click')
    await w.find('[data-at="rl-5"] input').setValue('')
    expect([docket.record.apoVault.r?.[5], head()]).toEqual([undefined, 'false']) // emptied, it goes again
    expect(w.find('.dk-checks .dk-run-title').text()).toMatch(/\b0 \/ 4$/) // the events count once, as their row, and the seven companies as theirs (11 before)
  })

  it('puts Final Vault’s notes over their rows', () => {
    docket.record = {}
    const w = card('apoVault', true)
    const over = w.findAll('.dk-over').map((u) => u.text())
    expect([over.length, w.findAll('.dt-sub').length]).toEqual([3, 0])
    expect(over[2]).toBe('These can be done with members from 2 different companies at the same time.')
    expect(over[0]).toContain('you can still finish all the missions you had left together')
    expect(over[1]).toContain('You can participate in your own events.')
    expect(docket.engine.app(BY.apoVault)).not.toContain('participate in your own events')
    // a name links once in the checks, and a card only: Irae Draconis behind the 18th Legion (user, 2026-12-25)
    expect(w.findAll('.dk-checks .dk-term').map((x) => x.attributes('to') ?? x.text())).toHaveLength(1)
  })

  // its detail view (user, 2026-12-23): the Vanguard rule under the missions, each modifier counted on its own map
  // no tick by hand on an operation of a detail view (user, 2026-12-24): its whole report ticks it, a status circle shows it, and
  // emptied or unfinished the tick goes. Operations of any kind (every Chaos one, Uncorrupted Flame) stand as the small rows, ticks and all
  // ... and their box takes no click either: the report alone ticks it there too (user, 2026-12-24)
  it('keeps the small rows on a card that names no maps, ticked by their report alone', async () => {
    docket.record = { recFlame: {} }
    const w = card('recFlame', true)
    const i = BY.recFlame.ms[0]
    expect(w.findAll('.dk-ops .dt-orb, .dk-op-pic')).toEqual([]) // the Requirements keep their circles
    await w.find(`[data-at="m-${i}"]`).trigger('click')
    expect(docket.record.recFlame.m).toBeUndefined()
    await w.find(`[data-at="l-${i}"] .dk-rl-btn`).trigger('click')
    await w.find(`[data-at="l-${i}"] input`).setValue(LINK + 1)
    expect([docket.record.recFlame.m, w.find(`[data-at="m-${i}"]`).attributes('aria-pressed')]).toEqual([{ [i]: true }, 'true'])
    await w.find(`[data-at="l-${i}"] .dk-rl-btn`).trigger('click')
    await w.find(`[data-at="l-${i}"] input`).setValue('')
    expect(docket.record.recFlame.m?.[i]).toBeUndefined()
  })
  // what the report proves stands in the Requirements as a plain line, never ticked nor counted (Black Helm's duo; user, 2026-12-24)
  it('shows Black Helm’s duo among its Requirements, with no state', () => {
    docket.record = { blackHelm: {} }
    const w = card('blackHelm', true)
    const plain = w.find('.dt-p-req .dt-plain .dt-rule')
    expect(plain.text().replace(/\s+/g, ' ')).toBe('The other member must belong to the 18th Legion.') // no emoji here
    expect(plain.findAll('b').map((b) => b.text())).toContain('18th Legion') // bold, no link
    expect([w.find('.dt-p-req .dt-plain .dt-orb').exists(), w.find('.dt-p-req .dt-panel-n').text()]).toEqual([false, '0 / 1'])
    // its two sub-lines in place of the Squad Restrictions below, which are gone (user, 2026-12-24)
    expect(w.findAll('.dt-p-req .dt-plain .dt-alt').map((x) => x.text())).toEqual(['The same two members must complete all missions together.', 'Both members of the duo earn this accolade.'])
    expect(w.text()).not.toContain('Squad Restrictions')
    expect(w.find('.dt-lead').text()).toMatch(/^Complete two \(2\)/)
  })

  // the rank is the duo's (user, 2026-12-26): the 18th Legion member names the partner, and the rank row is met
  it('meets Black Helm’s rank row by the duo partner named on the card', () => {
    docket.record = { blackHelm: { team: 'Brother A' } }
    const w = card('blackHelm', true)
    expect(w.find('.dt-p-req .dt-panel-n').text()).toBe('1 / 1')
    expect(w.find('.dt-p-req .dt-src').text()).toBe('Ticked by your rank, or by your duo partner named under Current run')
  })

  // the quota full (Black Helm: two Chaos and Decapitation), the other Chaos operations are greyed, their report too (user, 2026-12-24)
  it('greys the operations a full quota leaves no room for', () => {
    const chaos = BY.blackHelm.ms.filter((i) => FOE[MISSIONS[i][0]] === 'Chaos')
    const [a, b, rest] = [chaos[0], chaos[1], chaos.slice(2)]
    docket.record = { blackHelm: { m: { [a]: true, [b]: true }, l: { [a]: LINK + 1, [b]: LINK + 2 } } }
    const w = card('blackHelm', true)
    expect(rest.length).toBeGreaterThan(0)
    for (const i of rest) {
      expect(w.find(`[data-at="m-${i}"]`).attributes('disabled')).toBeDefined()
      expect(w.find(`[data-at="l-${i}"] .dk-rl-btn`).attributes('disabled')).toBeDefined()
    }
    expect(w.find('[data-at="l-1"] .dk-rl-btn').attributes('disabled')).toBeUndefined() // Decapitation still has room
  })
  it.each([['apoCustis', 3], ['apoSublata', 1]])('ticks %s’s operation by its report alone', async (k, i) => {
    docket.record = { [k]: {} }
    const w = card(k, true)
    const at = `[data-at="l-${i}"]`
    expect(w.find(`[data-at="m-${i}"]`).exists()).toBe(false)
    expect(w.text()).not.toContain('Completed')
    await w.find(`${at} .dk-rl-btn`).trigger('click')
    await w.find(`${at} input`).setValue(LINK + 1)
    expect([docket.record[k].m, w.findAll('.dt-orb.is-done').length > 0]).toEqual([{ [i]: true }, true])
    await w.find(`${at} .dk-rl-btn`).trigger('click')
    await w.find(`${at} input`).setValue('discord.com/chan')
    expect([docket.record[k].m?.[i], docket.record[k].l[i]]).toEqual([undefined, 'discord.com/chan'])
    expect(nextStep(BY[k], docket).at).toBe('l-' + i)
  })

  it('shows Custis Antiqui’s modifiers and restriction', async () => {
    docket.record = { apoCustis: {} }
    const w = card('apoCustis', true)
    // its three rules stand in the Requirements now, and Squad & verification is gone (user, 2026-12-24)
    expect(w.find('.dt-p-req').text()).toContain('using the perk Unmatched Zeal is not allowed on Disruption.')
    expect([w.findAll('.dt-p-req .dt-plain').length, w.find('.dt-p-game .dt-sub').exists()]).toEqual([2, false])
    expect(w.find('.dt-p-req .dt-line .dt-alt').text()).toContain('must join each operation') // under the rank it asks (user, 2026-12-24)
    // folded; a heading per map, its four modifiers under it, nothing to tick (user, 2026-12-23)
    expect(w.find('.dt-p-mods .dt-mgroup').exists()).toBe(false)
    await w.find('.dt-p-mods .dt-panel-fold').trigger('click')
    const groups = w.findAll('.dt-p-mods .dt-mgroup').map((g) => [g.find('.dt-mg-t').text(), g.findAll('.dt-mod-n').map((x) => x.text())])
    expect(groups.map(([t, list]) => [t, list.length])).toEqual([['Reliquary', 4], ['Fall of Atreus', 4], ['Disruption', 4]])
    expect(groups[0][1][0]).toBe('Sharpshooter')
    // several maps: each opens by itself, all shut at first (user, 2026-12-24)
    const maps = w.findAll('.dt-p-mods .dt-mg-btn')
    expect([maps.length, w.findAll('.dt-p-mods .dt-lines').filter((u) => u.attributes('hidden') === undefined).length]).toEqual([3, 0])
    await maps[1].trigger('click')
    expect(w.findAll('.dt-p-mods .dt-lines').map((u) => u.attributes('hidden') === undefined)).toEqual([false, true, false])
    expect(maps[1].attributes('aria-expanded')).toBe('true')
    expect(w.findAll('.dt-p-mods input, .dt-pane input[type=checkbox], .dt-p-game .dt-ruleline .dt-orb')).toHaveLength(0)
    // no conditions under a mission: each stands once, in the lead, the rules or the modifiers (user, 2026-12-24)
    expect(w.findAll('.dt-pane li')).toHaveLength(0)
  })

  // The brothers who joined the operations (Custis Antiqui, Litany, Warp Harvester; user, 2026-12-23): one plain field under Current
  // run (user, 2026-12-25), listed as Team Members; left empty, the reports suffice and nothing is asked for
  it.each(['apoCustis', 'apoLitany', 'apoWarp', 'apoSublata'])('names %s’s brothers once, where the same ran every operation', async (k) => {
    const u = 'https://discord.com/channels/1/2/'
    docket.record = { [k]: { apoWarp: { r: { 3: true }, ll: { 3: [u + 1, u + 1, u + 2, u + 3] } }, apoSublata: { m: { 1: true }, l: { 1: u + 1 } } }[k] || { m: { 4: true }, l: { 4: u + 4 } } }
    const w = card(k, true)
    expect(w.findAll('[data-at="team"] .dk-team')).toHaveLength(1) // the one field, no box before it
    expect(w.find('input[type=checkbox][data-at="team-same"]').exists()).toBe(false)
    expect(w.findAll('.dk-op .dk-team, .dk-opx .dk-team')).toHaveLength(0) // none under the operations
    expect(nextStep(BY[k], docket).text).not.toMatch(/brother/i)
    docket.edit(k, (x) => (x.team = 'Brother A, Brother B'))
    expect(docket.engine.app(BY[k])).toContain('__**Team Members:**__\n> Brother A\n> Brother B')
    expect(docket.engine.app(BY[k])).not.toContain('— Brother')
  })

  // a detail view's Squad & verification folds as the Deathwatch's Verification (user, 2026-12-27)
  it.each(['apoWarp', 'apoSublata'])('folds the Squad & verification of %s', async (k) => {
    docket.record = {}
    const w = card(k, true)
    const fold = w.find('.dt-p-verify .dt-panel-fold')
    expect([fold.text(), fold.attributes('aria-expanded')]).toEqual([k === 'apoWarp' ? 'Verification' : 'Squad & verification', 'false']) // Warp: screenshots alone (user, 2026-12-28)
    await fold.trigger('click')
    expect(w.findAll('.dt-p-verify .dt-line, .dt-p-verify .dt-shot')).toHaveLength(BY[k].verify.rules.length)
  })

  // Warp Harvester (user, 2026-12-22; detail view 2026-12-23): a map is run as often as it takes; each operation its report and its
  // kills under Operation details; − and + in the closed row act on the last operation, + with none counts kills waiting for a report
  it('asks Warp Harvester for each operation: its report and its Terminus kills', async () => {
    docket.record = { apoWarp: {} }
    const w = card('apoWarp', true)
    const row = (i) => w.find(`.dt-mission[data-at="r-${i}"]`)
    const kills = (i) => row(i).find('.dt-mrow .dt-count-n').text()
    expect(w.findAll('.dt-mname b').map((x) => x.text())).toEqual(['Fall of Atreus', 'Reliquary', 'Obelisk'])
    expect(w.findAll('.dt-target').map((x) => x.text())).toEqual([4, 3, 4].map((n) => `Target: ${n} Terminus-level enemies`))
    const u = 'https://discord.com/channels/1/2/'
    // + in the closed row: no operation yet, so the kills wait for their report; the details stay shut
    await row(3).findAll('.dt-mrow .dt-count button')[1].trigger('click')
    await row(3).findAll('.dt-mrow .dt-count button')[1].trigger('click')
    expect([docket.record.apoWarp.wk, kills(3), row(3).find('.dt-pane').attributes('hidden')]).toEqual([{ 3: 2 }, '2', ''])
    expect(docket.rules.status(BY.apoWarp)).toBe('prog') // begun
    await row(3).find('[data-fold="wc3"]').trigger('click')
    expect(row(3).find('.dt-op.is-new .dt-op-n').text()).toBe('Operation 1 · 2 kills · report link missing')
    await w.find('[data-at="ll-3-0"]').setValue(u + 1) // the report takes the waiting kills
    expect([docket.record.apoWarp.ll[3], docket.record.apoWarp.wk]).toEqual([[u + 1, u + 1], undefined])
    await w.find('[data-at="ll-3-2"]').setValue(u + 2) // the next operation's field
    await row(3).findAll('.dt-mrow .dt-count button')[1].trigger('click') // + raises the last operation
    expect(docket.record.apoWarp.ll[3]).toEqual([u + 1, u + 1, u + 2, u + 2])
    // four of four: the mission met by its kills, nothing ticked; nothing to tick under it
    expect([docket.record.apoWarp.r, docket.rules.rOn(BY.apoWarp, 3), row(3).find('.dt-orb').classes('is-done')]).toEqual([undefined, true, true])
    expect(row(3).findAll('.dt-pane input[type=checkbox]')).toHaveLength(0)
    expect(row(3).findAll('.dt-pane li')).toHaveLength(0) // its conditions stand once above, not here (user, 2026-12-24)
    // − leaves a reported operation's last kill alone; under Operation details its report can still go
    await row(3).findAll('.dt-mrow .dt-count button')[0].trigger('click')
    expect([docket.record.apoWarp.ll[3], row(3).findAll('.dt-mrow .dt-count button')[0].attributes('disabled')]).toEqual([[u + 1, u + 1, u + 2], ''])
    expect(row(3).findAll('.dt-op:not(.is-new)').map((o) => [o.find('.dt-op-n').text(), o.find('.dt-count-n').text()])).toEqual([['Operation 1', '2'], ['Operation 2', '1']])
    const post = docket.engine.app(BY.apoWarp)
    expect(post).not.toContain('Terminus corpse') // not in the application (user, 2026-12-23)
    await w.find('[data-at="ll-3-0"]').setValue('')
    expect(docket.record.apoWarp.ll[3]).toEqual([u + 2])
    // the reports taken out again: the mission is open again (user, 2026-12-23)
    expect([docket.rules.rOn(BY.apoWarp, 3), row(3).find('.dt-orb').classes('is-done')]).toEqual([false, false])
  })

  // the rules and the modifiers to read: no counts, no ticks; Modifier requirements folded (user, 2026-12-23)
  it('shows Warp Harvester’s rules and modifiers to read', async () => {
    docket.record = { apoWarp: {} }
    const w = card('apoWarp', true)
    expect(w.findAll('.dt-p-req .dt-plain').length).toBe(1) // who joins (under the rank) and the Gene-seed up top (user, 2026-12-24)
    await w.find('.dt-p-verify .dt-panel-fold').trigger('click') // Squad & verification folded (user, 2026-12-27)
    expect([w.findAll('.dt-p-verify .dt-line').length, w.findAll('.dt-shot').length]).toEqual([1, 3]) // the Terminus corpse over the table
    expect(w.find('.dt-shots-total').exists()).toBe(false) // no total in its rules, and the corpse over them is one more: no sum
    expect(w.findAll('.dt-p-verify .dt-orb, .dt-p-verify .dt-line button')).toHaveLength(0)
    expect(w.find('.dt-p-mods .dt-mgroup').exists()).toBe(false)
    await w.find('.dt-p-mods .dt-panel-fold').trigger('click')
    expect(w.findAll('.dt-p-mods .dt-mgroup').map((g) => [g.find('.dt-mg-t').text(), g.findAll('.dt-mod-n').length])).toEqual([['Every mission', 4]])
    expect(w.findAll('.dt-p-mods input')).toHaveLength(0)
  })

  it('keeps Medica Ignis’s ten Forging Trials in a tracker of their own', async () => {
    docket.record = {}
    const w = card('apoMedica', true)
    expect(w.findAll('.dk-row.is-trk')).toHaveLength(1) // its row is the tracker's head
    expect(w.findAll('.dk-trk-name').map((x) => x.text())).toEqual(['Complete ten (10) Forging Trials']) // the row's own words (user, 2026-12-25)
    expect(w.find('[data-at="c-ft"]').exists()).toBe(false) // no counter any more
    await w.find('.dk-trk-head').trigger('click')
    expect(w.find('.dk-links summary').text()).toBe('Forging Trial reports 0 / 10')
    const u = 'https://discord.com/channels/1/2/3'
    docket.record = { apoMedica: {}, medicaTrials: { on: true, post: u } }
    expect(docket.engine.app(BY.apoMedica)).toContain(`> - Complete **ten (10)** Forging Trials\n>   - :ApMedicaIgnis: [Ten Forging Trials](${u})`) // its row, the tracker's post under it
  })

  // recommendations are names, not links (user, 2026-12-22): Servant of the Omnissiah's four, as a rank's
  it('takes Servant of the Omnissiah’s recommendations by name and lists them in the post', () => {
    docket.record = { armOmni: { r: { 2: true }, rn: { 2: 'Brother A, Brother B, Brother C, Brother D' } } }
    const w = card('armOmni', true)
    expect(w.find('[data-at="rn-2"]').text()).toContain('Recommended by 4 / 4')
    expect(w.text()).not.toContain('Recommendations (Lieutenant+)') // no counter with links any more
    expect(docket.engine.app(BY.armOmni)).toContain('> - Four recommendations from Lieutenant or higher\n>   - Brother A\n>   - Brother B')
  })

  // the written reviews come from The Rites of Clear Thought (user, 2026-12-26): named, and a link from elsewhere said, not refused
  it('names the channel of Servant of the Omnissiah’s written reviews and marks a link from another', () => {
    const ch = (c) => `https://discord.com/channels/1322056087792521269/${c}/1`
    docket.record = { armOmni: { rev: 2, cl_rev: { 0: ch('1368000348643655871'), 1: ch('1322056090468356099') } } }
    const w = card('armOmni', true)
    const panel = w.find('.dk-ctr-links')
    expect(panel.find('.dk-from a').attributes('href')).toBe('https://discord.com/channels/1322056087792521269/1368000348643655871')
    expect(panel.findAll('.dk-field').map((f) => f.find('.dk-from-warn').exists())).toEqual([false, true, false]) // and an empty one for the next
    expect(panel.find('.dk-from-warn').text()).toBe('Not in The Rites of Clear Thought')
  })

  // Defender of the Final Vault (user, 2026-12-22): the brother helped by name beside the report; ten missions with each company, 70 in all
  it('names the brother helped, keeps a tracker for each company and one for the five events on Defender of the Final Vault', async () => {
    docket.record = { apoVault: { r: { 3: true }, rl: { 3: 'https://discord.com/channels/1/2/3' } } }
    const w = card('apoVault', true)
    expect(nextStep(BY.apoVault, docket)).toMatchObject({ text: 'Name the brother you helped', at: 'rn-3' })
    expect(w.find('[data-at="rn-3"] input').attributes('placeholder')).toBe('Name the brother you helped')
    expect(w.findAll('.dk-trk-name').map((x) => x.text().replace(/\s+/g, ' '))).toEqual(['Participate in five (5) Apothecarion events', ...['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'].map((n) => n + ' Company')])
    expect(w.findAll('.dk-links summary')).toHaveLength(0) // every report stands in a tracker
    expect(w.findAll('.dk-row.is-trk')).toHaveLength(1) // the events' row is its tracker's head
    // the companies stand under one row, its lines: no circle, no row of their own (user, 2026-12-25)
    expect([w.findAll('.dk-trk.is-sub').length, w.findAll('[data-at="r-6"]').length]).toEqual([7, 0])
    expect(w.text()).not.toContain('Missions with company members')
    expect(w.text()).not.toContain('Apothecarion events joined')
    expect(docket.engine.app(BY.vaultCo1)).not.toContain('Team Members') // a different member each run: no team
    docket.record = { vaultEvents: { ll: { 0: ['https://discord.com/channels/1/2/3'] } } }
    expect(docket.engine.app(BY.vaultEvents)).toContain('- *Took part in five Apothecarion events, each in full.*\n> -# Report: [1](https://discord.com/channels/1/2/3)')
  })

  // Review of the run posts, 2 and 3
  const ordinal = () => /This is my \*\*(\w+) \(\d+\)\*\*/.exec(docket.engine.app(docket.engine.BY.mors))?.[1]

  it('counts on after a card marked earned with nothing filled in: the run that earned it stays run 1', async () => {
    docket.record = {}
    const w = card('mors', true)
    await w.find('.dk-earn input').setValue(true)
    expect([docket.record.mors.runs, ordinal()]).toEqual([undefined, 'second'])
    await press(w, 'Save current run')
    await press(w, 'Save anyway') // nothing filled in: asked first
    expect(docket.record.mors.runs.map((r) => r.d)).toEqual([docket.record.mors.date, docket.engine.today()])
    expect(ordinal()).toBe('third')
    docket.undoLast() // one step: the run that earned it goes with the run saved
    expect([docket.record.mors.runs ?? [], ordinal()]).toEqual([[], 'second'])
  })

  // Review of the card redesign (2026-12-20), findings 1-3
  describe('the current run', () => {
    const L = 'https://discord.com/channels/1/2/3'
    const runs4 = () => [1, 2, 3, 4].map((n) => ({ id: 'r' + n, t: '', d: '2026-01-0' + n, u: '', m: {}, l: {} }))

    it('asks before it saves a run with nothing filled in, which would count as one more time earned', async () => {
      docket.record = { irae: { on: true, n: 4, runs: runs4() } }
      const w = card('irae', true)
      await press(w, 'Save current run')
      expect(w.find('.dk-ask').text()).toContain('Nothing is filled in for this run')
      expect(docket.record.irae.runs).toHaveLength(4)
      await press(w, 'Go back')
      expect([w.find('.dk-ask').exists(), docket.record.irae.runs.length]).toEqual([false, 4])
      await press(w, 'Save current run')
      await press(w, 'Save anyway') // an earlier run, added on purpose
      expect(docket.record.irae.runs).toHaveLength(5)
      // a card never earned is not earned by an empty save either, unless asked
      docket.record = {}
      const v = card('irae', true)
      await press(v, 'Save current run')
      expect([v.find('.dk-ask').exists(), docket.record.irae?.on]).toEqual([true, undefined])
    })

    it('saves without asking once something is in, and opens the history at the run just saved', async () => {
      docket.record = { irae: { on: true, n: 4, runs: runs4(), team: '@a', m: { 0: true }, l: { 0: L } } }
      const w = mount(DocketCard, { props: { item: BY.irae, open: true }, attachTo: document.body, global: { stubs: { RouterLink: true } } })
      expect(w.find('details.dk-runs').element.open).toBe(false)
      await press(w, 'Save current run')
      await press(w, 'Save anyway') // most operations are open
      await nextTick()
      const box = w.find('details.dk-runs').element
      expect(box.open).toBe(true)
      expect(box.querySelector('.dk-run.open').contains(document.activeElement)).toBe(true)
    })

    // second round: a run begun is asked about, whatever is filled in; a report link not finished is named first
    it('asks of a run with only its team, as of one with an operation', async () => {
      docket.record = { irae: { on: true, n: 4, runs: runs4(), team: '@a' } }
      const w = card('irae', true)
      await press(w, 'Save current run')
      expect(w.find('.dk-ask').text()).toContain('Did you forget something?')
      expect(w.findAll('.dk-ask li').map((x) => x.text())).toContain('Inferno')
      expect(docket.record.irae.runs).toHaveLength(4)
    })

    // Codex, 2026-12-30: progress counted 12 of 13, and the run was filed and the card earned without a word
    it('asks where one report stands on two operations, for a run and for Earned', async () => {
      const at = Object.keys(MISSIONS).map(Number)
      const record = () => ({ irae: { team: '@a', m: Object.fromEntries(at.map((i) => [i, true])), l: Object.fromEntries(at.map((i) => [i, L + '/' + (i === 5 ? 2 : i)])) } })
      for (const press1 of [(w) => press(w, 'Save current run'), (w) => w.find('.dk-earn input').setValue(true)]) {
        docket.record = record()
        const w = card('irae', true)
        await press1(w)
        expect(w.findAll('.dk-ask li').map((x) => x.text())).toEqual([`${MISSIONS[5][0]}: same report as ${MISSIONS[2][0]}`])
        expect([docket.record.irae.on, docket.record.irae.runs]).toEqual([undefined, undefined])
      }
      docket.record = record()
      docket.record.irae.l[5] = L + '/5' // its own report: nothing to ask
      await press(card('irae', true), 'Save current run')
      expect([docket.record.irae.on, docket.record.irae.runs.length]).toEqual([true, 1])
    })

    it('names a report link not finished, earns nothing, and Go back leads to it', async () => {
      docket.record = { irae: { l: { 4: 'pending' } } }
      const w = mount(DocketCard, { props: { item: BY.irae, open: true }, attachTo: document.body, global: { stubs: { RouterLink: true } } })
      await press(w, 'Save current run')
      expect(w.findAll('.dk-ask li')[0].text()).toBe(MISSIONS[4][0] + ': report link not finished')
      expect(docket.record.irae.on).toBeUndefined()
      await press(w, 'Go back')
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(w.find('[data-at="l-4"] input').element) // the field opened, the cursor in it
      expect([docket.record.irae.on, docket.record.irae.runs]).toEqual([undefined, undefined])
    })

    it('names a report link not finished when Earned files the first run, and marks an untouched card at once', async () => {
      const all = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
      const links = Object.fromEntries(MISSIONS.map((_, i) => [i, L + i])) // each its own: one on all proves one
      docket.record = { irae: { team: '@a, @b', m: all, l: { ...links, 4: 'https://' } } }
      const w = card('irae', true)
      await w.find('.dk-earn input').setValue(true)
      expect(w.findAll('.dk-ask li').map((x) => x.text())).toEqual([MISSIONS[4][0] + ': report link not finished'])
      expect([docket.record.irae.on, docket.record.irae.runs]).toEqual([undefined, undefined])
      await press(w, 'Mark as earned anyway')
      expect([docket.record.irae.on, docket.record.irae.runs.length]).toEqual([true, 1])
      docket.record = {}
      const v = card('irae', true)
      await v.find('.dk-earn input').setValue(true)
      expect([v.find('.dk-ask').exists(), docket.record.irae.on]).toEqual([false, true])
    })

    it('writes the post beside Save current run, before it', () => {
      docket.record = { irae: { on: true } }
      const w = card('irae', true)
      const bar = w.find('.dt-p-run .dt-acts') // Current run, in the new design
      expect(bar.findAll('button').map((b) => b.text())).toEqual(['Write post', 'Save current run'])
      expect(w.findAll('[data-at="write"]')).toHaveLength(1)
    })

    it('shows an unfinished report as Continue report, and the others as + Report link', () => {
      docket.record = { irae: { l: { 4: 'pending' } } }
      const w = card('irae', true)
      expect(w.find('[data-at="l-4"] .dk-rl-btn').classes()).toContain('pending')
      expect([w.find('[data-at="l-4"] .dk-rl-btn').text(), w.find('[data-at="l-3"] .dk-rl-btn').text()]).toEqual(['Continue report', '+ Report link'])
      expect(w.find('[data-at="l-3"] .dk-rl-btn').classes()).not.toContain('pending')
    })
  })

  // Review 3, finding 6: the server's runs come in (a 409) while a run is open and its link typed, not yet left
  describe('a run open while the server’s runs come in', () => {
    const L = 'https://discord.com/channels/1/2/3'
    const run = (id, t) => ({ id, t, d: '2026-12-01', u: '', m: {}, l: {} })
    const open = async (runs) => {
      docket.record = { mors: { on: true, runs, n: runs.length, cl_n: {} } }
      const w = card('mors', true)
      await w.find('.dk-run-edit[aria-label="Edit team 1"]').trigger('click') // Team A
      const field = w.find('.dk-run-form input[placeholder="Discord message link"]')
      field.element.value = L // typed, still in the field
      return { w, field }
    }

    it('puts the link in no other run where its own was taken out', async () => {
      const { w, field } = await open([run('a', '@a'), run('b', '@b')])
      docket.record = { mors: { on: true, runs: [run('b', '@b'), run('c', '@c')], n: 2, cl_n: {} } } // the server's
      await w.vm.$nextTick()
      await field.trigger('change')
      expect(docket.record.mors.runs.map((r) => r.u)).toEqual(['', ''])
      expect(w.find('.dk-run-form').exists()).toBe(false) // its form went with it
    })

    it('puts the link in its own run where that one moved', async () => {
      const { w, field } = await open([run('a', '@a'), run('b', '@b')])
      docket.record = { mors: { on: true, runs: [run('c', '@c'), run('a', '@a')], n: 2, cl_n: {} } } // the server's
      await w.vm.$nextTick()
      await field.trigger('change')
      expect(docket.record.mors.runs.map((r) => [r.t, r.u])).toEqual([['@c', ''], ['@a', L]])
      expect(docket.record.mors.cl_n).toEqual({ 1: L })
    })

    // Review 4, finding 7: what is typed and not yet left stays, where its run is still there
    it('keeps a note typed in its run while another run’s note comes in, and puts it in its own run', async () => {
      const { w } = await open([run('a', '@a'), run('b', '@b')])
      const note = w.find('.dk-run-form .dk-field.wide input')
      note.element.value = 'Tactical' // typed, still in the field
      docket.record = { mors: { on: true, runs: [run('a', '@a'), { ...run('b', '@b'), note: 'Heavy' }], n: 2, cl_n: {} } }
      await w.vm.$nextTick()
      expect(note.element.value).toBe('Tactical')
      await note.trigger('change')
      expect(docket.record.mors.runs.map((r) => r.note)).toEqual(['Tactical', 'Heavy'])
    })

    it('keeps the open run shown, and what is typed in it, while a newer run comes in past the four shown', async () => {
      const four = ['a', 'b', 'c', 'd'].map((id) => run(id, '@' + id))
      docket.record = { mors: { on: true, runs: four, n: 4, cl_n: {} } }
      const w = card('mors', true)
      await w.find('.dk-run-edit[aria-label="Edit team 1"]').trigger('click') // the oldest
      const field = w.find('.dk-run-form input[placeholder="Discord message link"]')
      field.element.value = L
      docket.record = { mors: { on: true, runs: [...four, run('e', '@e')], n: 5, cl_n: {} } } // another device saved a fifth
      await w.vm.$nextTick()
      const now = w.find('.dk-run-form input[placeholder="Discord message link"]').element
      expect([w.findAll('.dk-run').length, now === field.element, now.value]).toEqual([5, true, L]) // the same field, as typed
      await field.trigger('change')
      expect(docket.record.mors.runs.map((r) => r.u)).toEqual([L, '', '', '', ''])
    })

    it('keeps a note typed on the card while the record comes in', async () => {
      docket.record = { mors: { on: true } }
      const w = card('mors', true)
      const note = w.find('input[placeholder="e.g. Run with the Tactical"]')
      note.element.value = 'Tactical'
      docket.record = { mors: { on: true, team: '@x' } } // another device's change to the same card
      await w.vm.$nextTick()
      expect(note.element.value).toBe('Tactical')
    })

    // Review 4, finding 8: older runs without ids, moved by another device (an older backup put in)
    it('puts nothing into another older run where they moved', async () => {
      const older = (t) => ({ t, d: '2026-12-01', u: '', m: {}, l: {} })
      const { w, field } = await open([older('@a'), older('@b')])
      docket.record = { mors: { on: true, runs: [older('@b'), older('@a')], n: 2, cl_n: {} } }
      await w.vm.$nextTick()
      await field.trigger('change')
      expect(docket.record.mors.runs.map((r) => [r.t, r.u])).toEqual([['@b', ''], ['@a', '']])
    })

    // Codex, 2026-12-19: the database hands a run back with its keys in another order
    it('keeps an older run open, and its link going to it, where only the order of its keys changed', async () => {
      const older = (t) => ({ t, d: '2026-12-01', u: '', m: {}, l: {} })
      const { w, field } = await open([older('@a'), older('@b')])
      const turned = (x) => Object.fromEntries(Object.entries(x).reverse())
      docket.record = { mors: { on: true, runs: [turned(older('@a')), turned(older('@b'))], n: 2, cl_n: {} } }
      await w.vm.$nextTick()
      expect(w.find('.dk-run-form').exists()).toBe(true)
      await field.trigger('change')
      expect(docket.record.mors.runs.map((r) => [r.t, r.u])).toEqual([['@a', L], ['@b', '']])
    })

    // Codex, fourth round: the link typed goes in (and gives the run an id), then the 409 brings the run back without one
    it('keeps an older run open, the focus in its field, through a 409 that brings it back without an id', async () => {
      const older = { t: '@a', d: '2026-12-01', u: '', m: {}, l: {} }
      docket.record = { mors: { on: true, runs: [older], n: 1, cl_n: {} } }
      const { getDocketRecord } = await import('../../lib/buildsApi')
      getDocketRecord.mockResolvedValue(null) // the roles read again after the conflict
      const w = mount(DocketCard, { props: { item: BY.mors, open: true }, attachTo: document.body, global: { stubs: { RouterLink: true } } })
      await w.find('.dk-run-edit[aria-label="Edit team 1"]').trigger('click')
      const field = w.find('.dk-run-form input[placeholder="Discord message link"]')
      field.element.focus()
      field.element.value = L
      await field.trigger('input') // typed, not yet left
      const there = { mors: { on: true, runs: [Object.fromEntries(Object.entries(older).reverse())], n: 1, cl_n: {} } }
      putDocketRecord.mockRejectedValueOnce(Object.assign(new Error('no'), { status: 409, body: { record: there, version: 9 } }))
      docket.edit('mors', (x) => (x.pin = true))
      await docket.flush()
      await w.vm.$nextTick()
      expect([docket.record.mors.runs[0].id, docket.drafts.length]).toEqual([undefined, 1]) // the server's, and the draft
      expect([w.find('.dk-run-form').exists(), document.activeElement === field.element]).toEqual([true, true])
      docket.restoreDraft()
      expect(docket.record.mors.runs[0].u).toBe(L)
    })

    it('gives older runs ids on their first change, and keeps the one changed open', async () => {
      const { w, field } = await open([{ ...run('', '@a'), id: undefined }, { ...run('', '@b'), id: undefined }])
      await field.trigger('change')
      const [a, b] = docket.record.mors.runs
      expect([a.u, b.u, !!a.id, !!b.id, a.id !== b.id]).toEqual([L, '', true, true, true])
      await w.vm.$nextTick()
      expect(w.find('.dk-run-edit[aria-label="Close team 1"]').exists()).toBe(true)
    })
  })

  it('files a report link and a note as the first run when marked earned without a team', async () => {
    const u = 'https://discord.com/channels/1/2/3'
    docket.record = { obsidio: { u, note: 'Run with the Tactical' } }
    await card('obsidio', true).find('.dk-earn input').setValue(true)
    expect(docket.record.obsidio).toMatchObject({ on: true, runs: [{ u, note: 'Run with the Tactical' }] })
    expect(docket.record.obsidio).not.toHaveProperty('u')
    expect(docket.record.obsidio).not.toHaveProperty('note')
  })

  const allOps = (k) => Object.fromEntries(msOf(BY[k]).map((i) => [i, true]))

  it('files the first run when the card is marked earned, in one step for Undo', async () => {
    const k = 'tresVictoriae'
    const m = allOps(k)
    docket.record = { [k]: { team: '@a', m, r: Object.fromEntries((BY[k].req || []).map((_, i) => [i, true])) } }
    const before = JSON.stringify(docket.record)
    const w = card(k, true)
    await w.find('.dk-earn input').setValue(true)
    expect(w.find('.dk-ask').exists()).toBe(false)
    expect(docket.record[k]).toMatchObject({ on: true, team: '', runs: [{ t: '@a', m }] })
    expect(docket.record[k]).not.toHaveProperty('m')
    docket.undoLast()
    expect(JSON.stringify(docket.record)).toBe(before)
  })

  it('asks first when a card that was begun lacks something, and marks it only when told to', async () => {
    docket.record = { tresVictoriae: { team: '@a' } }
    const w = card('tresVictoriae')
    const box = w.find('.dk-earn input')
    await box.setValue(true)
    expect(w.find('.dk-ask li').exists()).toBe(true)
    expect(box.element.checked).toBe(false)
    expect(docket.record.tresVictoriae.on).toBeFalsy()
    await press(w, 'Go back')
    expect(w.find('.dk-ask').exists()).toBe(false)
    expect(w.emitted('toggle')).toHaveLength(1) // a closed card opens, to fill it in
    await box.setValue(true)
    await press(w, 'Mark as earned anyway')
    expect(docket.record.tresVictoriae).toMatchObject({ on: true, runs: [{ t: '@a' }] })
  })

  it('does not ask about a card nobody filled in, and files no empty run', async () => {
    const w = card('tresVictoriae')
    await w.find('.dk-earn input').setValue(true)
    expect(w.find('.dk-ask').exists()).toBe(false)
    expect(docket.record.tresVictoriae.on).toBe(true)
    expect(docket.record.tresVictoriae).not.toHaveProperty('runs')
  })

  it('lists runs one line each, newest first, the latest four until asked for all', async () => {
    const runs = Array.from({ length: 6 }, (_, i) => ({ t: '@m' + (i + 1), d: '2026-11-0' + (i + 1), u: '' }))
    docket.record = { irae: { runs } }
    const w = card('irae', true)
    const nums = () => w.findAll('.dk-run-line b').map((b) => b.text().replace(/\D/g, ''))
    expect(nums()).toEqual(['6', '5', '4', '3'])
    expect(w.find('.dk-run input').exists()).toBe(false)
    await w.find('.dk-run-more').trigger('click')
    expect(nums()).toEqual(['6', '5', '4', '3', '2', '1'])
    await w.find('.dk-run-edit').trigger('click')
    expect(w.find('.dk-run.open .dk-team-list span').text()).toBe('@m6')
  })

  it('asks the page to show the application text', async () => {
    const w = card('numquam', true)
    await w
      .findAll('button')
      .find((b) => b.text() === 'Write application')
      .trigger('click')
    const [post] = w.emitted('post')[0]
    expect(post.title).toBe('Application · ' + BY.numquam.n)
    expect(post.texts[0]).toContain(BY.numquam.n)
  })

  it("says so when Xenosbane Sigil's newest Tour link is unfinished", async () => {
    const t = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000001'
    docket.record = { xenosbane: { n: 2, cl_n: { 0: t, 1: 'pending' } } }
    const w = card('xenosbane', true)
    await w.find('.dk-bar button').trigger('click')
    const [post] = w.emitted('post')[0]
    expect(post.hint).toBe('Completed Deathwatch Tour #2 has no whole link yet: the application names no report until it has.')
    expect(post.texts[0]).not.toContain(t)
    // emptied, or counted without a link yet: the same (Codex, second look)
    for (const x of [{ n: 2, cl_n: { 0: t, 1: '' } }, { n: 2, cl_n: { 0: t } }]) {
      docket.record = { xenosbane: x }
      const v = card('xenosbane', true)
      await v.find('.dk-bar button').trigger('click')
      expect(v.emitted('post')[0][0].hint, JSON.stringify(x)).toMatch(/^Completed Deathwatch Tour #2 has no whole link yet/)
      expect(v.emitted('post')[0][0].texts[0]).not.toContain(t)
    }
    // the count's own Tour whole: named, no warning
    docket.record = { xenosbane: { n: 1, cl_n: { 0: t } } }
    const ok = card('xenosbane', true)
    await ok.find('.dk-bar button').trigger('click')
    expect(ok.emitted('post')[0][0].hint).toMatch(/^Only ticked/)
    expect(ok.emitted('post')[0][0].texts[0]).toContain(t)
  })

  // Codex, round 3: a draft put back after a 409 held Tour 3's link past a count another device had lowered to 1
  it("keeps every Tour link reachable whatever the count, and never drops one when it changes", async () => {
    const L = (n) => `https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000${n}`
    const cl_n = { 0: L(1), 1: L(2), 2: L(3) }
    docket.record = { xenosbane: { n: 1, cl_n: { ...cl_n } } }
    const w = card('xenosbane', true)
    const fields = () => w.findAll('.dk-ctr-links .dk-field input').map((i) => i.element.value)
    expect(fields()).toEqual([L(1), L(2), L(3)]) // the one past the count shows, and can be emptied
    await w.find('[aria-label="One more"]').trigger('click')
    expect(docket.record.xenosbane).toEqual({ n: 2, cl_n })
    await w.find('[aria-label="One fewer"]').trigger('click')
    await w.find('[aria-label="One fewer"]').trigger('click')
    expect(docket.record.xenosbane).toEqual({ n: 0, cl_n })
    expect(fields()).toEqual([L(1), L(2), L(3)])
    // with nothing typed past the count: its fields and one for the next, as before
    docket.record = { xenosbane: { n: 1, cl_n: { 0: L(1) } } }
    expect(card('xenosbane', true).findAll('.dk-ctr-links .dk-field input')).toHaveLength(2)
    // Codex: a key that is no place (an import accepts it) opened nothing but a RangeError; it is no field now
    docket.record = { xenosbane: { cl_n: { note: 'pending', 500: L(5), '-1': L(4) } } }
    const odd = card('xenosbane', true)
    expect(odd.findAll('.dk-ctr-links .dk-field input')).toHaveLength(1)
    await odd.find('.dk-bar button').trigger('click')
    expect(odd.emitted('post')[0][0].hint).toMatch(/^Only ticked/)
  })

  // user, 2026-12-21: Master of the Warp's 60 links filled the page
  it('shows the latest five link fields of a long counter, and the rest under Show all', async () => {
    const L = (n) => `https://discord.com/channels/900000000000000001/900000000000000002/9000000000000000${10 + n}`
    docket.record = { libWarp: { cm: 10, cl_cm: Object.fromEntries([...Array(10)].map((_, i) => [i, L(i)])) } }
    const w = card('libWarp', true)
    const labels = () => w.findAll('.dk-ctr-links .dk-field > span:first-child').map((s) => s.text())
    expect(labels()).toEqual([7, 8, 9, 10, 11].map((n) => 'Chaos missions (last 90 days) #' + n)) // the newest and the next
    const more = w.find('.dk-ctr-links .dk-run-more')
    expect(more.text()).toBe('Show all 11')
    await more.trigger('click')
    expect(labels()).toHaveLength(11)
    expect(w.find('.dk-ctr-links .dk-run-more').text()).toBe('Show the latest 5')
    docket.record = { libWarp: { cm: 2 } }
    expect(card('libWarp', true).find('.dk-ctr-links .dk-run-more').exists()).toBe(false) // three fields: nothing to hide
  })

  // user, 2026-12-21: a build's trials as the other cards list operations, in tabs a build each
  it('lists the trials of a Mechadendrite build as operations with their pictures: ticks, reports and squads', async () => {
    const L = 'https://discord.com/channels/1/2/3'
    docket.record = { armMech: { ll: { 1: ['', '', L] }, sq: { 1: { 0: 'Brother A, Brother B' } } } } // an older report, no missions yet
    docket.emoji = { '4Reliquary': { id: '5' } }
    const w = card('armMech', true)
    // the builds one under another, each folded until opened (user, 2026-12-26)
    const heads = () => w.findAll('.dk-build-fold .dk-trk-head')
    expect(heads().map((b) => b.find('.dk-trk-name').text() + ' ' + b.find('.dk-sec-n').text())).toEqual(['Build 1 0 / 2', 'Build 2 0 / 2', 'Build 3 0 / 2'])
    expect(w.findAll('.dk-row[data-tab]:not([hidden])')).toHaveLength(0)
    await w.find('[data-tab-btn="1"]').trigger('click')
    expect(heads().at(1).attributes('aria-expanded')).toBe('true')
    const shown = w.findAll('.dk-row:not([hidden]) .dk-tick').map((b) => b.text().replace(/\s+/g, ' '))
    expect(shown).toEqual(['Build 2 · approved build post', 'Build 2 · 4 trial operations on Absolute'])
    const trials = w.find('.dk-row:not([hidden]) .dk-trials')
    const group = (gi) => trials.findAll('.dk-trials-group').at(gi)
    // Chaos: its own missions only, no mixed ones, each with its picture
    expect(group(0).findAll('.dk-trial-tick').map((b) => b.attributes('aria-label'))).toEqual(
      ['Reliquary', 'Fall of Atreus', 'Obelisk', 'Vortex'].map((m) => 'Chaos: ' + m),
    )
    expect(group(1).findAll('.dk-trial-tick').map((b) => b.attributes('aria-label'))).not.toContain('Tyranid: Vox Liberatis')
    expect(group(0).find('.dk-trial-tick img').attributes('alt')).toBe('4Reliquary')
    // the older squad and report stand, each asking for its mission; a tick gives it one, keeping both
    expect(group(0).find('.dk-trial-o').text()).toBe('Chaos report 1: tick the mission it was')
    expect(group(1).find('.dk-trial-o').text()).toBe('Tyranid report 1: tick the mission it was')
    await group(1).find('[aria-label="Tyranid: Inferno"]').trigger('click')
    expect(docket.record.armMech.tm).toEqual({ 1: { 2: 0 } })
    expect(docket.record.armMech.ll[1]).toEqual(['', '', L])
    await group(0).find('[aria-label="Chaos: Reliquary"]').trigger('click')
    await group(0).find('[aria-label="Chaos: Vortex"]').trigger('click')
    expect(docket.record.armMech.tm).toEqual({ 1: { 0: 3, 1: 9, 2: 0 } })
    // two Chaos ticked: the rest wait
    expect(group(0).find('[aria-label="Chaos: Obelisk"]').attributes('disabled')).toBeDefined()
    expect(group(0).find('.dk-trials-head').text()).toContain('2 / 2')
    // the same squad on another trial is pointed out
    docket.record.armMech.sq[1][2] = 'Brother B, Brother A'
    await w.vm.$nextTick()
    expect(group(0).find('.dk-trial-warn').text()).toBe('Same squad as Inferno: each operation needs at least one different squad member.')
    // unticking empties its place
    await group(0).find('[aria-label="Chaos: Reliquary"]').trigger('click')
    expect(docket.record.armMech.tm).toEqual({ 1: { 1: 9, 2: 0 } })
    expect(docket.record.armMech.sq[1]?.[0]).toBeUndefined()
  })

  it('asks for the mission of each Master of the Warp link: Chaos or either faction', async () => {
    docket.record = { libWarp: { cm: 1, cl_cm: { 0: 'https://discord.com/channels/1/2/3' } } }
    const w = card('libWarp', true)
    const pick = w.find('.dk-ctr-links select')
    expect(pick.findAll('option').map((o) => o.text())).toEqual([
      'Operation…', 'Vox Liberatis', 'Reliquary', 'Fall of Atreus', 'Obelisk', 'Vortex', 'Disruption', 'Purgation',
    ])
    await pick.setValue('9')
    expect(docket.record.libWarp.op_cm).toEqual({ 0: 9 })
    await pick.setValue('')
    expect(docket.record.libWarp.op_cm).toEqual({})
    expect(card('xenosbane', true).find('.dk-ctr-links select').exists()).toBe(false) // a card that names no enemy
  })

  it('tells a granted card that keeps runs without a team or operation to record further completions', async () => {
    docket.record = { sgtArms: { on: true } }
    const w = card('sgtArms', true)
    expect(own(w, '.dk-tag.ok').text()).toBe('Granted. You can record additional completions in your run history.')
    expect(own(w, 'section.dk-checks h3').text()).toMatch(/^Requirements/) // the new design titles its panels so
    // saving asks to confirm the completion, not about what is not filled in
    await w.findAll('button').find((b) => b.text() === 'Save current run').trigger('click')
    expect(w.find('.dk-ask p').text()).toBe("Record another completion? It is saved with today's date and counts as one more time earned.")
    expect(w.findAll('.dk-ask button').map((b) => b.text())).toEqual(['Go back', 'Record it'])
    // with a team or operations it keeps its Current run
    docket.record = { irae: { on: true } }
    expect(card('irae', true).find('.dt-p-run').text()).toContain('Current run')
  })
})

it('links a requirement that asks for one card to that card, in its text', async () => {
  const wise = card('wiseShield', true)
  expect(goes(wise)).toEqual(expect.arrayContaining(['Irae Technicus', 'Immortalis Solituus', 'Firedrake Veteran']))
  expect(wise.findAll('.dk-goto')).toHaveLength(0) // each named in its row's text: no Open card beside it
  // a click on the name opens the card and leaves the tick as it was
  await wise.findAll('.dk-term')[0].trigger('click')
  expect(docket.record.wiseShield?.r).toBeUndefined()
  // either of two: both, by name; a Totalum or n of its class accolades: the Totalum card
  const crux = goes(card('crux', true))
  expect(crux).toEqual(expect.arrayContaining(['Irae Draconis', 'Ultrix Draconis', 'Dominus Totalum']))
  expect(crux).not.toContain('Dominus Legionarii') // the Totalum stands for its class accolades
})

it('shows the Since date for "or higher" and for a choice with a time (Wise Shield, Warp Harvester)', () => {
  docket.record = { rkFiredrakesstCompany: { on: true, date: '2025-03-10' }, rkLexicanium: { on: true, date: '2026-12-01' } }
  const vet = card('wiseShield', true).find('.dt-since input') // in the Requirements panel (its post's words, 2026-12-27)
  expect(vet.attributes('aria-label')).toBe('Firedrake Veteran: held since')
  expect(vet.element.value).toBe('2025-03-10')
  // the post's headings over its Gameplay rows, card only (hero.hds): the seven Iraes, then Immortalis alone, then the Legions with their lines
  const ws = card('wiseShield', true)
  const hds = ws.findAll('.dk-blk-hd.is-lead')
  expect(hds.map((h) => h.element.closest('.dk-blk').querySelectorAll('.dk-row').length)).toEqual([7, 4])
  expect(ws.findAll('.dk-blk-lines li')).toHaveLength(2)
  expect(docket.engine.app(BY.wiseShield)).not.toContain('Every Class') // the application keeps its own headings
  expect(card('apoWarp', true).find('.dt-since input').attributes('aria-label')).toBe('Lexicanium: held since') // its detail view (verify)
})

it('offers With proctor under a ticked full Chaos or Tyranid operation of a card that asks for a proctor', async () => {
  const chaos = MISSIONS.findIndex(([n]) => n === 'Obelisk')
  const hybrid = MISSIONS.findIndex(([n]) => !FOE[n])
  docket.record = { dracoPrimus: { m: { [chaos]: true, [hybrid]: true } } }
  const w = card('dracoPrimus', true)
  const toggles = w.findAll('.dk-proctor')
  expect(toggles).toHaveLength(1) // not under the hybrid, nor under an unticked operation
  expect(toggles[0].attributes('aria-label')).toBe('Obelisk: witnessed by a proctor')
  await toggles[0].trigger('click')
  expect(docket.record.dracoPrimus.pr).toEqual({ [chaos]: true })
  expect(card('numquam', true).find('.dk-proctor').exists()).toBe(false) // no proctor asked
  // its rows tick from the operations, whose links prove them: no report link of their own
  const rows = w.findAll('.dk-row').filter((r) => r.text().startsWith('Proctor witnessed'))
  expect(rows).toHaveLength(2)
  for (const r of rows) expect(r.find('.dk-rl').exists()).toBe(false)
  // and no hand tick: a click changes nothing
  await rows[0].find('.dk-tick').trigger('click')
  expect(docket.record.dracoPrimus.r).toBeUndefined()
  expect(rows[0].find('.dk-tick').attributes('aria-disabled')).toBe('true')
})

// Codex review 2026-12-25: the proctor confirmed the run of one report; it did not move onto another
it('takes the proctor mark back with the report it confirmed, changed or removed', async () => {
  const chaos = MISSIONS.findIndex(([n]) => n === 'Obelisk')
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  docket.record = { dracoPrimus: { m: { [chaos]: true }, l: { [chaos]: L(1) }, pr: { [chaos]: true } } }
  const w = card('dracoPrimus', true)
  await report(w, chaos, L(1)) // the same report again: nothing changes
  expect(docket.record.dracoPrimus.pr).toEqual({ [chaos]: true })
  await report(w, chaos, L(2))
  expect(docket.record.dracoPrimus).toEqual({ m: { [chaos]: true }, l: { [chaos]: L(2) }, pr: {} })
  docket.record = { dracoPrimus: { m: { [chaos]: true }, l: { [chaos]: L(1) }, pr: { [chaos]: true } } }
  await report(card('dracoPrimus', true), chaos, '')
  expect(docket.record.dracoPrimus.pr).toEqual({})
})

it('asks who the proctor was on each proctor row, so Chaos and Tyranid can name different ones', () => {
  docket.record = { dracoPrimus: {} }
  const w = card('dracoPrimus', true)
  const labels = w.findAll('.dk-row-who [aria-label]').map((n) => n.attributes('aria-label'))
  expect(labels.filter((l) => l.endsWith(': the proctor'))).toHaveLength(2)
  // one name is enough: once it is there, the field to add another goes
  const at = BY.dracoPrimus.req.findIndex((x) => x.proctor === 'Chaos')
  docket.record = { dracoPrimus: { rn: { [at]: '@ash' } } }
  const fields = card('dracoPrimus', true).findAll('.dk-row-who input')
  expect(fields).toHaveLength(1) // only the Tyranid row still asks
})

it('offers no more With proctor for an enemy once one of its operations has it', () => {
  const [ob, vo, nid] = ['Obelisk', 'Vortex', 'Inferno'].map((n) => MISSIONS.findIndex(([m]) => m === n))
  docket.record = { dracoPrimus: { m: { [ob]: true, [vo]: true, [nid]: true }, pr: { [ob]: true } } }
  const labels = card('dracoPrimus', true)
    .findAll('.dk-proctor')
    .map((t) => t.attributes('aria-label'))
  // the marked one stays, to take it back; the other Chaos one has none; Tyranid still asks
  expect(labels).toEqual(expect.arrayContaining(['Obelisk: witnessed by a proctor', 'Inferno: witnessed by a proctor']))
  expect(labels).toHaveLength(2)
})

describe('the Verified mark', () => {
  it('shows on an honour a held role proves, also through a Totalum that covers it', () => {
    docket.held = ['proTotalum']
    expect(card('proTotalum').find('.dk-verified').exists()).toBe(true)
    const covered = Object.values(BY).find((a) => a.k !== 'proTotalum' && docket.verified.has(a.k))
    expect(covered).toBeDefined()
    expect(card(covered.k).find('.dk-verified').exists()).toBe(true)
    expect(card('numquam').find('.dk-verified').exists()).toBe(false)
  })

  it('says the times earned beside Earned, the date under it', () => {
    docket.held = ['proTotalum']
    docket.record = { proTotalum: { on: true, n: 4, date: '2025-08-15' }, numquam: { on: true, date: '2025-08-15' } }
    expect(card('proTotalum').find('.dk-earn').text()).toBe('Earned ×4')
    expect(card('proTotalum').find('.dk-state').text()).toMatch(/^Verified.*2025/) // two lines: Verified, then the date
    expect(card('numquam').find('.dk-earn').text()).toBe('Earned')
    expect(card('numquam').find('.dk-state').text()).toContain('2025')
  })

  it('shows the date under Verified', () => {
    docket.held = ['proTotalum']
    docket.record = { proTotalum: { on: true, date: '2025-08-15' } }
    expect(card('proTotalum').find('.dk-state').text()).toMatch(/^Verified[^·]*2025/)
  })

  it('ticks no more operations than needed, nor more of one enemy than its row asks', async () => {
    const at = (name) => BY.domSpeculatores.ms.find((i) => MISSIONS[i][0] === name)
    const w = card('domSpeculatores', true)
    const op = (name) => w.find(`.dk-ops [aria-label="${name}"]`)
    const add = (name) => w.find(`.dk-ops [data-at="l-${at(name)}"] .dk-rl-btn`)
    // in the new design the whole report ticks an operation (user, 2026-12-24); a full quota greys the rest, their report too
    for (const n of ['Inferno', 'Decapitation']) await report(w, at(n), LINK + at(n))
    expect([op('Termination').attributes('disabled'), add('Termination').attributes('disabled')]).toEqual(['', '']) // a third Tyranid
    await op('Termination').trigger('click')
    expect(docket.record.domSpeculatores.m[at('Termination')]).toBeUndefined()
    for (const n of ['Reliquary', 'Obelisk']) await report(w, at(n), LINK + at(n))
    expect(op('Vortex').attributes('disabled')).toBeDefined() // four of four
    await report(w, at('Inferno'), '') // its report taken out: a Tyranid is free again
    expect(op('Termination').attributes('disabled')).toBeUndefined()
  })

  it('offers no runs on an honour held once, as Crux is', () => {
    expect(card('crux', true).text()).not.toMatch(/Run history|Save current run/) // Current run holds Write on every card in the new design
    for (const k of ['stormProven', 'wiseShield', 'seeker', 'domLegionarii', 'domMinister', 'domTotalum'])
      expect(card(k, true).text(), k).not.toMatch(/Run history|Save current run/)
    expect(card('irae', true).text()).toContain('Run history')
  })

  it("names the button by what it unfolds, and the Docket's own summary Requirements", () => {
    const cards = ALL.filter((a) => !a.nocheck && !a.plain).map((a) => [a, card(a.k, true)])
    // the banner holds only Read lore and the Discord link (user, 2026-12-25)
    expect(cards.flatMap(([a, w]) => bannerBtns(w).filter((t) => !['Read lore', 'Post on Discord'].includes(t)).map((t) => a.k + ': ' + t))).toEqual([])
    const seen = new Set(cards.map(([, w]) => reqBtn(w)).filter((b) => b.exists()).map((b) => b.text()))
    expect([...seen].every((t) => /^(Contest Rules|(Modifiers|Advancement|Restrictions|Gameplay|Requirements)( & (Modifiers|Advancement|Restrictions|Gameplay|Requirements))*)$/.test(t)), [...seen].join(' | ')).toBe(true)
    expect([...seen]).toEqual(expect.arrayContaining(['Gameplay', 'Requirements'])) // Requirements: the Docket's own summary
    expect([...seen].filter((t) => t.includes('Advancement'))).toEqual([]) // a rank's Advancement is its path (user, 2026-12-27)
    expect([...seen].filter((t) => t.includes('Modifiers'))).toEqual([]) // the modifiers have their panel (user, 2026-12-25)
  }, 60_000) // every card, mounted in the new design

  it('shows a post in two parts as the post has it, with rows added later in their place', () => {
    const w = card('crux', true)
    expect(w.findAll('.dk-run-title').map((h) => h.text().replace(/\s*\d+ \/ \d+$/, ''))).toEqual([
      'Requirements',
      'Gameplay Requirements',
    ])
    const rows = w.findAll('.dk-tick').map((b) => b.attributes('aria-label'))
    const at = (t) => rows.findIndex((r) => r.includes(t))
    // Immortalis, then Dominus (stored before it), then Peritus, then Promethean (stored last), then the Ordeals
    expect(at('Immortalis')).toBeLessThan(at('Dominus'))
    expect(at('Dominus')).toBeLessThan(at('Peritus'))
    expect(at('Peritus')).toBeLessThan(at('Promethean'))
    expect(at('Promethean')).toBeLessThan(at('Extermination'))
    // a row stands for its stored position
    expect(w.findAll('.dk-tick')[at('Promethean')].attributes('data-at')).toBe('r-' + (BY.crux.req.length - 1))
  })

  it('draws the emoji in a requirement as the post does', () => {
    const w = card('crux', true)
    expect(w.find('.dk-tick .dk-emoji').attributes('src')).toContain('/emojis/400000000000000001')
  })

})

it('shows a picture for a card without an emoji when one is filed under its key (the Captain)', () => {
  docket.record = {}
  expect(card('rkCaptain').find('.dk-medal img').exists()).toBe(true)
  expect(card('rkLieutenant').find('.dk-medal img').exists()).toBe(false) // initials, as before
  // the guild's own emoji, once the server serves it, comes first
  docket.emoji = { zCaptain: { id: '400000000000000011', animated: false } }
  expect(card('rkCaptain').find('.dk-medal img').attributes('src')).toContain('/emojis/400000000000000011.')
})

it('shows a rank on the way to a held one as Former, and none a kept Service Record lists', () => {
  docket.record = { rkFiredrakesstCompany: { on: true } }
  const bb = card('rkBattleBrother', true)
  expect(bb.text()).toContain('Former: you hold Firedrake Veteran')
  expect(bb.find('.dk-role').text()).toBe('Former')
  expect(bb.find('.dk-state').text()).toBe('Before Firedrake Veteran')
  expect(card('rkSergeant').find('.dk-role').exists()).toBe(false) // not certain
  docket.record = { rkFiredrakesstCompany: { on: true }, _sr: { l: [{ k: 'rkSergeant' }] } }
  expect(card('rkSergeant').find('.dk-role').exists()).toBe(false) // the Service Record is off the page (user, 2026-12-20)
})

it('keeps each class of Every Operation Solo its own operations and links', async () => {
  docket.record = { soloOps: { m: { 0: true, 1: true }, l: { 0: 'https://discord.com/channels/1/2/3' } } }
  const w = card('soloOps', true)
  const btn = (t) => w.findAll('.dk-cls-btn').find((b) => b.text().startsWith(t))
  expect(btn('Mixed classes').text()).toContain('2/13')
  await btn('Heavy').trigger('click')
  expect(docket.record.soloOps).toEqual({
    cls: 'Heavy',
    byCls: { '': { m: { 0: true, 1: true }, l: { 0: 'https://discord.com/channels/1/2/3' } } },
  })
  await w.findAll('.dk-ops .dk-tick')[4].trigger('click')
  await btn('Mixed classes').trigger('click')
  expect(docket.record.soloOps.m).toEqual({ 0: true, 1: true })
  expect(docket.record.soloOps.byCls).toEqual({ Heavy: { m: { 4: true } } })
  expect(btn('Heavy').text()).toContain('1/13')
})

// Phase 10.5: Storm Proven's true solo rows are proven by its operations, as a Dominus card's foe rows are
it('asks Storm Proven for two true solo operations of each enemy, each with its report, and counts them on its rows', async () => {
  docket.record = {}
  const w = card('stormProven', true)
  const tick = (i) => w.find(`.dk-ops [data-at="m-${i}"]`)
  // in the new design each foe row heads its operations, with its count (user, 2026-12-24), and the whole report ticks one
  const grp = (t) => w.findAll('.dk-op-grp').find((r) => r.text().includes(t))
  expect(w.findAll('.dk-ops [data-at^="m-"]').map((b) => b.attributes('aria-label')).sort()).toEqual(
    [0, 1, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => MISSIONS[i][0]).sort(),
  )
  // its conditions in the post's lead over the operations (2026-12-27), not repeated in the operations' short line
  expect(w.find('.dk-ops-hd').exists()).toBe(false)
  expect(w.find('.dt-lead').text()).toMatch(/Absolute\s+True Solo.*zero.*incapacitations.*Geneseed.*1x Armoury Data.*Extermination Rank A.*Reject Reports/s)
  expect(grp('Tyranid operations').find('.dk-sec-n').text()).toBe('0 / 2')
  await report(w, 0, LINK + 0)
  await report(w, 1, LINK + 1)
  expect([grp('Tyranid operations').find('.dk-sec-n').text(), grp('Chaos operations').find('.dk-sec-n').text()]).toEqual(['2 / 2', '0 / 2'])
  expect(grp('Tyranid operations').classes()).toContain('on')
  expect(tick(5).attributes('disabled')).toBeDefined() // a third Tyranid one
  expect(tick(4).attributes('disabled')).toBeUndefined()
  expect(docket.record.stormProven).toEqual({ m: { 0: true, 1: true }, l: { 0: LINK + 0, 1: LINK + 1 } })
})

it('shows the count of each enemy on the Dominus cards too, as their rows have always been met', async () => {
  docket.record = { domLegionarii: { m: { 0: true, 4: true, 9: true } } }
  const w = card('domLegionarii', true)
  const count = (t) => w.findAll('.dk-op-grp').find((r) => r.text().includes(t)).find('.dk-sec-n').text() // the foe row heads its operations
  expect([count('Tyranid operations'), count('Chaos operations')]).toEqual(['1 / 2', '2 / 2'])
})

// Final fix of 10.5: a report on two operations settled on the card, and taken back
it('settles one report on two operations of Storm Proven by its own report, and Undo brings the clash back', async () => {
  const A = LINK + 1, B = LINK + 2
  const twin = { m: { 0: true, 1: true }, l: { 0: A, 1: A } }
  docket.record = { stormProven: structuredClone(twin) }
  const w = card('stormProven', true)
  const tyranid = () => docket.engine.app(BY.stormProven).split('\n').find((x) => x.includes('Tyranid operations'))
  expect(w.findAll('.dk-twin').map((x) => x.text())).toEqual(['Same report as Inferno: replace or remove it on one']) // the second, as the step and the post say (Codex 01)
  expect(tyranid()).toMatch(/^> - Not met yet:/)
  await w.find('.dk-ops [data-at="l-1"] .dk-rl-btn').trigger('click') // Edit
  await w.find('.dk-ops [data-at="l-1"] input').setValue(B)
  expect([docket.record.stormProven.l, w.findAll('.dk-twin').length, tyranid()]).toEqual([{ 0: A, 1: B }, 0, expect.stringMatching(/^> - True solo/)])
  docket.undoLast()
  await w.vm.$nextTick()
  expect([docket.record.stormProven, w.findAll('.dk-twin').length, tyranid()]).toEqual([twin, 1, expect.stringMatching(/^> - Not met yet:/)])
})

describe('the reports Storm Proven held before its operations', () => {
  const rows = (w) => w.findAll('.dk-earlier .dk-row')
  const names = (w) => rows(w).map((r) => r.find('.dk-earlier-name').text())
  const options = (r) => r.findAll('option').map((o) => o.text())
  // the operation picked, then its button
  const give = async (r, m) => {
    await r.find('select').setValue(String(m))
    await r.findAll('button').find((x) => x.text() === 'Give').trigger('click')
  }

  it('stay as they were, and go to an operation only by hand, in one Undo step', async () => {
    const old = { r: { 0: true, 1: true }, ll: { 0: [LINK + 1, LINK + 2] }, rl: { 1: 'discord.com/channels/9' } }
    docket.record = { stormProven: structuredClone(old) }
    const w = card('stormProven', true)
    expect(names(w)).toEqual(['Tyranid report 1', 'Tyranid report 2', 'Chaos report 1'])
    expect(docket.record.stormProven).toEqual(old) // nothing given away by itself
    expect(options(rows(w)[0])).toEqual(['Operation…', ...[0, 1, 5, 6, 8, 10].map((i) => MISSIONS[i][0])])
    expect(rows(w)[2].find('select').exists()).toBe(false) // unfinished: to be finished first
    const undo = docket.undo.length
    await rows(w)[0].find('select').setValue('0')
    expect(docket.record.stormProven).toEqual(old) // picked, not given yet: arrow keys on a closed select pick at once
    await rows(w)[0].findAll('button').find((x) => x.text() === 'Give').trigger('click')
    expect(docket.record.stormProven).toEqual({ ...old, m: { 0: true }, l: { 0: LINK + 1 }, ll: { 0: [LINK + 2] } })
    expect(docket.undo.length).toBe(undo + 1)
    expect(names(w)).toEqual(['Tyranid report 1', 'Chaos report 1'])
    expect(options(rows(w)[0])).not.toContain('Inferno') // it holds a report now
    docket.undoLast()
    await w.vm.$nextTick()
    expect(docket.record.stormProven).toEqual(old)
    expect(names(w)).toEqual(['Tyranid report 1', 'Tyranid report 2', 'Chaos report 1'])
  })

  // Final review of 10.5, 3: a pick belongs to the report it was made for, not to the place it stood in
  it('forget a pick when its report goes, and none moves to the next', async () => {
    docket.record = { stormProven: { ll: { 0: [LINK + 1, LINK + 2] } } }
    const w = card('stormProven', true)
    const giveOf = (r) => r.findAll('button').find((x) => x.text() === 'Give')
    await rows(w)[0].find('select').setValue('0') // Inferno, operation 0
    expect(giveOf(rows(w)[0]).attributes('disabled')).toBeUndefined()
    await rows(w)[0].find('.dk-rl-btn').trigger('click')
    await rows(w)[0].find('input').setValue('') // report 1 emptied: report 2 moves up
    expect(names(w)).toEqual(['Tyranid report 1'])
    expect([rows(w)[0].find('select').element.value, giveOf(rows(w)[0]).attributes('disabled')]).toEqual(['', ''])
    docket.undoLast()
    await w.vm.$nextTick()
    expect(names(w)).toEqual(['Tyranid report 1', 'Tyranid report 2'])
    expect(rows(w).map((r) => [r.find('select').element.value, giveOf(r).attributes('disabled')])).toEqual([['', ''], ['', '']])
    await give(rows(w)[1], 0)
    expect(docket.record.stormProven).toEqual({ ll: { 0: [LINK + 1] }, m: { 0: true }, l: { 0: LINK + 2 } })
  })

  it('can be finished or emptied where they are', async () => {
    docket.record = { stormProven: { rl: { 1: 'discord.com/channels/9' } } }
    const w = card('stormProven', true)
    await rows(w)[0].find('.dk-rl-btn').trigger('click')
    await rows(w)[0].find('input').setValue(LINK + 3)
    expect(docket.record.stormProven).toEqual({ rl: { 1: LINK + 3 } })
    expect(options(rows(w)[0])).toEqual(['Operation…', ...[3, 4, 7, 9].map((i) => MISSIONS[i][0])])
    await rows(w)[0].find('.dk-rl-btn').trigger('click')
    await rows(w)[0].find('input').setValue('')
    expect(names(w)).toEqual([])
    expect(docket.record.stormProven.rl?.[1]).toBeUndefined()
  })

  it('never go over a report an operation holds, nor beyond its enemy’s quota, and none is lost', async () => {
    // Inferno and Decapitation ticked, Inferno with a report that is also kept in the list (as two devices may leave it)
    docket.record = { stormProven: { m: { 0: true, 1: true }, l: { 0: LINK + 9 }, ll: { 0: [LINK + 1, LINK + 9] } } }
    const w = card('stormProven', true)
    expect(options(rows(w)[0])).toEqual(['Operation…', 'Decapitation']) // ticked without a report; a third would be too many
    expect(rows(w)[1].text()).toContain('Also the report of Inferno')
    await give(rows(w)[0], 1)
    expect(docket.record.stormProven).toEqual({ m: { 0: true, 1: true }, l: { 0: LINK + 9, 1: LINK + 1 }, ll: { 0: [LINK + 9] } })
    docket.edit('stormProven', (x) => (x.ll[0] = [LINK + 9, LINK + 5]))
    await w.vm.$nextTick()
    expect(rows(w)[1].find('select').exists()).toBe(false)
    expect(rows(w)[1].text()).toContain('No Tyranid operation free')
    expect(docket.record.stormProven.ll[0]).toEqual([LINK + 9, LINK + 5])
  })
})

it('asks Master of Arms for three reports of each mode per company, and writes them by mode', async () => {
  docket.record = {}
  const w = card('masterArms', true)
  const row = () => w.findAll('.dk-row').find((r) => r.text().includes('2nd Co:'))
  const group = (n) => row().findAll('.dk-row-group').find((g) => g.text().includes(n))
  expect(row().find('.dk-links summary').text()).toContain('0 / 12')
  expect(row().findAll('.dk-row-group')).toHaveLength(4)
  await group('Seize Ground').find('input').setValue(LINK + 1)
  expect(docket.record.masterArms.ll[3]).toEqual(['', '', '', '', '', '', LINK + 1]) // Seize Ground's first place
  expect(group('Seize Ground').findAll('input')).toHaveLength(2)
  expect(group('Annihilation').findAll('input')).toHaveLength(1)
  expect(row().find('.dk-links summary').text()).toContain('1 / 12')
  await group('Seize Ground').find('input').setValue('')
  expect(docket.record.masterArms.ll).toBeUndefined()
  for (let g = 0; g < 4; g++) for (let j = 0; j < 3; j++) await row().findAll('.dk-row-group')[g].findAll('input')[j].setValue(LINK + g + j)
  expect(row().classes()).toContain('on')
})

it('keeps each Dragonguard team its own operations, links and members, in a tracker of its own', () => {
  docket.record = { dgTeam1: { team: '<@1>', m: { 0: true }, l: { 0: 'https://discord.com/channels/1/2/3' } } }
  expect(card('dgTeam1', true).find('[data-at="m-0"]').attributes('aria-pressed')).toBe('true')
  const third = card('dgTeam3', true)
  expect([third.find('[data-at="m-0"]').attributes('aria-pressed'), third.find('.dk-cls').exists()]).toEqual(['false', false])
})

it('counts only whole links as reports, on the row and in its groups', async () => {
  const i = BY.rkBattleBrother.req.findIndex((x) => x.links)
  const list = Array.from({ length: 7 }, (_, n) => LINK + n)
  docket.record = { rkBattleBrother: { ll: { [i]: [...list, 'pending'] } } }
  const w = card('rkBattleBrother', true)
  const n = () => w.find('.dk-links .dk-sec-n').text()
  const field = () => w.find(`[data-at="ll-${i}-7"]`)
  expect([n(), field().element.value]).toEqual(['7 / 8', 'pending'])
  const reports = () => docket.engine.app(BY.rkBattleBrother).match(/\[\d+\]\(https/g)?.length
  docket.edit('rkBattleBrother', (x) => (x.r = { [i]: true })) // ticked by hand: the count stays what it is
  await w.vm.$nextTick()
  expect([n(), reports()]).toEqual(['7 / 8', 7])
  await field().setValue(LINK + 7)
  expect([n(), reports()]).toEqual(['8 / 8', 8])
  docket.undoLast()
  await w.vm.$nextTick()
  expect([n(), field().element.value]).toEqual(['7 / 8', 'pending'])

  const g = BY.masterArms.req.findIndex((x) => x.per)
  docket.record = { masterArms: { ll: { [g]: [LINK, 'pending'] } } }
  expect(card('masterArms', true).find('.dk-row-group .dk-sec-n').text()).toMatch(/^1 \//)
})

// Review of 5db8140, 2: an unfinished text is kept to go on with, and proves nothing.
describe('an unfinished link', () => {
  const UNFINISHED = ['pending', 'https://', 'https://?', 'http://example.org/1', 'https://example.org/a b']
  const type = async (w, at, text) => {
    const box = w.find(`[data-at="${at}"]`)
    await box.find('.dk-rl-btn').trigger('click')
    await box.find('input').setValue(text)
  }

  it.each(UNFINISHED)('ticks no operation and opens nothing: %s', async (text) => {
    const w = card('irae', true)
    await type(w, 'l-0', text)
    expect(docket.record.irae).toEqual({ l: { 0: text } })
    expect(w.find('.dk-ops-head .dk-sec-n').text()).toBe('0 / 13')
    expect(w.find('[data-at="l-0"] a.dk-rl-chip').exists()).toBe(false)
    await w.find('[data-at="l-0"] .dk-rl-btn').trigger('click')
    expect(w.find('[data-at="l-0"] input').element.value).toBe(text) // still there to go on with
    expect(w.find('[data-at="l-0"] a.dk-rl-chip').exists()).toBe(false)
    await w.find('[data-at="l-0"] input').setValue(LINK)
    expect(docket.record.irae).toMatchObject({ m: { 0: true }, l: { 0: LINK } })
  })

  it('takes the tick back in the new design, where only a whole report ticks an operation (user, 2026-12-24)', async () => {
    docket.record = { irae: { m: { 0: true } } }
    await type(card('irae', true), 'l-0', 'pending')
    expect(docket.record.irae).toEqual({ m: {}, l: { 0: 'pending' } })
  })

  it.each(['rkCompanyAncient', 'rkCompanyChampion'])('confirms no time of %s', async (k) => {
    const times = BY[k].req.flatMap((x, i) => (x.sc === 'Time' ? [i] : []))
    const all = (v) => Object.fromEntries(times.map((i) => [i, v]))
    docket.record = { [k]: { rs: all('20'), r: { ...all(true), [times[3]]: undefined } } }
    const w = card(k, true)
    const sum = () => w.find('.dk-calc').text()
    await type(w, 'rl-' + times[3], 'pending')
    expect(sum()).toContain('provisional')
    expect(docket.engine.app(BY[k])).toContain('provisional')
    await type(w, 'rl-' + times[3], LINK)
    expect(sum()).toBe('1:20:00 · 2 points')
  })

  it('raises no counter', async () => {
    const w = card('xenosbane', true)
    const field = () => w.findAll('.dk-ctr-links input').at(-1)
    await field().setValue('pending')
    expect(docket.record.xenosbane.n).toBeUndefined()
    expect(field().element.value).toBe('pending')
    await field().setValue(LINK)
    expect(docket.record.xenosbane.n).toBe(1)
  })

  it('completes no set of a brother helped', () => {
    docket.record = { domMinister: { mb: [{ w: 'Brother One', home: true, ops: [0, 1, 6, 9].map((m) => ({ m, c: 'Sagittarii', u: 'https://?' })) }] } }
    expect(docket.rules.rCnt(BY.domMinister)).toBe(0)
    expect(docket.engine.app(BY.domMinister)).not.toContain('https://?')
  })
})

it('has the field for each link the Overview misses on a held rank', async () => {
  for (const a of ALL.filter((x) => x.track === 3)) {
    docket.record = { [a.k]: { on: true } }
    const w = card(a.k, true)
    for (const { at } of missingLinks(a, docket)) expect([a.k, at, w.findAll(`[data-at="${at}"]`).length]).toEqual([a.k, at, 1])
    w.unmount()
  }
})

// Follow the Overview's next step from nothing to the application: each names a field the open card shows, doing it leads on.
describe('the next step of a card', () => {
  const done = {
    m: (x, i) => (x.m = { ...x.m, [i]: true }),
    pr: (x, i) => (x.pr = { ...x.pr, [i]: true }),
    l: (x, i, j, k) => {
      x.l = { ...x.l, [i]: LINK + i } // each operation its own report: one on two is not ready
      if (linkTicks(BY[k])) x.m = { ...x.m, [i]: true } // as its field does there (user, 2026-12-24)
    },
    r: (x, i) => (x.r = { ...x.r, [i]: true }),
    rl: (x, i) => (x.rl = { ...x.rl, [i]: LINK }),
    ll: (x, i, j) => {
      const list = [...(x.ll?.[i] || [])]
      while (list.length < j) list.push('')
      list[j] = LINK + j
      x.ll = { ...x.ll, [i]: list }
    },
    rn: (x, i) => (x.rn = { ...x.rn, [i]: 'One, Two, Three, Four, Five' }),
    c: (x, f) => (x[f] = 99),
    team: (x) => (x.team = 'Brother One, Brother Two'), // a tracker's pair
    cls: (x) => (x.cls = 'Heavy'),
  }
  // one card of each set that differs only in its class; none no longer awarded, which have no next step (Docket.legacy.test.js)
  const walk = ALL.filter((a) => !a.nocheck && !a.plain && !a.legacy && !/(Oppugnatores|Speculatores|Signifer|Sagittarii|Principii|Technicus)$/.test(a.k))
  it.each(walk.map((a) => a.k))('stands on the card, %s', async (k) => {
    docket.me = {} // the roles are read: a rank waits for them
    const w = card(k, true)
    const seen = new Set()
    for (let n = 0; n < 200; n++) {
      const { text, at, rank } = nextStep(BY[k], docket)
      if (ROLE_ONLY.has(k) && !at) return expect(['See what it takes', 'Given by command: nothing to apply for']).toContain(text) // nothing to write (2026-12-25)
      if (rank === 3 || !at) return expect([0, text]).toEqual([n, 'See what it takes'])
      if (at.startsWith('in:')) return // a tracker inside the card, folded: Docket.goto.test.js follows it
      const [bag, i, j] = at.split('-')
      if (!seen.has(bag)) {
        await w.vm.$nextTick()
        expect([text, w.findAll(`[data-at="${at}"]`).length]).toEqual([text, 1])
      }
      seen.add(bag)
      if (at === 'write') return
      docket.edit(k, (x) => {
        if (bag === 'rs') x.rs = { ...x.rs, [i]: BY[k].req[i].sc === 'Time' ? '20' : '3–2' }
        else if (bag === 'mb') x.mb = [true, false, false].map((home) => ({ w: 'Brother One', home, ops: [0, 1, 6, 9].map((m) => ({ m, c: 'Sagittarii', u: LINK })) }))
        else done[bag](x, i, +j, k)
      })
    }
    expect.unreachable('it never ends')
  })
})

// Codex review 2026-12-19: Company Dragonguard as Sergeant-at-Arms, a tracker for each team, titled by your company
it('shows a tracker for each Dragonguard team and its Eternal War pair, under your company, and its rows tick themselves', async () => {
  docket.record = { _me: { co: 'co4' } }
  const w = card('dragonguard', true)
  // one under another (user, 2026-12-22), each by its own part of the name, folded until its head opens it, titled by your company
  const heads = w.findAll('.dk-trk-head')
  expect(heads.map((b) => b.attributes('data-tab-btn'))).toEqual(['dgTeam1', 'dgTeam2', 'dgTeam3', 'dgEternal'])
  expect(heads.map((b) => b.find('.dk-trk-name').text())).toEqual(['Team 1', 'Team 2', 'Team 3', 'Eternal War'])
  expect(heads.map((b) => [b.attributes('aria-expanded'), b.find('.dk-trk-act').text()])[0]).toEqual(['false', 'Open'])
  const shown = () => w.findAll('.dk-trk-body .dk-card').map((c) => [c.attributes('id'), c.find('.dk-name').text()])
  expect(shown()).toEqual([])
  await heads[0].trigger('click')
  await heads[3].trigger('click')
  expect(shown()).toEqual([['card-dgTeam1', '4th Company · Team 1'], ['card-dgEternal', '4th Company · Eternal War']])
  await heads[0].trigger('click')
  expect(shown()).toEqual([['card-dgEternal', '4th Company · Eternal War']])
  expect(w.find('#card-dgEternal button.dk-open').exists()).toBe(false) // nothing to fold
  expect(w.find('.dk-cls').exists()).toBe(false) // no team to pick
  for (const i of BY.dragonguard.req.flatMap((x, i) => (x.crew ? [i] : []))) {
    expect(w.find(`[data-at="r-${i}"]`).attributes('aria-disabled')).toBe('true')
    expect(w.find(`[data-at="rl-${i}"]`).exists()).toBe(false)
  }
  expect(card('dgTeam1', true).find('.dk-name').text()).toBe('Dragonguard Team 1') // by itself, as in the search
  // each team, Operations and Siege alike, and the Eternal War pair take two brothers at most (user, 2026-12-22)
  for (const k of ['dgTeam1', 'dgTeam2', 'dgTeam3', 'dgEternal']) {
    docket.record = { [k]: { team: 'Brother A, Brother B' } }
    const t = card(k, true)
    expect([BY[k].teamMax, t.find('.dk-team-field').exists()], k).toEqual([2, false])
  }
  docket.record = {}
  expect(card('dgTeam1', true).find('.dk-team-field input').attributes('placeholder')).toBe('Add team members (up to 2)')
  // a tracker is completed, not earned (user, 2026-12-22): in its head and on its line
  expect(card('dgTeam1', true).find('.dk-earn').text()).toBe('Completed')
  expect(card('irae', true).find('.dk-earn').text()).toBe('Earned')
  docket.record = { dgTeam1: { on: true } }
  expect(card('dragonguard', true).find('[data-tab-btn="dgTeam1"] .dk-sec-n').text()).toBe('Completed')
})

// a tracker stands only under a row of its card that it meets (user, 2026-12-22): one in none would be shown nowhere
it('lists every tracker inside a card in a row of that card that it meets', () => {
  const inside = Object.values(BY).filter((x) => x.in)
  expect(inside.length).toBeGreaterThan(0)
  for (const x of inside) expect([x.k, BY[x.in].req.some((q) => asReq(q).crew && asReq(q).a.includes(x.k))]).toEqual([x.k, true])
})

// a Siege row is run on Fortress or Hive (user, 2026-12-22): two choices with the maps' pictures, one at a time, pressed again taken back
it('lets a Siege row name its map, Fortress or Hive, and no row that is no Siege', async () => {
  docket.record = {}
  const w = card('libPyriel', true)
  const maps = () => w.findAll('[data-at^="sm-0-"]')
  expect(maps().map((b) => [b.text(), b.attributes('aria-pressed')])).toEqual([['Siege Fortress', 'false'], ['Siege Hive', 'false']])
  await maps()[1].trigger('click')
  expect([docket.record.libPyriel.sm, maps()[1].attributes('aria-pressed')]).toEqual([{ 0: 'Hive' }, 'true'])
  await maps()[0].trigger('click')
  expect(docket.record.libPyriel.sm).toEqual({ 0: 'Fortress' })
  await maps()[0].trigger('click')
  expect(docket.record.libPyriel.sm).toBeUndefined()
  expect(card('completur', true).findAll('.dk-maps')).toHaveLength(0) // its Siege category is a tick of its own
  expect(card('stormProven', true).findAll('.dk-maps')).toHaveLength(0)
})

// each report field names the channel its report is posted in (user, 2026-12-22), and says when a link is from another
it('names the channel a report comes from: Operations, Reject (True Solo) or Eternal War Reports', async () => {
  const G = 'https://discord.com/channels/1322056087792521269/'
  docket.record = { stormProven: { l: { 0: G + '1322056090468356099/1' } }, irae: { l: { 0: G + '1322056090468356099/1' } } }
  const sp = card('stormProven', true)
  expect(sp.find('[data-at="l-0"] .dk-rl-warn').text()).toBe('Not in Reject Reports') // a True Solo run goes to Reject Reports
  expect(card('irae', true).find('[data-at="l-0"] .dk-rl-warn').exists()).toBe(false)
  await sp.find('[data-at="l-1"] .dk-rl-btn').trigger('click')
  expect(sp.find('[data-at="l-1"] .dk-rl-help a').attributes('href')).toBe(G + '1399525795608793208')
  // the Eternal War wins of a Dragonguard pair
  const i = BY.dgEternal.req.findIndex((x) => x.links)
  const ew = card('dgEternal', true)
  expect(ew.find('.dk-links summary').text()).toMatch(/^Eternal War reports/)
  expect(ew.find('.dk-links .dk-from a').attributes('href')).toBe(G + '1373068609311735920')
  expect(i).toBeGreaterThanOrEqual(0)
})

// Sergeant-at-Arms (user, 2026-12-18): a tracker for each team of your company and each other company, inside the card
it('gives Sergeant-at-Arms a tracker for each own team and each other company, which counts its matches', () => {
  docket.record = { _me: { co: 'co3' } }
  const w = card('sgtArms', true)
  const ids = w.findAll('.dk-trk-head').map((b) => b.attributes('data-tab-btn'))
  expect(ids).toEqual(['sgtTeam1', 'sgtTeam2', 'sgtTeam3', ...[1, 2, 4, 5, 6, 7].map((c) => 'sgtCo' + c)])
  expect(w.findAll('.dk-trk-name').map((b) => b.text()).slice(2, 4)).toEqual(['Team 3', '1st Company'])
  expect(w.find('.dk-trks .dk-hint').exists()).toBe(false) // each tracker's Write says it (user, 2026-12-25)
  // under the rows they meet: the three teams of your company, then the six other companies (yours, the 3rd, has none)
  const under = (i) => own(w, `[data-at="r-${i}"]`).element.closest('.dk-row').querySelectorAll('.dk-trk-head').length
  expect(BY.sgtArms.req.flatMap((x, i) => (x.crew ? [under(i)] : []))).toEqual([3, 6])
  // the rows its trackers meet take no tick by hand, and ask for no report
  for (const i of BY.sgtArms.req.flatMap((x, i) => (x.crew ? [i] : []))) {
    const tick = w.find(`[data-at="r-${i}"]`)
    expect([tick.attributes('aria-disabled'), tick.attributes('title')]).toEqual(['true', 'Ticks itself once its trackers below are marked completed'])
    expect(w.find(`[data-at="rl-${i}"]`).exists()).toBe(false)
  }
  docket.record = { sgtTeam1: { ll: { 0: [LINK, LINK + 'b'], 3: ['pending'] } } } // two matches, each its own report (Codex 25)
  expect(card('sgtTeam1').find('.dk-state').text()).toBe('2 / 20 matches') // only whole links count
})

// user, 2026-12-22: a tracker's post that Discord split is linked by its first message; the rest stands right under it
it('takes a tracker report’s post link alone, no field for further parts', async () => {
  docket.record = { sgtTeam1: { on: true, parts: [LINK + '1'] } }
  const w = card('sgtTeam1', true)
  await w.find('[data-at="post"]').setValue(LINK)
  expect(w.find('[data-at="part-1"]').exists()).toBe(false) // an older part stays stored, with no field
  expect(w.find('[data-at="write"]').attributes('aria-describedby')).toBeTruthy()
  expect(w.find('#dk-sgtTeam1-write').text().replace(/ [^.]*↗$/, '')).toBe('Writes this report, to post in your own thread: once it is posted, mark it as completed and paste its post link under Your record.')
  docket.record = { dgEternal: { on: true, post: LINK } }
  expect(card('dgEternal', true).find('[data-at="part-1"]').exists()).toBe(false) // Dragonguard's trackers alike
})

// Codex review 2026-12-19, second round
describe('rows proven by hand or by their post, beside the automatic ones', () => {
  // 1: a Reliquii class is proven by screenshots; Reliquii Totalum, once held, meets its rows
  it('lets a Reliquii class row be ticked by hand, until the Totalum meets it', () => {
    const tick = () => card('reliquiiLegionarii', true).find('[data-at="r-0"]')
    expect(tick().attributes('aria-disabled')).toBeUndefined()
    docket.record = { reliquii: { on: true } }
    expect(tick().attributes('aria-disabled')).toBe('true')
  })
  // a team's Siege run stands in its tracker only (user, 2026-12-22): the team rows' heading names it, the card shows no row of its own
  it("leaves a team's Siege run to its tracker on the Dragonguard card", () => {
    docket.record = { dgTeam1: { r: { 0: true }, rl: { 0: LINK } } }
    const w = card('dragonguard', true)
    expect(own(w, '[data-at="r-5"], [data-at="r-6"], [data-at="r-7"]').exists()).toBe(false)
    expect(w.find('.dk-blk-hd').text()).toMatch(/Siege Wave 25 on .*Substantial with three different teams/)
    expect(w.find('[data-tab-btn="dgTeam1"]').exists()).toBe(true)
  })
  // Veterancy: a screenshot or its report proves the level asked for; the Veterancy accolade (level 50) meets it too
  it.each([['sgtArms', 'level 25'], ['stormProven', 'Rank 30'], ['masterArms', 'maxed out']])('takes a report on the Veterancy row of %s', (k, find) => {
    const i = BY[k].req.findIndex((x) => asReq(x).t?.includes(find))
    const w = card(k, true)
    expect([w.find(`[data-at="r-${i}"]`).attributes('aria-disabled'), w.find(`[data-at="rl-${i}"]`).exists()]).toEqual([undefined, true])
  })
})

it('asks for a screenshot on an Ordeal row, and still shows a link pasted before', () => {
  const ordeal = (w) => w.findAll('.dk-row').find((r) => r.text().includes('Glorious Victory'))
  const row = ordeal(card('sgtArms', true))
  expect(row.text()).toContain('Attach a screenshot when posting')
  expect(row.find('.dk-rl').exists()).toBe(false)
  const i = BY.sgtArms.req.findIndex((x) => x.t?.includes('Glorious Victory'))
  docket.record = { sgtArms: { r: { [i]: true }, rl: { [i]: LINK } } }
  expect(ordeal(card('sgtArms', true)).find('.dk-rl').exists()).toBe(true)
})

it('asks a class Promethean for a screenshot, with no report link anywhere', () => {
  docket.record = { proLegionarii: { r: { 0: true } } }
  const w = card('proLegionarii', true)
  expect(w.text()).toContain('Attach a screenshot when posting')
  expect(w.text()).not.toContain('Report link')
  expect(docket.engine.app(BY.proLegionarii)).toContain(
    '> - All Class Prestige Perk achievements for the Tactical · ***Screenshot Attached.***',
  )
})

// a row drawn as a detail view's (user, 2026-12-23): a card with hero shows its Requirements (sec) so, a mission card (verify) every row
// a row drawn as the detail views draw it: every row of one, and the Requirements of a card whose hero carries the guild post's words
// (curated in DocketCard.vue); every other card in the new design keeps its own rows (user, 2026-12-25)
const curated = (a) => ['reqs', 'lead', 'reqLines', 'notes'].some((x) => a.hero?.[x])
const inDetail = (k, i) => !!BY[k].hero && (!!BY[k].verify || (curated(BY[k]) && !!asReq(BY[k].req[i]).sec))
// a foe row in the new design heads its operations: met by them, no box at all (user, 2026-12-24)
const foeHead = (w, i) => w.find(`.dk-op-grp[data-at="r-${i}"]`)

// "Promethean Totalum or N class-specific Promethean accolades" on the Apothecarion cards: [card, row, N]
const PRO = ALL.filter((a) => /^pro(?!Totalum)[A-Z]/.test(a.k)).map((a) => a.k)
const APO = [['apoVault', 2, 5], ['apoMedica', 2, 4], ['apoWarp', 2, 3], ['apoCustis', 1, 4], ['apoLitany', 1, 2], ['apoSublata', 1, 2]]
describe.each(APO)('the Promethean row of %s', (k, i, n) => {
  const earned = (...ks) => Object.fromEntries(ks.map((x) => [x, { on: true }]))
  // the same answer from the card, its progress on the Overview and the application
  const says = (record) => {
    docket.record = JSON.parse(JSON.stringify({ ...record, [k]: { ...record[k], pin: true } }))
    const on = docket.rules.rOn(BY[k], i)
    const pct = Math.round(100 * docket.rules.prog(BY[k]))
    const row = card(k, true).find(`[data-at="r-${i}"]`)
    expect(inDetail(k, i) ? String(row.find('.dt-orb').classes('is-done')) : row.attributes('aria-pressed')).toBe(String(on)) // a detail view: its status circle
    const tracked = mount(DocketOverview).findAll('.ov-panel').find((x) => x.find('h3').text().startsWith('Tracked'))
    expect([tracked.find('b').text(), tracked.text()]).toEqual([BY[k].n, expect.stringContaining(`${pct}% ·`)])
    expect(docket.engine.app(BY[k]).includes(docket.engine.plain(BY[k].req[i].t).split(' or ')[0].trim())).toBe(on)
    return on
  }
  it('is met by the Totalum alone, and by as many class accolades as it asks for, not one fewer', () => {
    expect(PRO).toHaveLength(7)
    expect(says({})).toBe(false)
    expect(says(earned('proTotalum'))).toBe(true)
    expect(says(earned(...PRO.slice(0, n)))).toBe(true)
    expect(says(earned(...PRO.slice(-n)))).toBe(true)
    expect(says(earned(...PRO.slice(0, n - 1)))).toBe(false)
  })
  it('opens again without the Totalum, and leaves what was entered by hand', () => {
    const own = { r: { 4: true }, rl: { 4: LINK }, team: 'Brother One' }
    expect(says({ ...earned('proTotalum'), [k]: own })).toBe(true)
    const full = docket.rules.prog(BY[k])
    docket.edit('proTotalum', (x) => delete x.on)
    expect(docket.rules.rOn(BY[k], i)).toBe(false)
    expect(docket.rules.prog(BY[k])).toBeLessThan(full)
    expect(docket.record[k]).toEqual({ ...own, pin: true })
  })
})

// A row the rules meet is ticked already: a click on it must leave no tick behind that nobody sees. [card, row, the record that
// meets it, the entry that stops meeting it, what the title says]
const foe = (name, n) => Object.fromEntries(MISSIONS.flatMap(([m], i) => (FOE[m] === name ? [[i, true]] : [])).slice(0, n))
const helped = (home, n) => Array.from({ length: n }, (_, j) => ({ w: 'Brother ' + j, ops: [0, 1, 6, 9].map((m) => ({ m, c: 'Sagittarii', u: LINK })), ...(home && { home }) }))
// an accolade of the 4th Company, for a row that asks for one of your company's (cat: 'mine')
const CO4 = CATS.find(([id]) => id === 'co4')[2].flatMap((s) => s[2]).find((a) => !a.track && !a.nocheck && !a.legacy).k
const SELF = [
  ['an accolade', 'dragonguard', 0, { irae: { on: true } }, 'irae', 'Ticked by your earned accolade'],
  ['one of several accolades', 'crux', 1, { ultrix: { on: true } }, 'ultrix', 'Ticked by your earned accolade'],
  ['a Totalum for its parts', 'crux', 2, { domTotalum: { on: true } }, 'domTotalum', 'Ticked by your earned accolade'],
  ['a rank or higher', 'crux', 0, { rkCaptain: { on: true } }, 'rkCaptain', 'Ticked by your rank'],
  ['one of several ranks', 'rkFiredrakesstCompany', 0, { rkSergeant: { on: true } }, 'rkSergeant', 'Ticked by your rank'],
  ['a rank held long enough', 'rkBattleBrother', null, { rkScout: { on: true, date: '2020-01-01' } }, 'rkScout', 'Ticked by the Held since date of your rank'],
  ['either of two, the rank', 'apoVault', 0, { rkApothecary: { on: true } }, 'rkApothecary', 'Ticked by your rank'],
  ['either of two, the time in a rank', 'apoVault', 0, { rkHelixAdept: { on: true, date: '2020-01-01' } }, 'rkHelixAdept', 'Ticked by the Held since date of your rank'],
  ['the time in the company', 'rkCompanyVeteran', 0, { _me: { co: 'co3', coSince: '2020-01-01' } }, '_me', 'Ticked by your company date in Settings'],
  ['the Draconis history', 'rkLieutenant', 0, { _dm: { h: [{ mo: 'January', y: '2020', p: '40' }] }, dmAes: { n: 1, cl_n: {} } }, '_dm', 'Ticked by your Draconis Medal history'],
  ['accolades of a category', 'rkSergeant', BY.rkSergeant.req.findIndex((x) => x.cat), { _me: { co: 'co4' }, [CO4]: { on: true } }, CO4, 'Ticked by your earned accolades'],
  ["a team's tracker", 'dragonguard', 2, { dgTeam1: { on: true } }, 'dgTeam1', 'Ticked by its trackers below, once each is marked completed'],
  ['how often another was earned', 'art7', 0, { xenosbane: { n: 1 } }, 'xenosbane', 'Ticked by another of your cards'],
  ['operations of one enemy', 'domLegionarii', 3, { domLegionarii: { m: foe('Tyranid', 2) } }, 'domLegionarii', 'Ticked by the operations above'],
  ['a brother of the own company', 'domMinister', 1, { domMinister: { mb: helped(true, 1) } }, 'domMinister', 'Ticked by the brothers you helped'],
  ['two brothers of other companies', 'domMinister', 2, { domMinister: { mb: helped(false, 2) } }, 'domMinister', 'Ticked by the brothers you helped'],
  ['a proctor', 'dracoPrimus', 1, { dracoPrimus: { m: foe('Tyranid', 1), pr: foe('Tyranid', 1) } }, 'dracoPrimus', 'Ticked by an operation marked With proctor'],
].map(([name, k, i, record, source, why]) => [name, k, i ?? BY[k].req.findIndex((x) => (x.held || x.min) && x.days), record, source, why])
describe('a requirement that ticks itself', () => {
  const start = (record) => {
    vi.clearAllMocks()
    putDocketRecord.mockResolvedValue({ version: 2 })
    docket.record = JSON.parse(JSON.stringify(record))
    docket.base = JSON.stringify(docket.record)
  }
  const tickOf = (w, i) => own(w, `[data-at="r-${i}"]`)
  // nothing to undo, nothing to save, nothing sent
  const quiet = async (record) => {
    expect(docket.record).toEqual(record)
    expect([docket.undo.length, docket.save]).toEqual([0, 'saved'])
    await docket.flush()
    expect(putDocketRecord).not.toHaveBeenCalled()
  }

  it.each(SELF)('takes no tick by hand: %s (%s #%i)', async (_, k, i, record, source, why) => {
    start(record)
    const w = card(k, true)
    // a detail view: met, its reason under it, nothing to press; what met it goes, and the row opens
    if (i !== null && inDetail(k, i)) {
      const row = () => w.find(`[data-at="r-${i}"]`)
      expect([row().find('.dt-orb').classes('is-done'), row().find('.dt-src').text(), row().findAll('button').length]).toEqual([true, why, 0])
      docket.change(() => delete docket.record[source])
      await w.vm.$nextTick()
      expect([docket.rules.rOn(BY[k], i), row().find('.dt-orb').classes('is-done')]).toEqual([false, false])
      return
    }
    if (foeHead(w, i).exists()) {
      expect([foeHead(w, i).classes('on'), foeHead(w, i).findAll('button').length]).toEqual([true, 0])
      docket.change(() => (docket.record[k] = {}))
      await w.vm.$nextTick()
      expect([docket.rules.rOn(BY[k], i), foeHead(w, i).classes('on')]).toEqual([false, false])
      return
    }
    expect(tickOf(w, i).attributes('aria-pressed')).toBe('true')
    await tickOf(w, i).trigger('click')
    await quiet(record)
    expect(tickOf(w, i).attributes('title')).toBe(why)
    expect(tickOf(w, i).attributes('aria-disabled')).toBe('true')
    expect(tickOf(w, i).attributes('disabled')).toBeUndefined() // the focus and the Overview's links still reach it
    // what met it goes: the row opens, and the tick is the member's again
    docket.change(() => (source === k ? (docket.record[k] = {}) : delete docket.record[source]))
    await w.vm.$nextTick()
    expect([docket.rules.rOn(BY[k], i), tickOf(w, i).attributes('aria-pressed')]).toEqual([false, 'false'])
  })

  // not on a foe row: it heads its operations in the new design, with no box (an older tick there still counts)
  it.each(SELF.filter(([, k, i]) => !inDetail(k, i) && !asReq(BY[k].req[i]).foe))('lets an older tick by hand be taken back: %s (%s #%i)', async (_, k, i, record, source, why) => {
    const old = { ...record, [k]: { ...record[k], r: { [i]: true } } }
    start(old)
    const w = card(k, true)
    expect(docket.record).toEqual(old) // showing it takes nothing away
    expect(tickOf(w, i).attributes('aria-disabled')).toBeUndefined()
    expect(tickOf(w, i).attributes('title')).toBe(why + '. You also ticked it by hand: click the box to take that tick back')
    await tickOf(w, i).trigger('click')
    expect(docket.record[k].r).toEqual({})
    expect(docket.undo).toHaveLength(1)
    expect([tickOf(w, i).attributes('aria-pressed'), tickOf(w, i).attributes('aria-disabled')]).toEqual(['true', 'true'])
    docket.undoLast()
    expect(docket.record).toEqual(old)
  })

  // user, 2026-12-18: 100% of Ordeals ticks itself from the nine categories, and never by hand, also while it is open; it is
  // no requirement of its own, so it counts neither in Fulfilled nor in the progress
  it('ticks the Ordeals row of Completur Facta from its nine rows alone', async () => {
    const fulfilled = (w) => w.find('.dk-state').text().replace(' requirements', '')
    start({ completur: { r: { 1: true } } })
    const w = card('completur', true)
    await tickOf(w, 0).trigger('click')
    expect(docket.record.completur.r).toEqual({ 1: true })
    expect([tickOf(w, 0).attributes('aria-pressed'), tickOf(w, 0).attributes('aria-disabled')]).toEqual(['false', 'true'])
    expect(tickOf(w, 0).attributes('title')).toBe('Ticks itself once all the rows below are ticked')
    expect([fulfilled(w), docket.rules.prog(BY.completur)]).toEqual(['1 / 9', 1 / 9])
    for (let j = 2; j <= 9; j++) await tickOf(w, j).trigger('click')
    expect([tickOf(w, 0).attributes('aria-pressed'), tickOf(w, 0).attributes('aria-disabled')]).toEqual(['true', 'true'])
    expect(docket.record.completur.r).not.toHaveProperty('0')
    expect([fulfilled(w), docket.rules.prog(BY.completur), w.find('.dk-state').text()]).toEqual(['9 / 9', 1, '9 / 9 requirements'])
  })

  // every row of the catalogue the rules can meet: everything earned and done, but the card itself not earned yet
  // a company's own rows (only: n) stand in that company's tab, the Legion's in the first (user, 2026-12-28)
  const coTab = async (w, n) => {
    const b = w.findAll('.dk-tab').find((x) => x.text() === (n ? ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][n - 1] + ' Company' : 'Legion-wide'))
    if (b && b.attributes('aria-pressed') !== 'true') await b.trigger('click')
  }
  const SELF_FIELDS = ['a', 'held', 'min', 'co', 'dm', 'met', 'times', 'cat', 'or', 'foe', 'mb', 'proctor']
  const selfRows = (x) => (x.req || []).flatMap((q, i) => (SELF_FIELDS.some((f) => q[f] !== undefined) && !q.inTracker ? [i] : []))
  it('knows them all', () => expect(ALL.flatMap(selfRows)).toHaveLength(324)) // 299 + 25 of the 1st and 5th Company's own rows of Company Champion and Ancient since 2026-12-28; 294 (the Techmarine rank rows of Mechadendrite Expert and Servant of the Omnissiah since 2026-12-26, Warrior of Themis's rank row since 2026-12-25, the Final Vault's seven company rows held by one row since 2026-12-25, the five Reclusiam rows of Judiciar or higher and Black Helm's Decapitation, met by its operation, since 2026-12-24, Enduring Shield Vigil's two foe rows since 2026-12-23, the Final Vault's seven company rows and its events, Medica Ignis's Forging Trials since 2026-12-22, Mechadendrite Praeceptor's Peritus row and two foe rows since 2026-12-22, Storm Proven's two foe rows and Black Helm's Chaos row among them; the two event rows are by hand since 2026-12-20), six of a proctor, two of Sergeant-at-Arms' trackers (Dragonguard's three Siege runs stand in their trackers)
  it.each(ALL.filter((x) => selfRows(x).length).map((x) => x.k))('takes none on %s', async (k) => {
    const every = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
    const open = { date: '2020-01-01', m: every, pr: every, mb: [...helped(true, 1), ...helped(false, 2)] }
    const all = Object.fromEntries(ALL.map((x) => [x.k, x.k === k ? open : { ...open, on: true, n: 9 }]))
    for (const t of ['dgTeam1', 'dgTeam2', 'dgTeam3']) all[t].r = { 0: true } // each team's Siege run
    start({ ...all, _me: { co: 'co1', coSince: '2020-01-01' }, _dm: { h: [{ mo: 'January', y: '2020', p: '40' }] } })
    const before = JSON.stringify(docket.record)
    const w = card(k, true)
    for (const i of selfRows(BY[k])) {
      await coTab(w, BY[k].req[i].only) // a company's own rows stand in its tab (Company Champion and Ancient)
      // a detail view shows such a row met, with nothing to press
      if (inDetail(k, i)) {
        const row = w.find(`[data-at="r-${i}"]`)
        expect([i, row.find('.dt-orb').classes('is-done'), row.findAll('button, input[type=checkbox]').length]).toEqual([i, true, 0])
        continue
      }
      // a foe row in the new design heads its operations, met, with nothing to press (user, 2026-12-24)
      const head = w.find(`.dk-op-grp[data-at="r-${i}"]`)
      if (head.exists()) {
        expect([i, head.classes('on'), head.findAll('button').length]).toEqual([i, true, 0])
        continue
      }
      const t = tickOf(w, i)
      expect([i, t.attributes('aria-pressed'), t.attributes('aria-disabled'), !!t.attributes('title')]).toEqual([i, 'true', 'true', true])
      await t.trigger('click')
    }
    expect([JSON.stringify(docket.record) === before, docket.undo.length, docket.save]).toEqual([true, 0, 'saved'])
  })

  // user, 2026-12-19: what the rules tick takes no tick by hand, met or not yet; any other row still does, with Undo
  it('takes no tick by hand where the rules will tick the row, and still one on any other row', async () => {
    start({})
    const w = card('domLegionarii', true)
    expect([foeHead(w, 3).exists(), foeHead(w, 3).findAll('button').length]).toEqual([true, 0]) // nothing to press on it
    const undo = docket.undo.length
    await foeHead(w, 3).trigger('click')
    expect([docket.record.domLegionarii, docket.undo.length]).toEqual([undefined, undo])
    const i = BY.perComperio.req.findIndex((x) => /Armoury/.test(asReq(x).t))
    const p = card('perComperio', true)
    expect(tickOf(p, i).attributes('aria-disabled')).toBeUndefined()
    await tickOf(p, i).trigger('click')
    expect(docket.record.perComperio.r).toEqual({ [i]: true })
    docket.undoLast()
    await p.vm.$nextTick()
    expect(tickOf(p, i).attributes('aria-pressed')).toBe('false')
  })

  // Review of phase 7.4: only With proctor on an operation meets a proctor's row, never its report or the proctor's name
  const PROCTOR = ['obluctor', 'dracoPrimus', 'art3'].flatMap((k) => BY[k].req.flatMap((x, i) => (x.proctor ? [[k, i, x.proctor]] : [])))
  describe.each(PROCTOR)('the proctor of %s #%i, %s', (k, i, enemy) => {
    const op = MISSIONS.findIndex(([n]) => FOE[n] === enemy)
    const begun = (more) => ({ [k]: { m: { [op]: true }, rl: { [i]: 'discord.com/channels/9' }, ...more } })
    const paste = async (w, value) => {
      await w.find(`[data-at="rl-${i}"] .dk-rl-btn`).trigger('click')
      const input = w.find(`[data-at="rl-${i}"] input`)
      input.element.value = value
      await input.trigger('change')
    }
    // the card, its count and progress, the next step and the application give one answer
    const says = async (w, on, { mark = on, count = +on } = {}) => {
      await w.vm.$nextTick()
      const { rules, engine } = docket
      expect([rules.autoOn(BY[k], i), rules.rOn(BY[k], i)]).toEqual([mark, on])
      expect([rules.rCnt(BY[k]), tickOf(w, i).attributes('aria-pressed')]).toEqual([count, String(on)])
      expect(engine.app(BY[k]).includes('With proctor')).toBe(mark)
    }

    it('keeps a completed report without a tick, and waits for the mark', async () => {
      start(begun())
      const w = card(k, true)
      const before = docket.rules.prog(BY[k])
      expect(nextStep(BY[k], docket).at).toBe('rl-' + i)
      await paste(w, 'https://') // typed on, and still no whole link
      await paste(w, LINK)
      expect(docket.record).toEqual({ [k]: { m: { [op]: true }, rl: { [i]: LINK } } })
      await says(w, false)
      expect(docket.rules.prog(BY[k])).toBe(before)
      expect(nextStep(BY[k], docket)).toMatchObject({ at: 'pr-' + op, text: 'Mark With proctor: ' + MISSIONS[op][0] })
      await w.find(`[data-at="pr-${op}"]`).trigger('click')
      await says(w, true)
      expect(docket.rules.prog(BY[k])).toBeGreaterThan(before)
      await w.find(`[data-at="pr-${op}"]`).trigger('click')
      await says(w, false)
      expect(nextStep(BY[k], docket).at).toBe('pr-' + op)
      expect([docket.record[k].rl, docket.record[k].r]).toEqual([{ [i]: LINK }, undefined])
      await paste(w, LINK + '9') // still to be edited
      expect([docket.record[k].rl, docket.record[k].r]).toEqual([{ [i]: LINK + '9' }, undefined])
    })

    it('takes a completed report back with Undo, and leaves an unfinished one to go on with', async () => {
      start(begun())
      const w = card(k, true)
      await paste(w, LINK)
      expect(docket.undo).toHaveLength(1)
      docket.undoLast()
      expect(docket.record).toEqual(begun())
      await w.vm.$nextTick()
      await paste(w, 'https://')
      expect(docket.record[k]).toEqual({ m: { [op]: true }, rl: { [i]: 'https://' } })
      await says(w, false)
    })

    it('is not met by the name of the proctor', async () => {
      start({ [k]: { m: { [op]: true } } })
      const w = card(k, true)
      const field = w.findAllComponents({ name: 'DocketTeam' }).find((t) => t.props('label') === `${docket.engine.plain(BY[k].req[i].t)}: the proctor`)
      field.vm.$emit('change', 'Test Brother Two')
      expect(docket.record[k]).toEqual({ m: { [op]: true }, rn: { [i]: 'Test Brother Two' } })
      await says(w, false)
    })

    it('leaves an older tick by hand until the member takes it back', async () => {
      start(begun({ r: { [i]: true } }))
      const w = card(k, true)
      await paste(w, LINK)
      expect(docket.record[k]).toEqual({ m: { [op]: true }, rl: { [i]: LINK }, r: { [i]: true } })
      await says(w, true, { mark: false })
      await tickOf(w, i).trigger('click')
      expect(docket.record[k]).toEqual({ m: { [op]: true }, rl: { [i]: LINK }, r: {} })
      await says(w, false)
      await tickOf(w, i).trigger('click') // locked again
      expect(docket.record[k].r).toEqual({})
      expect(nextStep(BY[k], docket).at).toBe('pr-' + op)
      docket.undoLast()
      await says(w, true, { mark: false })
    })
  })

  // user, 2026-12-18 and 19: a row the rules meet takes no report, and no tick by hand, also while nothing meets it
  it('takes no report on it, and no tick by hand while nothing meets it', async () => {
    start({ xenosbane: { n: 1 } })
    const w = card('art7', true)
    expect(w.find('[data-at="rl-0"]').exists()).toBe(false)
    docket.edit('xenosbane', (x) => delete x.n)
    await w.vm.$nextTick()
    expect([docket.rules.rOn(BY.art7, 0), w.find('[data-at="rl-0"]').exists(), nextStep(BY.art7, docket).at]).toEqual([false, false, expect.stringMatching(/^r-/)])
    const undo = docket.undo.length
    await w.find('[data-at="r-0"]').trigger('click')
    expect([docket.record.art7, docket.undo.length]).toEqual([undefined, undo])
  })
})

// Review of phase 8.1: a report field an import filled with spaces shows the granted post, as an empty one does.
describe('the granted post on a row', () => {
  const PROOF = 'https://example.org/proof'
  const shown = (k, i, by, rl, post = PROOF) => {
    docket.record = { [by]: { on: true, n: 2, post, cl_n: { 1: post } }, [k]: { ...(rl !== undefined && { rl: { [i]: rl } }) } }
    const before = JSON.stringify(docket.record)
    const row = card(k, true).find(`[data-at="r-${i}"]`).element.closest('.dk-row')
    expect([JSON.stringify(docket.record), docket.undo]).toEqual([before, []])
    return [row.textContent.replace(/\s+/g, ' ').trim(), [...row.querySelectorAll('a[target]')].map((a) => a.getAttribute('href'))]
  }
  // masterArms #0 and art7 #1 (the second tour) are automatic: they take no report (user, 2026-12-18), one from before changes nothing
  it.each([['masterArms', 0, 'sgtArms'], ['art7', 1, 'xenosbane']])('shows the granted post on %s row %i, whatever was typed there before', (k, i, by) => {
    const none = shown(k, i, by)
    expect(none[1]).toEqual([PROOF])
    for (const rl of ['', '   ', LINK, 'pending']) expect(shown(k, i, by, rl)).toEqual(none)
    for (const bad of ['pending', '   ']) expect([shown(k, i, by, LINK, bad), shown(k, i, by, LINK, bad)[1]]).toEqual([shown(k, i, by, '', bad), []])
    expect(putDocketRecord).not.toHaveBeenCalled()
  })
  it('counts spaces from before a row asked for several reports as no field in use', () => {
    const i = BY.rkBattleBrother.req.findIndex((x) => x.links)
    const fields = (rl) => {
      docket.record = { rkBattleBrother: { rl: { [i]: rl } } }
      return card('rkBattleBrother', true).findAll(`[data-at^="ll-${i}-"]`).length
    }
    expect([fields(''), fields('   '), fields('pending')]).toEqual([1, 1, 2])
  })
})

// Phase 8.2. A row that names one accolade is met by the Totalum it is part of too: [card, row, the accolade, the Totalum, another
// accolade of that kind, the other Totalum]
const LATIN = CLASSES.map(([, l]) => l)
const after = (i) => LATIN[(i + 1) % LATIN.length]
const PARTS = [
  ...LATIN.map((l, i) => ['per' + l, 0, 'pro' + l, 'proTotalum', 'pro' + after(i), 'perTotalum']),
  ...LATIN.map((l, i) => ['dom' + l, 1, 'per' + l, 'perTotalum', 'per' + after(i), 'proTotalum']),
  ['art2', 0, 'domMinister', 'domTotalum', 'domLegionarii', 'perTotalum'],
  // a row of several parts in the old design (Servant of the Omnissiah's is in the shell since 2026-12-25: DetailReqs draws it)
  ['crux', 16, null, 'proTotalum', 'proLegionarii', 'perTotalum'],
]
const held = (...ks) => Object.fromEntries(ks.filter(Boolean).map((x) => [x, { on: true }]))
// a row the card draws as a tick, or the Requirements panel as a line (a curated card: the Dominus, 2026-12-27)
const pressed = (el) => el.attributes('aria-pressed') ?? String(el.find('.dt-orb').classes().includes('is-done'))
const reasonOf = (el) => el.attributes('title') ?? el.find('.dt-src').text()
const LINE = '.dk-row, .dt-line'
describe.each(PARTS)('%s #%i, met by %s or %s', (k, i, part, total, other, wrong) => {
  const parts = part ? [part] : PRO.slice(0, 5)
  const start = (record) => {
    vi.clearAllMocks()
    putDocketRecord.mockResolvedValue({ version: 2 })
    docket.record = structuredClone(record)
    docket.base = JSON.stringify(docket.record)
  }
  // the card's tick, its count and the application say the same
  const says = (record) => {
    start(record)
    const { rules, engine } = docket
    const on = rules.rOn(BY[k], i)
    const w = card(k, true)
    expect(pressed(w.find(`[data-at="r-${i}"]`))).toBe(String(on))
    expect(engine.gotOf(BY[k], i).length > 0 && on).toBe(on)
    expect(JSON.stringify(docket.record)).toBe(JSON.stringify(record)) // nothing marked earned, nothing written
    return on
  }
  const count = () => docket.rules.rCnt(BY[k])

  it('needs the accolade it names or that Totalum, no other, and counts once', () => {
    expect([says({}), count()]).toEqual([false, 0])
    expect(says(held(other))).toBe(false)
    expect(says(held(wrong))).toBe(false)
    expect(says(held(...parts))).toBe(true)
    const [one, pct] = [count(), docket.rules.prog(BY[k])]
    expect(says(held(...parts, total))).toBe(true)
    if (k !== 'art2') expect([count(), docket.rules.prog(BY[k])]).toEqual([one, pct]) // art2: the Totalum meets its other row too
    expect(says(held(total))).toBe(true)
    expect(docket.rules.status(BY[k])).toBe('open') // met, but not begun by the member
    expect(docket.rules.done(BY[parts[0]])).toBe(false)
  })

  it('goes with the Totalum, stays with the accolade, and keeps what the member entered', () => {
    const own = { r: { [i]: true }, rl: { [i]: LINK }, team: 'Test Brother Two', on: true, date: '2026-01-01' }
    start({ ...held(...parts, total), [k]: { pin: true } })
    docket.edit(total, (x) => delete x.on)
    expect(docket.rules.rOn(BY[k], i)).toBe(true)
    for (const x of parts) docket.edit(x, (y) => delete y.on)
    expect(docket.rules.rOn(BY[k], i)).toBe(false)
    start({ ...held(total), [k]: own })
    docket.edit(total, (x) => delete x.on)
    expect([docket.record[k], docket.rules.done(BY[k]), docket.rules.rOn(BY[k], i)]).toEqual([own, true, true])
  })

  it('takes no tick by hand from the Totalum on, only an older one back', async () => {
    const record = { ...held(total), [k]: {} }
    start(record)
    let w = card(k, true)
    const tick = () => w.find(`[data-at="r-${i}"]`)
    await tick().trigger('click')
    expect([docket.record, docket.undo.length, reasonOf(tick())]).toEqual([record, 0, 'Ticked by your earned accolade'])
    await docket.flush()
    expect(putDocketRecord).not.toHaveBeenCalled()
    start({ ...held(total), [k]: { r: { [i]: true }, rl: { [i]: LINK } } })
    w = card(k, true)
    // the Requirements panel of a curated card (the Dominus) has no tick to press: an older tick stays there (no data from before exists)
    if (tick().attributes('aria-pressed') === undefined) return
    await tick().trigger('click')
    expect(docket.record[k].rl).toEqual({ [i]: LINK })
    expect(docket.record[k].r?.[i]).toBeFalsy()
    expect(docket.rules.rOn(BY[k], i)).toBe(true)
  })

  it('shows the Totalum as the proof, with its granted post, on the card and in the application', () => {
    const PROOF = 'https://example.org/proof'
    const shown = (post, own = {}) => {
      start({ [total]: { on: true, post }, [k]: own })
      const row = card(k, true).find(`[data-at="r-${i}"]`).element.closest(LINE)
      return [docket.engine.app(BY[k]), row.textContent, [...row.querySelectorAll('a[target]')].map((x) => x.getAttribute('href'))]
    }
    const [app, row, links] = shown(PROOF)
    expect(app.split(`[**${BY[total].n}**](${PROOF})`)).toHaveLength(2) // named once, with its link
    for (const x of parts) expect(app).not.toContain(`**${BY[x].n}**`) // and no accolade the member does not hold
    expect([row.includes(BY[total].n), links]).toEqual([true, [PROOF]])
    expect(shown(PROOF, { rl: { [i]: '   ' } })).toEqual([app, row, links])
    for (const bad of [undefined, 'pending']) {
      const [text, , none] = shown(bad)
      expect([text.includes(`**${BY[total].n}**`), text.includes(PROOF), text.includes('pending'), none]).toEqual([true, false, false, []])
    }
    expect(missingLinks(BY[k], docket)).toEqual([]) // the post is missing on the Totalum, not here
  })

  it('leads to the accolade it names, or to the Totalum where it names several', () => {
    start({})
    const w = card(k, true)
    const row = w.findAll(LINE).find((r) => r.attributes('data-at') === `r-${i}` || r.find(`[data-at="r-${i}"]`).exists())
    expect(goes(row)).toEqual([BY[part || total].n])
  })
})

// Review of phase 8.2, and the user's decision of 2026-12-18: what such a row shows for its proof, on the card and in the application:
// the Totalum's granted post, else those of the accolades that meet the row without it, else the name alone. A row the rules meet
// takes no report: one stored from before is neither shown nor posted.
describe.each(PARTS)('the proof of %s #%i', (k, i, part, total) => {
  const parts = part ? [part] : PRO.slice(0, 5)
  const T = 'https://example.org/totalum'
  const at = (x) => 'https://example.org/' + x
  const posted = Object.fromEntries(parts.map((x) => [x, { on: true, post: at(x) }]))
  const withTotal = (post) => ({ [total]: { on: true, ...(post !== undefined && { post }) } })
  const start = (record) => {
    vi.clearAllMocks()
    putDocketRecord.mockResolvedValue({ version: 2 })
    docket.record = structuredClone(record)
    docket.base = JSON.stringify(docket.record)
    docket.undo = []
  }
  const app = () => docket.engine.app(BY[k])
  const named = (x, post) => (post ? `[**${BY[x].n}**](${post})` : `**${BY[x].n}**`)
  const rowOf = (w) => own(w, `[data-at="r-${i}"]`).element.closest(LINE)
  const linksOf = (w) => [...rowOf(w).querySelectorAll('a[target]')].map((x) => x.getAttribute('href'))
  // every way the row can stand: not met, by its accolades, by the Totalum without, with a broken and with its granted post
  const STANDS = { none: {}, parts: held(...parts), posted, total: withTotal(), broken: withTotal('pending'), linked: withTotal(T), both: { ...posted, ...withTotal(T) } }

  it.each(Object.keys(STANDS))('takes no report of the member’s own: one from before is neither shown nor posted (%s)', (name) => {
    start({ ...STANDS[name], [k]: { r: { [i]: true } } })
    const before = [docket.rules.rCnt(BY[k]), docket.rules.prog(BY[k]), app(), linksOf(card(k, true)), nextStep(BY[k], docket)]
    for (const rl of [LINK, 'pending', '', '   ']) {
      start({ ...STANDS[name], [k]: { r: { [i]: true }, rl: { [i]: rl } } })
      const w = card(k, true)
      expect([docket.rules.rCnt(BY[k]), docket.rules.prog(BY[k]), app(), linksOf(w), nextStep(BY[k], docket)]).toEqual(before)
      expect([w.find(`[data-at="rl-${i}"]`).exists(), missingLinks(BY[k], docket)]).toEqual([false, []])
    }
  })

  it('keeps the granted posts of its accolades when the Totalum comes without one', () => {
    start(posted)
    const [text, links] = [app(), linksOf(card(k, true))]
    for (const x of parts) expect(text).toContain(named(x, at(x)))
    for (const post of [undefined, '', '   ', 'pending', 'https://']) {
      start({ ...posted, ...withTotal(post) })
      for (const x of parts) expect(app()).toContain(named(x, at(x)))
      if (k !== 'art2') expect(app()).toBe(text) // art2: its other row names the Totalum
      expect(linksOf(card(k, true))).toEqual(links)
    }
    start({ ...posted, ...withTotal(T) })
    expect([app().includes(named(total, T)), linksOf(card(k, true))]).toEqual([true, [T]])
    for (const x of parts) expect(app()).not.toContain(named(x, at(x)))
    start({ ...held(...parts), ...withTotal() })
    expect(app()).toContain(named(total))
    expect(app().split('\n').filter((l) => l.startsWith('>') && l.includes(']('))).toEqual([]) // nothing to link, so no link
    docket.edit(total, (x) => delete x.on)
    for (const x of parts) expect(app()).toContain(named(x))
    expect(docket.rules.rOn(BY[k], i)).toBe(true)
  })

  it('reads without changing anything', async () => {
    const record = { ...posted, ...withTotal('pending'), [k]: { r: { [i]: true }, rl: { [i]: 'pending' } } }
    start(record)
    card(k, true)
    app()
    nextStep(BY[k], docket)
    expect([docket.record, docket.undo, docket.save]).toEqual([record, [], 'saved'])
    await docket.flush()
    expect(putDocketRecord).not.toHaveBeenCalled()
  })
})

it('names the classes of Servant of the Omnissiah only where they are five, and each of them', () => {
  const lines = (record) => {
    docket.record = record
    return docket.engine.app(BY.armOmni).split('\n').filter((l) => l.includes('**Promethean')).map((l) => /\*\*(.*)\*\*/.exec(l)[1])
  }
  const some = (n, linked) => Object.fromEntries(PRO.slice(0, n).map((x, j) => [x, { on: true, ...(j < linked && { post: LINK }) }]))
  const total = { proTotalum: { on: true } }
  expect(lines({ ...some(4, 4), ...total })).toEqual(['Promethean Totalum']) // four do not meet the row
  expect(lines({ ...some(5, 1), ...total })).toEqual(PRO.slice(0, 5).map((x) => BY[x].n))
  expect(lines({ ...some(7, 7), ...total })).toEqual(PRO.map((x) => BY[x].n))
  expect(lines({ ...some(5, 0), ...total })).toEqual(['Promethean Totalum'])
})

it('keeps both rows of The Eye of Vulkan apart: the posts of their accolades, and no report of the member’s own', () => {
  const T = 'https://example.org/totalum'
  const own = { 0: LINK + '0', 1: LINK + '1' }
  const five = BY.art2.req[1].a.slice(0, 5)
  const says = (record) => {
    docket.record = record
    const list = docket.engine.app(BY.art2).split('\n').filter((l) => l.startsWith('> - '))
    expect([docket.rules.rOn(BY.art2, 0), docket.rules.rOn(BY.art2, 1)]).toEqual([true, true])
    return list.map((l) => l.replace(/^> - (:\w+: )?/, ''))
  }
  const total = (post) => ({ domTotalum: { on: true, ...(post && { post }) } })
  // a report stored on either from before changes nothing (user, 2026-12-18)
  for (const rl of [{ 0: own[0] }, { 1: own[1] }, own, { 0: 'pending', 1: 'pending' }]) expect(says({ ...total(T), art2: { rl } })).toEqual([`[**Dominus Totalum**](${T})`])
  const linked = Object.fromEntries(['domMinister', ...five].map((x) => [x, { on: true, post: T + x }]))
  expect(says({ ...linked, ...total() })).toEqual(['domMinister', ...five].map((x) => `[**${BY[x].n}**](${T + x})`))
  expect(says({ domMinister: linked.domMinister, ...total() })).toEqual([`[**Dominus Minister**](${T}domMinister)`, '**Dominus Totalum**'])
})

it('asks for five classes or the Promethean Totalum on Servant of the Omnissiah, and for no Peritus', () => {
  const met = (...ks) => {
    docket.record = held(...ks)
    return [docket.rules.rOn(BY.armOmni, 1), docket.rules.rCnt(BY.armOmni)]
  }
  expect([4, 5, 7].map((n) => met(...PRO.slice(0, n)))).toEqual([[false, 0], [true, 1], [true, 1]])
  expect(met('proTotalum')).toEqual([true, 1])
  expect(met('proTotalum', ...PRO)).toEqual([true, 1])
  expect(met(...LATIN.map((l) => 'per' + l), 'perTotalum')).toEqual([false, 0])
  docket.record = held('proTotalum', ...PRO.slice(0, 4))
  docket.edit('proTotalum', (x) => delete x.on)
  expect(docket.rules.rOn(BY.armOmni, 1)).toBe(false) // four stay four
})

it('names the Dominus Totalum once for both rows of The Eye of Vulkan, whose list does not say which row a line is for', () => {
  const lines = (...ks) => {
    docket.record = held(...ks)
    return docket.engine.app(BY.art2).match(/\*\*Dominus \w+\*\*/g)
  }
  expect(lines('domTotalum')).toEqual(['**Dominus Totalum**'])
  expect(docket.rules.rCnt(BY.art2)).toBe(2) // two requirements, each met
  expect(lines('domTotalum', 'domMinister', 'domLegionarii')).toEqual(['**Dominus Totalum**'])
  const five = BY.art2.req[1].a.slice(0, 5)
  expect(lines('domMinister', ...five)).toEqual(['domMinister', ...five].map((k) => `**${BY[k].n}**`))
  expect(lines(...BY.art2.req[1].a) ?? []).not.toContain('**Dominus Minister**')
  expect(docket.rules.rOn(BY.art2, 0)).toBe(false) // the class accolades are no Minister
})

it('completes no operation and starts no card by a Totalum, and asks for the next thing to do', () => {
  docket.record = { ...held('proTotalum', 'perTotalum', 'domTotalum'), perSignifer: { pin: true }, domSignifer: { pin: true }, numquam: { pin: true } }
  for (const k of ['perSignifer', 'domSignifer']) expect(docket.rules.status(BY[k])).toBe('open')
  expect(nextStep(BY.domSignifer, docket)).toMatchObject({ rank: 2, op: 0, at: 'l-0' }) // its report: the new design
  expect(nextStep(BY.perSignifer, docket)).toMatchObject({ rank: 2, at: 'r-2' }) // no operations of its own (2026-12-28): its siege row
  const tracked = mount(DocketOverview).findAll('.ov-panel').find((x) => x.find('h3').text().startsWith('Tracked'))
  expect(tracked.find('.ov-plan-head').text()).toContain('Inferno')
  expect(ALL.filter((a) => docket.rules.status(a) === 'prog')).toEqual([])
})

// Phase 9.1: the report field closes under the focus, which went to the top of the page with it.
describe('the focus on a report link', () => {
  const PROCTOR = { dracoPrimus: { rl: { 1: LINK } } } // the row shows a report it has, and offers none
  const start = async (record, k, at) => {
    docket.record = JSON.parse(JSON.stringify(record))
    const w = mount(DocketCard, { props: { item: BY[k], open: true }, global: { stubs: { RouterLink: true } }, attachTo: document.body })
    await w.find(`[data-at="${at}"] .dk-rl-btn`).trigger('click')
    const input = w.find(`[data-at="${at}"] input`)
    expect(document.activeElement).toBe(input.element)
    return [w, input]
  }
  // As a browser does it: a field left with another text than it had sends its change. Not the case here by itself (jsdom).
  const type = (input, text) => {
    const had = input.element.value
    input.element.value = text
    input.element.addEventListener('blur', () => input.element.value !== had && input.trigger('change'), { once: true })
  }
  const focused = () => [document.activeElement.closest('.dk-row')?.querySelector('.dk-tick').dataset.at, document.activeElement.textContent.trim()]
  const key = (k) => (input) => input.trigger('keydown', { key: k })
  const WAYS = [['Enter', key('Enter')], ['Tab', key('Tab')]]

  describe.each(WAYS)('%s', (_, leave) => {
    it.each([
      ['a whole link', { irae: {} }, 'irae', 'l-4', LINK, 'm-4', 'Edit'],
      ['an unfinished text', { irae: {} }, 'irae', 'l-4', 'pending', 'm-4', 'Continue report'],
      ['a report taken out', { irae: { m: { 4: true }, l: { 4: LINK } } }, 'irae', 'l-4', '', 'm-4', '+ Report link'],
    ])('leaves it on the row after %s, with one Undo', async (_, record, k, at, text, row, says) => {
      const [w, input] = await start(record, k, at)
      type(input, text)
      await leave(input)
      await w.vm.$nextTick()
      expect(focused()).toEqual([row, says])
      expect(w.find(`[data-at="${at}"] input`).exists()).toBe(false)
      expect(docket.undo).toHaveLength(1)
    })
    // a row the rules meet takes no report at all (user, 2026-12-18): a proctor's row is where a report field still goes away
    it.each([['of a proctor', PROCTOR, 'dracoPrimus', 'rl-1', 'r-1']])(
      'leaves it on the tick where the last report takes its field along: %s',
      async (_, record, k, at, row) => {
        const [w, input] = await start(record, k, at)
        type(input, '')
        await leave(input)
        await w.vm.$nextTick()
        expect(w.find(`[data-at="${at}"]`).exists()).toBe(false)
        expect(document.activeElement.dataset.at).toBe(row)
      },
    )
  })

  it.each([['Enter', true], ['Escape', true], ['Tab', false], ['Shift+Tab', false]])('%s with nothing typed closes the field: %s', async (k, closes) => {
    const [w, input] = await start({ irae: { l: { 4: LINK } } }, 'irae', 'l-4')
    const before = JSON.stringify(docket.record)
    const e = new KeyboardEvent('keydown', { key: k.replace('Shift+', ''), shiftKey: k.startsWith('Shift'), bubbles: true, cancelable: true })
    input.element.dispatchEvent(e)
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    expect(w.find('[data-at="l-4"] input').exists()).toBe(!closes)
    if (closes) expect(focused()).toEqual(['m-4', 'Edit'])
    else expect(e.defaultPrevented).toBe(false) // Tab goes its way
    expect([JSON.stringify(docket.record), docket.undo.length]).toEqual([before, 0])
  })

  // Codex review of phase 9 (decided 2026-12-14): Escape gives up what was typed, and what was saved stays
  it.each([
    ['a report taken out', { irae: { m: { 4: true }, l: { 4: LINK } } }, 'irae', 'l-4', '', 'm-4', 'Edit'],
    ['a report made unfinished', { irae: { m: { 4: true }, l: { 4: LINK } } }, 'irae', 'l-4', 'pending', 'm-4', 'Edit'],
    ['a new report', { irae: {} }, 'irae', 'l-4', LINK, 'm-4', '+ Report link'],
    ['an unfinished report, finished', { irae: { l: { 4: 'pending' } } }, 'irae', 'l-4', LINK, 'm-4', 'Continue report'],
    ['an unfinished report, taken out', { irae: { l: { 4: 'pending' } } }, 'irae', 'l-4', '', 'm-4', 'Continue report'],
    ['spaces an import brought', { irae: { l: { 4: '  ' } } }, 'irae', 'l-4', LINK, 'm-4', '+ Report link'],
    ['a report of a proctor, taken out', PROCTOR, 'dracoPrimus', 'rl-1', '', 'r-1', 'Edit'],
  ])('gives up with Escape, and stays on the row: %s', async (_, record, k, at, text, row, says) => {
    vi.clearAllMocks()
    docket.base = JSON.stringify(record)
    const [w, input] = await start(record, k, at)
    type(input, text)
    await input.trigger('keydown', { key: 'Escape' })
    await w.vm.$nextTick()
    expect(focused()).toEqual([row, says])
    expect(w.find(`[data-at="${at}"] input`).exists()).toBe(false)
    expect([docket.record, docket.undo.length, docket.save]).toEqual([record, 0, 'saved'])
    await docket.flush()
    expect(putDocketRecord).not.toHaveBeenCalled()
    // opened again it holds what is saved, not what was given up
    await w.find(`[data-at="${at}"] .dk-rl-btn`).trigger('click')
    const { l, rl } = record[k]
    expect(w.find(`[data-at="${at}"] input`).element.value).toBe((l || rl || {})[at.split('-')[1]] ?? '')
  })

  it('leaves Shift+Tab alone also with something typed', async () => {
    const [w, input] = await start({ irae: {} }, 'irae', 'l-4')
    type(input, LINK)
    const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
    input.element.dispatchEvent(e)
    expect([e.defaultPrevented, w.find('[data-at="l-4"] input').exists(), docket.undo.length]).toEqual([false, true, 0])
  })

  it('stays on the row with Done, and goes where a click elsewhere puts it', async () => {
    const [w] = await start({ irae: {} }, 'irae', 'l-4')
    await w.find('[data-at="l-4"] .dk-rl-btn').trigger('click')
    await w.vm.$nextTick()
    expect(focused()).toEqual(['m-4', '+ Report link'])
    await w.find('[data-at="l-4"] .dk-rl-btn').trigger('click')
    const input = w.find('[data-at="l-4"] input')
    type(input, LINK)
    const other = w.find('[data-at="m-2"]').element
    other.focus()
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    expect(w.find('[data-at="l-4"] .dk-rl-chip').exists()).toBe(true)
    expect(document.activeElement).toBe(other)
  })
})

// Phase 9.2: the reason stood only in the title, which no touch screen shows and no key opens. It stands behind the word
// Automatic now, a <details> of its own: to read it never presses the tick.
describe('why a requirement ticks itself', () => {
  const rowOf = (w, i) => own(w, `[data-at="r-${i}"]`).element.closest('.dk-row')
  const whyOf = (w, i) => rowOf(w, i).querySelector('details.dk-why')
  const set = (record) => {
    vi.clearAllMocks()
    docket.record = JSON.parse(JSON.stringify(record))
    docket.base = JSON.stringify(docket.record)
  }
  const quiet = async (record) => {
    expect([docket.record, docket.undo.length, docket.save]).toEqual([record, 0, 'saved'])
    await docket.flush()
    expect(putDocketRecord).not.toHaveBeenCalled()
  }
  it.each(SELF.filter(([, k, i]) => !inDetail(k, i) && !asReq(BY[k].req[i]).foe))('opens and closes on its row, and changes nothing: %s (%s #%i)', async (_, k, i, record, source, why) => {
    for (const r of [{}, { [i]: true }]) {
      const given = { ...record, [k]: { ...record[k], ...(r[i] && { r }) } }
      set(given)
      const w = card(k, true)
      const d = whyOf(w, i)
      const summary = d.querySelector('summary')
      expect([d.open, summary.textContent.trim(), rowOf(w, i).querySelectorAll('details.dk-why').length]).toEqual([false, 'Automatic', 1])
      expect(summary.getAttribute('aria-label')).toBe(`${docket.engine.plain(BY[k].req[i].t)}: Automatic, why`)
      expect(w.find(`[data-at="r-${i}"]`).element.contains(d)).toBe(false) // beside the tick, not in it
      expect(d.textContent).toContain(why)
      expect(d.textContent.includes('click the box')).toBe(!!r[i])
      summary.click()
      await w.vm.$nextTick()
      expect(d.open).toBe(true)
      summary.click()
      expect(d.open).toBe(false)
      await quiet(given)
    }
  })

  it('stands only where the rules tick a row, or will', () => {
    set({ ultrix: { on: true } })
    const w = card('crux', true)
    // met, or one the rules alone will tick (user, 2026-12-19)
    const self = (x) => autoRow(asReq(x)) || ['foe', 'mb', 'proctor', 'rows', 'crew'].some((f) => asReq(x)[f])
    BY.crux.req.forEach((x, i) => expect([i, !!whyOf(w, i)]).toEqual([i, docket.rules.autoOn(BY.crux, i) || self(x)]))
    const p = card('dracoPrimus', true)
    expect(whyOf(p, 1).textContent).toContain('Ticks itself: mark With proctor on an operation above')
    expect(whyOf(p, 1).closest('.dk-row').querySelector('.dk-tick').getAttribute('aria-disabled')).toBe('true')
  })

  it('names the rest behind "+3 more" itself, and changes nothing', async () => {
    const i = BY.crux.req.findIndex((x) => x.all === 'proTotalum' && x.n > 2)
    const given = Object.fromEntries(PRO.slice(0, 5).map((k) => [k, { on: true }]))
    set(given)
    const w = card('crux', true)
    const more = rowOf(w, i).querySelector('details.dk-more')
    const summary = more.querySelector('summary')
    expect([more.open, summary.textContent.trim()]).toEqual([false, '+3 more'])
    expect(summary.getAttribute('aria-label')).toContain('+3 more')
    summary.click()
    expect([more.open, whyOf(w, i).open]).toEqual([true, false])
    for (const k of PRO.slice(2, 5)) expect(more.textContent).toContain(BY[k].n)
    await quiet(given)
  })

  it('starts closed on another card in the same place', async () => {
    set({ proTotalum: { on: true } })
    const w = card('perPrincipii', true)
    whyOf(w, 0).querySelector('summary').click()
    await w.setProps({ item: BY.perSagittarii })
    expect([!!whyOf(w, 0), whyOf(w, 0).open]).toEqual([true, false])
  })
})

// Phase 9.3
describe('Continue report', () => {
  const says = (k, at, record) => {
    docket.record = JSON.parse(JSON.stringify(record))
    const before = JSON.stringify(docket.record)
    const box = card(k, true).find(`[data-at="${at}"]`)
    expect([JSON.stringify(docket.record), docket.undo.length]).toEqual([before, 0])
    return [box.find('.dk-rl-btn').text(), box.find('.dk-rl-btn').attributes('aria-label').split(': ').at(-1), box.findAll('a').length]
  }
  it.each([
    ['unfinished text', 'pending', 'Continue report', 'continue report', 0],
    ['half a link', 'https://', 'Continue report', 'continue report', 0],
    ['nothing', undefined, '+ Report link', 'add a report link', 0],
    ['spaces', '  \n ', '+ Report link', 'add a report link', 0],
    ['a whole link', LINK, 'Edit', 'change the report link', 1],
  ])('stands only for unfinished text: %s', (_, text, label, aria, links) => {
    expect(says('irae', 'l-2', { irae: { l: { 2: text } } })).toEqual([label, aria, links]) // an operation
    expect(says('perPrincipii', 'rl-2', { perPrincipii: { rl: { 2: text } } })).toEqual([label, aria, links]) // a requirement
  })
  // a row the rules meet takes no report (user, 2026-12-18): nothing to continue there, also with text from before
  it('stands nowhere the rules meet a row', () => {
    docket.record = { proTotalum: { on: true }, perPrincipii: { rl: { 0: 'pending' } } }
    expect(card('perPrincipii', true).find('[data-at="rl-0"]').exists()).toBe(false)
    docket.record = { xenosbane: { n: 2, cl_n: { 1: LINK } }, art7: { rl: { 1: 'pending' } } }
    expect(card('art7', true).find('[data-at="rl-1"]').exists()).toBe(false)
  })
})

it('names the ticked operations without a report, counts the reports, and sums the run up before it is saved', async () => {
  const at = (m) => MISSIONS.findIndex(([x]) => x === m)
  docket.record = { irae: { on: true, team: '@a, @b', m: { [at('Inferno')]: true, [at('Reliquary')]: true, [at('Obelisk')]: true }, l: { [at('Inferno')]: LINK } } }
  const w = card('irae', true)
  expect(w.find('.dk-ops-n').text()).toMatch(/3 \/ 13 completed\s*· 1 report$/)
  expect(w.find('.dk-attach').text()).toBe('Reliquary and Obelisk have no report link.')
  expect(w.find('.dk-attach').classes()).toContain('waits')
  await w.findAll('button').find((b) => b.text() === 'Save current run').trigger('click')
  expect(w.findAll('.dk-ask-sum dt, .dk-ask-sum dd').map((x) => x.text())).toEqual(['Operations', '3 / 13', 'Reports', '1', 'Team', '@a, @b'])
  // the link field says where the link comes from
  await w.find(`[data-at="l-${at('Reliquary')}"] button`).trigger('click')
  const input = w.find(`[data-at="l-${at('Reliquary')}"] input`)
  expect(w.find('#' + input.attributes('aria-describedby')).text()).toContain('Copy Message Link')
})

// user, 2026-12-23: the Apothecarion's heads draw one bar, Requirements, the operations counted in it, as Current run counts them
describe('the head of a card with hero', () => {
  it('sums operations and requirements into one bar', () => {
    docket.record = { apoCustis: { m: { 3: true } }, proTotalum: { on: true } }
    const w = card('apoCustis')
    expect(w.findAll('.dk-mt').map((x) => [x.find('.dk-mt-l').text(), x.find('.dk-mt-n').text()])).toEqual([['Requirements', '2 / 5']])
  })
})

// Codex review of the Apothecarion (2026-12-23), findings 2-4
describe('the Apothecarion detail views', () => {
  const u = (i) => 'https://discord.com/channels/900000000000000001/900000000000000002/' + (900000000000000100n + BigInt(i))
  const base = { rkApothecary: { on: true }, irae: { on: true }, proTotalum: { on: true } }
  const push = async (w, text) => {
    await w.findAll('button').find((b) => b.text() === text).trigger('click')
    await w.vm.$nextTick()
  }

  // 2: a full run of kills is no empty run; its reports go with it, and kills without a report are asked about first
  it('files Warp Harvester’s kill reports with the run', async () => {
    docket.me = {}
    const ll = { 3: Array(4).fill(u(1)), 4: Array(3).fill(u(2)), 5: Array(4).fill(u(3)) }
    docket.record = { ...base, apoWarp: { ll: JSON.parse(JSON.stringify(ll)) } }
    expect(nextStep(BY.apoWarp, docket).at).toBe('write')
    const w = card('apoWarp', true)
    expect(w.find('.dt-chip').text()).toBe('Ready to apply')
    await push(w, 'Save current run')
    expect(w.find('.dk-ask').exists()).toBe(false) // nothing missing, nothing empty
    expect([docket.record.apoWarp.runs.at(-1).ll, docket.record.apoWarp.ll]).toEqual([ll, undefined])
    expect(w.find('.dk-run-line').text()).toContain('11 kills')
    docket.undoLast()
    expect(docket.record.apoWarp.ll).toEqual(ll)
    // kills waiting for a report: asked first, then they go
    docket.edit('apoWarp', (x) => (x.wk = { 3: 2 }))
    await w.vm.$nextTick()
    await push(w, 'Save current run')
    expect(w.find('.dk-ask').text()).toContain('Fall of Atreus: 2 kills without a report')
    await push(w, 'Save anyway')
    expect([docket.record.apoWarp.wk, docket.record.apoWarp.runs.at(-1).ll]).toEqual([undefined, ll])
  })

  // 3: ready only where the Overview says so: an unfinished or emptied report is missing, whatever is ticked
  it.each([['apoCustis', 3], ['apoLitany', 4], ['apoSublata', 1]])('waits on %s for a whole report', async (k, first) => {
    docket.me = {}
    const ms = BY[k].ms
    docket.record = { ...base, [k]: { m: Object.fromEntries(ms.map((i) => [i, true])), l: Object.fromEntries(ms.map((i) => [i, u(i)])) } }
    const w = card(k, true)
    expect([nextStep(BY[k], docket).at, w.find('.dt-chip').text()]).toEqual(['write', 'Ready to apply'])
    for (const bad of ['pending', '']) {
      docket.edit(k, (x) => (x.l[first] = bad))
      await w.vm.$nextTick()
      expect([nextStep(BY[k], docket).at, w.find('.dt-chip').text()]).toEqual(['l-' + first, 'New run'])
      expect(w.findAll('.dt-target')[0].text()).toContain(bad ? 'Report link not finished' : 'No report yet')
    }
  })

  // Codex, second look: marking earned files the kills as run 1, so Save current run adds no second, empty run before them
  it('files Warp Harvester’s kills as the earning run', async () => {
    docket.me = {}
    const ll = { 3: Array(4).fill(u(1)), 4: Array(3).fill(u(2)), 5: Array(4).fill(u(3)) }
    docket.record = { ...base, apoWarp: { ll: JSON.parse(JSON.stringify(ll)) } }
    const w = card('apoWarp', true)
    const box = w.find('[data-at="earned"]')
    box.element.checked = true
    await box.trigger('change')
    expect(docket.record.apoWarp.runs.map((r) => r.ll)).toEqual([ll])
    expect(docket.record.apoWarp.ll).toBe(undefined)
  })

  // Codex, third look: one kill is no whole run, neither to mark earned nor as a later run (each counts once more)
  it('asks before Warp Harvester files a run short of kills', async () => {
    docket.me = {}
    docket.record = { ...base, apoWarp: { ll: { 3: [u(1)] } } }
    const w = card('apoWarp', true)
    const box = w.find('[data-at="earned"]')
    box.element.checked = true
    await box.trigger('change')
    await w.vm.$nextTick()
    expect(w.find('.dk-ask').text()).toContain('Fall of Atreus')
    expect(docket.record.apoWarp.on).toBe(undefined)
    await push(w, 'Go back')
    docket.edit('apoWarp', (x) => ((x.on = true), (x.date = '2026-12-01'), (x.runs = [{ id: 'r1', t: '', d: '2026-12-01', u: '', m: {}, l: {} }])))
    await w.vm.$nextTick()
    await push(w, 'Save current run')
    expect(w.find('.dk-ask').text()).toContain('Fall of Atreus')
    expect(docket.record.apoWarp.runs.length).toBe(1)
  })

  // Codex, fourth look: a later run asks for the enemies' quotas too (six Tyranid from two devices are no run of Enduring Shield)
  it('asks before Enduring Shield Vigil files a later run short of an enemy', async () => {
    docket.me = {}
    const tyranid = [0, 1, 5, 6, 8, 10]
    const run = { id: 'r1', t: 'Brother A', d: '2026-12-01', u: '', m: {}, l: {} }
    docket.record = { recShield: { on: true, date: '2026-12-01', runs: [run], team: 'Brother A', m: Object.fromEntries(tyranid.map((i) => [i, true])), l: Object.fromEntries(tyranid.map((i) => [i, u(i)])) } }
    const w = card('recShield', true)
    await push(w, 'Save current run')
    expect(w.find('.dk-ask').text()).toContain('Chaos operations')
    expect(docket.record.recShield.runs.length).toBe(1)
  })

  // Codex, fourth look: a run whose kills the server holds as null (no backup checked it) still shows, with none counted
  it('shows a Warp Harvester run whose kills are stored as null', () => {
    docket.record = { apoWarp: { on: true, date: '2026-12-01', runs: [{ id: 'r1', t: '', d: '2026-12-01', u: '', m: {}, l: {}, ll: { 3: null } }] } }
    const w = card('apoWarp', true)
    expect(w.find('.dk-run-line').text()).toContain('0 kills')
  })

  // Codex, second look: a kill report not finished is asked about, and Go back leads into it, never filed as "0 kills"
  it('asks about Warp Harvester’s unfinished kill report before the run', async () => {
    docket.record = { ...base, apoWarp: { on: true, date: '2026-12-01', ll: { 3: ['pending', 'pending'] } } }
    const w = card('apoWarp', true)
    document.body.append(w.element)
    await push(w, 'Save current run')
    expect(w.find('.dk-ask').text()).toContain('Fall of Atreus, operation 1: report link not finished')
    await push(w, 'Go back')
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    expect([docket.record.apoWarp.runs, document.activeElement]).toEqual([undefined, w.find('input[data-at="ll-3-0"]').element])
  })

  it('counts Warp Harvester’s kills waiting for a report as missing reports', () => {
    docket.record = { apoWarp: { wk: { 3: 4 } } }
    const w = card('apoWarp', true)
    expect(w.findAll('.dt-pane-foot p')[0].text()).toBe('4 kill reports missing.')
  })

  // 4: Go back leads into the unfinished report in its row (nothing folded there since 2026-12-24), and the field closes back onto its own button
  it.each([['apoCustis', 3], ['apoLitany', 4], ['apoSublata', 1]])('leads back into %s’s unfinished report', async (k, first) => {
    docket.record = { ...base, [k]: { l: { [first]: 'pending' } } }
    const w = card(k, true)
    document.body.append(w.element)
    await push(w, 'Save current run')
    await push(w, 'Go back')
    await w.vm.$nextTick()
    await w.vm.$nextTick()
    const field = w.find(`[data-at="l-${first}"] input`)
    expect([w.find('.dt-pane').exists(), document.activeElement === field.element]).toEqual([false, true])
    await w.find(`[data-at="l-${first}"] .dk-rl-btn`).trigger('click') // Done
    await w.vm.$nextTick()
    expect(document.activeElement).toBe(w.find(`[data-at="l-${first}"] button`).element)
  })
})

// the Legion's contest rules stand under the Stage 1 and Stage 2 headings of Gameplay Requirements (Codex 23; user, 2026-12-28),
// under Legion-wide only, and nothing the rows say already
it("writes the Legion's contest rules under the stage headings of Gameplay Requirements", async () => {
  for (const k of ['rkCompanyChampion', 'rkCompanyAncient']) {
    docket.record = {}
    const w = card(k, true)
    const game = w.findAll('.dk-checks').find((p) => p.find('.dk-run-title').text().startsWith('Gameplay Requirements'))
    const lines = game.findAll('.dk-blk-lines').map((l) => l.text())
    expect(lines, k).toHaveLength(2)
    expect(lines[0]).toMatch(/Proctor:[\s\S]*Time Bonus:/)
    expect(lines[0]).not.toContain('Objectives:')
    for (const t of ['three rounds', 'Class Abilities:', 'Carry-over:', 'Sudden Death:']) expect(lines[1], k).toContain(t)
    expect(w.text()).not.toContain('Contest Rules')
    docket.record = { _me: { co: 'co5' } }
    expect(card(k, true).text()).not.toContain('Sudden Death')
  }
  docket.record = {}
  expect(card('rkCompanyAncient', true).text()).toContain('Las Fusil') // the class weapons, which its rows do not name
})

// the contest and the trials of Company Champion and Ancient stand under Gameplay Requirements on the card (user, 2026-12-28)
it("puts the titles' contest and trials under Gameplay Requirements, and the rest under Requirements", async () => {
  const panel = (w, t) => w.findAll('.dk-checks').find((p) => p.find('.dk-run-title').text().startsWith(t))
  const has = (p, i) => !!p && p.find(`[data-at="r-${i}"]`).exists()
  for (const k of ['rkCompanyChampion', 'rkCompanyAncient']) {
    docket.record = { _me: { co: 'co1' } }
    const w = card(k, true)
    expect([17, 18, 19, 20, 21, 22].every((i) => has(panel(w, 'Gameplay Requirements'), i)), k).toBe(true)
    expect([13, 14, 15, 16].every((i) => has(panel(w, 'Requirements'), i) && !has(panel(w, 'Gameplay Requirements'), i)), k).toBe(true)
    await w.find('[data-co-tab="0"]').trigger('click')
    expect([6, 7, 8, 9, 10, 11, 12].every((i) => has(panel(w, 'Gameplay Requirements'), i)), k).toBe(true)
    expect([0, 1, 2, 3, 4].every((i) => has(panel(w, 'Requirements'), i)) && !has(panel(w, 'Requirements'), 5), k).toBe(true) // row 5 is gone
    await w.find('[data-co-tab="5"]').trigger('click')
    expect(panel(w, 'Gameplay Requirements'), k).toBeUndefined()
  }
})

it("links no Captain in the titles' contest rules: it is the company's own", () => {
  docket.record = {}
  for (const k of ['rkCompanyChampion', 'rkCompanyAncient'])
    expect(card(k, true).findAll('.dk-blk-lines a').map((x) => x.text()), k).not.toContain('Captain')
})

// Earned by (user, 2026-12-28): every Legion member whose Discord role proves the card, from the server; nobody opts in
describe('Earned by', () => {
  const entries = [
    { name: 'Test Brother Two', avatar: null, company: 3, held: ['irae', 'rkSergeant'], me: false },
    { name: 'Test Brother One', avatar: null, company: null, held: ['irae'], me: true },
    { name: 'Test Brother Three', avatar: null, company: 1, held: ['mors'], me: false },
  ]
  const settle = async () => {
    for (let i = 0; i < 4; i++) await nextTick()
  }
  it('names who holds the role, by name, and says Held by on a rank', async () => {
    getDocketEarned.mockResolvedValue({ entries, checkedAt: '2026-12-28T00:00:00Z' })
    docket.tracked = ['irae', 'rkSergeant', 'proTotalum']
    const w = card('irae', true)
    await settle()
    expect(w.find('.dt-holders').text()).toMatch(/(^| )Earned by 2 members$/) // after the faces' initials
    expect(w.findAll('.dt-holder-list li').map((l) => l.find('.dt-holder-name').text() + ' · ' + (l.find('.dt-holder-co').exists() ? l.find('.dt-holder-co').text() : '-'))).toEqual(['Test Brother One (you) · -', 'Test Brother Two · 3rd Pyroclasts'])
    expect(card('rkSergeant', true).find('.dt-holders').text()).toMatch(/(^| )Held by 1 member$/)
    expect(card('numquam', true).find('.dt-holders').text()).toMatch(/(^| )Earned by 2 members$/) // Irae covers it (provenBy)
    expect(card('proTotalum', true).find('.dt-holders').text()).toBe('Earned by no one yet')
    expect(getDocketEarned).toHaveBeenCalledTimes(1) // once per visit
  })
  // the Xenosbane Sigil: some 80 members on the server (user, 2026-12-28)
  it('puts a long list by company, numbers in order, with a search', async () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ name: 'Test Brother ' + (i + 1), avatar: null, company: 1 + (i % 2), held: ['xenosbane'], me: false }))
    getDocketEarned.mockResolvedValue({ entries: many, checkedAt: null })
    docket.tracked = ['xenosbane']
    const w = card('xenosbane', true)
    await settle()
    expect(w.findAll('.dt-holder-co-hd').map((h) => h.text())).toEqual(['1st Firedrakes 40', '2nd Defenders 40'])
    expect(w.findAll('.dt-holder-name').slice(0, 3).map((n) => n.text())).toEqual(['Test Brother 1', 'Test Brother 3', 'Test Brother 5'])
    await w.find('.dt-holder-find').setValue('brother 7')
    expect(w.findAll('.dt-holder-name').map((n) => n.text())).toEqual(['Test Brother 7', 'Test Brother 71', 'Test Brother 73', 'Test Brother 75', 'Test Brother 77', 'Test Brother 79', 'Test Brother 70', 'Test Brother 72', 'Test Brother 74', 'Test Brother 76', 'Test Brother 78'])
    await w.find('.dt-holder-find').setValue('nobody')
    expect(w.find('.dt-holder-scroll').text()).toContain('No member by that name.')
  })
  it('counts a Totalum holder under each accolade it covers', async () => {
    getDocketEarned.mockResolvedValue({ entries: [{ name: 'Test Brother Four', avatar: null, company: 2, held: ['proTotalum'], me: false }], checkedAt: null })
    docket.tracked = ['proTotalum']
    const w = card('proLegionarii', true)
    await settle()
    expect(w.find('.dt-holders').text()).toMatch(/(^| )Earned by 1 member$/)
  })
  it('shows nothing on a card without a Discord role, or while the list is not there', async () => {
    getDocketEarned.mockRejectedValue(Object.assign(new Error('down'), { status: 503 }))
    docket.tracked = ['irae']
    const w = card('irae', true)
    await settle()
    expect(w.find('.dt-holders').exists()).toBe(false)
    docket.holders = { status: 'ready', entries, checkedAt: null }
    docket.tracked = []
    expect(card('proTotalum', true).find('.dt-holders').exists()).toBe(false) // no role, and no role covering it is held
  })
})
