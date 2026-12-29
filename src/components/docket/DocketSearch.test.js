// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import { ALL, asReq, msOf, opAt } from '../../lib/docket/rules'
import DocketCard from './DocketCard.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

let docket
beforeEach(() => {
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})
afterEach(() => docket.reset())
enableAutoUnmount(afterEach)

// Phase 10.6: a search row leads to the field it found (lib/docket/search.js): every requirement row (r-i) and every operation
// (m-i) it can name is there on the open card, and can take the focus, the tick or else another control in its row.
describe('the places a search leads to', () => {
  // the places a card holds: every requirement row (r-i) and every operation (m-i, or its report l-i)
  // a company's own rows (only) are not searched for (search.js), so the search leads nowhere there
  const atsOf = (a) => [...(a.req || []).flatMap((x, i) => ((asReq(x).t || asReq(x).hd) && !asReq(x).inTracker && !asReq(x).only && !asReq(x).gone ? ['r-' + i] : [])), ...msOf(a).map((i) => opAt(a, i))]
  it('are more than a thousand', () => expect(ALL.flatMap(atsOf).length).toBeGreaterThan(1000))
  // 25 cards a test: all of them in one ran past the time limit under a loaded machine (2026-12-26), each card checked as before
  const chunks = [...Array(Math.ceil(ALL.length / 25))].map((_, j) => ALL.slice(j * 25, j * 25 + 25))
  it.each(chunks.map((c) => [`${c[0].k} … ${c.at(-1).k}`, c]))('stand on every open card, each with something to focus: %s', (_, cards) => {
    const missing = []
    for (const a of cards) {
      const w = mount(DocketCard, { props: { item: a, open: true }, global: { stubs: { RouterLink: true } } })
      for (const at of atsOf(a)) {
        const el = w.find(`[data-at="${at}"]`)
        const row = el.exists() && el.element.closest('.dk-row')
        const focusable = el.exists() && (!el.element.disabled || row?.querySelector(':is(input, button, select):not(:disabled)'))
        if (!focusable) missing.push(`${a.k} ${at}`)
      }
      w.unmount()
    }
    expect(missing).toEqual([])
  })
})
