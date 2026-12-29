// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import DocketPost from './DocketPost.vue'

vi.mock('../../lib/buildsApi', () => ({
  getDocketRecord: vi.fn(),
  getDocketReference: vi.fn(),
  putDocketRecord: vi.fn(),
  getDocketEarned: vi.fn(),
}))

let docket
beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  setActivePinia(createPinia())
  docket = useDocket()
  Object.assign(docket, { status: 'ready', record: {} })
})
const long = Array.from({ length: 100 }, (_, i) => `> line ${i} of a long application`).join('\n') // about 3,400
const button = (w, start) => w.findAll('button').find((b) => b.text().startsWith(start))

describe('DocketPost', () => {
  it('says nothing while a message fits', () => {
    expect(mount(DocketPost, { props: { texts: ['short'] } }).find('.dk-post-over').exists()).toBe(false)
  })

  it('splits a message over 2,000 into messages that fit, when asked', async () => {
    const w = mount(DocketPost, { props: { texts: [long] } })
    expect(w.find('.dk-post-over').text()).toContain('do you have Nitro?')
    await button(w, 'Split into').trigger('click')
    const boxes = w.findAll('textarea')
    expect(boxes.length).toBe(2)
    for (const b of boxes) expect(b.element.value.length).toBeLessThanOrEqual(2000)
    expect(w.find('.dk-post-over').exists()).toBe(false)
  })

  it('keeps Nitro in Settings and then allows 4,000', async () => {
    const w = mount(DocketPost, { props: { texts: [long] } })
    await button(w, 'I have Nitro').trigger('click')
    expect(docket.record._me).toMatchObject({ nitro: true, nitroSaid: true })
    expect(w.find('.dk-post-over').exists()).toBe(false)
  })

  it('asks for the command designation when the application has none, and writes it into the post', async () => {
    const w = mount(DocketPost, { props: { texts: ['# App\n**Applicant** : <@1>\n**Command Designation** : \n\nbody'] } })
    await w.find('.dk-post-cmd input').setValue('@Lord of Drakes')
    expect(w.find('textarea').element.value).toContain('**Command Designation** : @Lord of Drakes\n\nbody')
    const last = mount(DocketPost, { props: { texts: ['**Command Designation** :'] } }) // the text end has no space
    await last.find('.dk-post-cmd input').setValue('@x')
    expect(last.find('textarea').element.value).toBe('**Command Designation** : @x')
    const known = mount(DocketPost, { props: { texts: ['**Command Designation** : @3rdcompanycommand'] } })
    expect(known.find('.dk-post-cmd').exists()).toBe(false)
  })

  it('offers no Nitro for a message over 4,000', () => {
    const w = mount(DocketPost, { props: { texts: [long + '\n' + long] } })
    expect(button(w, 'I have Nitro')).toBeUndefined()
  })
})
