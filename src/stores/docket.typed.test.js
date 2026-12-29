// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

vi.mock('../lib/buildsApi', () => ({
  getDocketEarned: vi.fn(),
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
}))
vi.mock('./auth', () => ({ useAuth: () => ({ token: 'invented-token' }) }))
import { getDocketRecord, getDocketReference, putDocketRecord } from '../lib/buildsApi'
import { useDocket } from './docket'

// Invented data only. A field gives its value when left: a 409 must not take what is typed in it before that.
const refusal = (status, body = null) => Object.assign(new Error('no'), { status, body })
const me = { name: 'Brother Test', company: null }
beforeEach(() => {
  setActivePinia(createPinia())
  sessionStorage.clear()
  getDocketReference.mockResolvedValue({ emoji: {}, links: {} })
  putDocketRecord.mockImplementation(async (_t, _r, v) => ({ version: v + 1 }))
})
afterEach(() => vi.clearAllMocks())

describe('a conflict while a field is typed in', () => {
  it('puts what is typed and not yet left into the draft, and the focus stays', async () => {
    getDocketRecord.mockResolvedValue({ record: { mors: { note: 'Old' } }, version: 2, me })
    const d = useDocket()
    await d.load()
    const field = Object.assign(document.createElement('input'), { value: 'Old' })
    const tick = Object.assign(document.createElement('input'), { type: 'checkbox' })
    field.addEventListener('change', () => d.edit('mors', (x) => (x.note = field.value)))
    document.body.append(field, tick)
    const there = { mors: { note: 'Server' } }
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 3 }))
    d.edit('mors', (x) => (x.pin = true))
    field.focus()
    field.value = 'Tactical'
    field.dispatchEvent(new Event('input', { bubbles: true })) // typed, as a key does
    await d.flush()
    expect([d.record, document.activeElement]).toEqual([there, field])
    d.restoreDraft()
    expect(d.record.mors).toEqual({ note: 'Tactical', pin: true })
    // a tick in focus is no typing: its change is not sent
    let pressed = 0
    tick.addEventListener('change', () => pressed++)
    tick.focus()
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 4 }))
    await d.flush()
    expect(pressed).toBe(0)
    field.remove()
    tick.remove()
  })

  // Codex, fourth round: a field only clicked into puts nothing over another device's value
  it('takes nothing from a field in focus where nothing was typed, nor once its value was given', async () => {
    getDocketRecord.mockResolvedValue({ record: { mors: { note: '' } }, version: 2, me })
    const d = useDocket()
    await d.load()
    const field = Object.assign(document.createElement('input'), { value: '' })
    let sent = 0
    field.addEventListener('change', () => (sent++, d.edit('mors', (x) => (x.note = field.value))))
    document.body.append(field)
    const there = { mors: { note: 'Server' } }
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 3 }))
    d.edit('mors', (x) => (x.pin = true))
    field.focus()
    await d.flush()
    d.restoreDraft()
    expect([sent, d.record.mors]).toEqual([0, { note: 'Server', pin: true }])
    // typed and given (Enter, a change): the next conflict sends it no second time
    field.value = 'Tactical'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
    putDocketRecord.mockRejectedValueOnce(refusal(409, { record: there, version: 4 }))
    await d.flush()
    expect(sent).toBe(1)
    field.remove()
  })
})

// Codex 02 (2026-12-29): typed, the field still in focus, then the tab hidden or the page left: it was lost and said Saved
describe('leaving the page while a field is typed in', () => {
  it('saves what is typed in the focused field when hidden or left, never on the timer', async () => {
    getDocketRecord.mockResolvedValue({ record: { mors: { note: '' } }, version: 2, me })
    const d = useDocket()
    await d.load()
    const field = Object.assign(document.createElement('input'), { value: '' })
    field.addEventListener('change', () => d.edit('mors', (x) => (x.note = field.value)))
    document.body.append(field)
    field.focus()
    field.value = 'Tactical'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await d.flush() // the timer's save: the field is still being typed in
    expect([putDocketRecord.mock.calls.length, d.record.mors.note]).toEqual([0, ''])
    await d.flush(true) // hidden or left
    expect(putDocketRecord.mock.calls.at(-1)[1].mors.note).toBe('Tactical')
    expect([d.save, document.activeElement]).toEqual(['saved', field])
    field.remove()
  })
})
