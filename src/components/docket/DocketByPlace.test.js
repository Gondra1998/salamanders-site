// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../../lib/buildsApi', () => ({
  getDocketEarned: vi.fn(),
  getDocketRecord: vi.fn(async () => null),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getRoster: vi.fn(),
}))
import { putDocketRecord } from '../../lib/buildsApi'
import { BY } from '../../lib/docket/rules'
import { useDocket } from '../../stores/docket'
import DocketBrothers from './DocketBrothers.vue'
import DocketCard from './DocketCard.vue'
import DocketDraconis from './DocketDraconis.vue'
import DocketHold from './DocketHold.vue'
import DocketSettings from './DocketSettings.vue'

// Lists whose entries are known by their place alone (data-by-place). Where another device took one out, the next moved up under the
// cursor and took what was typed on (Codex, 2026-12-31): 35 became 359. Now what was typed waits in the draft and the field is left.
// Invented data only.
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000'
const links = (...n) => n.map((x) => LINK + x)
const on = (what, props) => () => mount(what, { attachTo: document.body, props, global: { stubs: { RouterLink: true } } })
const card = (k) => on(DocketCard, { item: BY[k], open: true })
const labelled = (w, css, text) => w.findAll(css).find((x) => x.text().includes(text)).find('input')
const reports = (k, i) => ({
  page: card(k),
  field: (w) => w.find(`[data-at="ll-${i}-1"]`),
  record: (l) => ({ [k]: { ll: { [i]: l } } }),
  list: (r) => r[k].ll[i],
  all: links(1, 2, 3),
  typed: LINK + 9,
  mine: links(1, 9, 3),
})
const CASES = {
  'a Siege run': {
    page: on(DocketDraconis, { view: 'report' }),
    field: (w) => w.find('input[aria-label="Run 2 wave reached"]'),
    record: (l) => ({ _dm: { w: l } }),
    list: (r) => r._dm.w,
    all: [20, 30, 35],
    typed: '31',
    mine: [20, 31, 35],
  },
  'a table': {
    page: on(DocketSettings, {}),
    field: (w) => w.findAll('.dk-table')[1].find('input'),
    record: (l) => ({ _me: { tables: l.map((n) => ({ n })) } }),
    list: (r) => r._me.tables.map((t) => t.n),
    all: ['Table 1', 'Table 2', 'Table 35'],
    typed: 'Table 2b',
    mine: ['Table 1', 'Table 2b', 'Table 35'],
  },
  'an operation of a brother helped': {
    page: on(DocketBrothers, { k: 'domMinister' }),
    field: (w) => w.findAll('.dk-bro')[1].find('input[aria-label="Operation 1: report link"]'),
    record: (l) => ({ domMinister: { mb: l.map((u) => ({ w: 'Brother ' + u.at(-1), home: true, ops: [{ u }] })) } }),
    list: (r) => r.domMinister.mb.map((b) => b.ops[0].u),
    all: links(1, 2, 3),
    typed: LINK + 9,
    mine: links(1, 9, 3),
  },
  'a report of a row': reports('themis', 2),
  'a build of the Requirements': reports('armPraeceptor', 1),
  'a report from before the operations': {
    page: card('stormProven'),
    field: async (w) => {
      const row = w.findAll('.dk-earlier .dk-row')[1]
      await row.find('.dk-rl-btn').trigger('click') // Edit
      return row.find('input')
    },
    record: (l) => ({ stormProven: { ll: { 0: l } } }),
    list: (r) => r.stormProven.ll[0],
    all: links(1, 2, 3),
    typed: LINK + 9,
    mine: links(1, 9, 3),
  },
  'a post of a counted card': {
    page: card('xenosbane'),
    field: (w) => labelled(w, '.dk-ctr-links .dk-field', '#2'),
    record: (l) => ({ xenosbane: { on: true, n: l.length, cl_n: { ...l } } }),
    list: (r) => Object.values(r.xenosbane.cl_n),
    all: links(1, 2, 3),
    typed: LINK + 9,
    mine: links(1, 9, 3),
  },
}

let docket, w
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  docket.status = 'ready'
})
afterEach(() => w.unmount())

// the page with its field in focus, a save on its way that another device's, without the first entry, turns down
async function conflict(x, typing) {
  docket.adopt(x.record(x.all), 1)
  w = x.page()
  let refuse
  putDocketRecord.mockReturnValueOnce(new Promise((_, no) => (refuse = no)))
  docket.edit('mors', (e) => (e.pin = true))
  const saving = docket.flush()
  await w.vm.$nextTick()
  const el = (await x.field(w)).element
  el.focus()
  expect(document.activeElement).toBe(el)
  if (typing) {
    el.value = x.typed
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  refuse(Object.assign(new Error('no'), { status: 409, body: { record: x.record(x.all.slice(1)), version: 2 } }))
  await saving
  await w.vm.$nextTick()
}

describe.each(Object.entries(CASES))('a conflict while %s is typed in', (_, x) => {
  it('keeps what was typed in the draft, on its own entry, and leaves the field', async () => {
    await conflict(x, true)
    expect(document.activeElement).toBe(document.body) // nothing typed on goes anywhere
    expect(x.list(docket.record)).toEqual(x.all.slice(1)) // as the other device has it
    expect(x.list(Object.fromEntries(Object.entries(docket.draft.changes).map(([k, c]) => [k, c.mine])))).toEqual(x.mine)
    docket.restoreDraft()
    expect(x.list(docket.record)).toContainEqual(isNaN(x.typed) ? x.typed : +x.typed)
  })
  it('leaves it too where nothing was typed yet, and says nothing changed there', async () => {
    await conflict(x, false)
    expect(document.activeElement).toBe(document.body)
    expect([x.list(docket.record), Object.keys(docket.draft.changes)]).toEqual([x.all.slice(1), ['mors']])
  })
})

// a name typed and not yet chosen is no value of its field: leaving it adds it (DocketTeam)
it('keeps a brother’s name just typed in the draft, on that brother', async () => {
  const record = (l) => ({ domMinister: { mb: l.map((u) => ({ home: true, ops: [{ u }] })) } })
  const field = (page) => page.findAll('.dk-bro')[1].find('input[role="combobox"]')
  await conflict({ ...CASES['an operation of a brother helped'], record, field, typed: 'Brother Typed' }, true)
  expect(document.activeElement).toBe(document.body)
  expect(docket.record.domMinister.mb.map((b) => b.w)).toEqual([undefined, undefined])
  expect(docket.draft.changes.domMinister.mine.mb.map((b) => b.w)).toEqual([undefined, 'Brother Typed', undefined])
})

it('lets go of a Hold to remove: it would take out the entry that moved up', async () => {
  const x = CASES['an operation of a brother helped']
  const field = (page) => {
    const hold = page.findAll('.dk-bro')[1].find('.dk-hold')
    hold.trigger('keydown', { key: ' ' })
    return hold
  }
  await conflict({ ...x, field }, false)
  expect(w.find('.dk-hold.holding').exists()).toBe(false)
})

// Codex 25, 2026-12-31: a finger holds a button without giving it the focus, so nothing let go of it, and the entry that moved up was gone
const HOLDS = {
  'a brother': {
    page: on(DocketBrothers, { k: 'domMinister' }),
    entry: '.dk-bro',
    record: (l) => ({ domMinister: { mb: l.map((n) => ({ w: 'Brother ' + n, home: true })) } }),
    list: (r) => r.domMinister.mb.map((b) => b.w.at(-1)),
  },
  'a table': {
    page: on(DocketSettings, {}),
    entry: '.dk-table',
    record: (l) => ({ _me: { tables: l.map((n) => ({ n: 'Table ' + n })) } }),
    list: (r) => r._me.tables.map((t) => t.n.at(-1)),
  },
}
describe.each(Object.entries(HOLDS))('a finger on Hold to remove of %s', (_, x) => {
  const hold = (i) => w.findAll('.dk-hold')[i].trigger('pointerdown', { pointerType: 'touch' })
  const others = x.record([2, 3]) // as another device leaves it, which took out the first
  beforeEach(() => {
    vi.useFakeTimers()
    docket.adopt(x.record([1, 2, 3]), 1)
    w = x.page()
  })
  afterEach(() => vi.useRealTimers())

  it('takes out its entry, one typed in until then too', async () => {
    hold(1)
    await w.findAll(x.entry)[1].find('.dk-url input').setValue(LINK + 1) // a field gives its value once the button is pressed
    await vi.advanceTimersByTimeAsync(1500)
    expect(x.list(docket.record)).toEqual(['1', '3'])
  })
  it.each([
    ['a save meets a conflict', () => {
      putDocketRecord.mockRejectedValueOnce(Object.assign(new Error('no'), { status: 409, body: { record: others, version: 2 } }))
      docket.edit('mors', (e) => (e.pin = true))
      return docket.flush()
    }],
    ['the record is read again', () => docket.adopt(others, 2)],
    ['another finger takes out the first', () => w.findAllComponents(DocketHold)[0].vm.$emit('done')],
  ])('lets go of it where %s', async (_, meanwhile) => {
    hold(1)
    await vi.advanceTimersByTimeAsync(500)
    await meanwhile()
    await vi.advanceTimersByTimeAsync(3000)
    expect(x.list(docket.record)).toEqual(['2', '3'])
    expect(w.find('.holding').exists()).toBe(false)
  })
})

// the page hidden: a run emptied goes at once, and the next one stood under the cursor on the way back
it('leaves a Siege run typed in when the page is hidden, once, and keeps a field only opened', async () => {
  const x = CASES['a Siege run']
  docket.adopt(x.record(x.all), 1)
  w = x.page()
  putDocketRecord.mockImplementation(async (_t, _r, v) => ({ version: v + 1 }))
  const el = x.field(w).element
  el.focus()
  await docket.flush(true)
  expect(document.activeElement).toBe(el)
  // a browser sends the change itself when a field typed in is left; jsdom does not
  el.addEventListener('blur', () => el.dispatchEvent(new Event('change', { bubbles: true })), { once: true })
  el.value = ''
  el.dispatchEvent(new Event('input', { bubbles: true }))
  await docket.flush(true)
  expect([x.list(docket.record), document.activeElement]).toEqual([[20, 35], document.body])
})
