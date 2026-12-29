// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it } from 'vitest'
import { useDocket } from '../../stores/docket'
import DocketText from './DocketText.vue'

beforeEach(() => setActivePinia(createPinia()))

it('draws Discord bold and underline only where asked, as elements, never as HTML', () => {
  useDocket().emoji = { Geneseed: { id: '1' } }
  const text = 'The **Apothecary themselves** collect __one__ {Geneseed} <b>x</b>'
  const marked = mount(DocketText, { props: { text, marks: true } })
  expect(marked.find('b').text()).toBe('Apothecary themselves')
  expect(marked.find('u').text()).toBe('one')
  expect(marked.find('img').attributes('alt')).toBe('Geneseed')
  expect(marked.text()).toContain('<b>x</b>') // typed markup stays text
  expect(mount(DocketText, { props: { text } }).text()).toContain('**Apothecary themselves**') // without marks, as before
})

// blue only where it leads somewhere (user, 2026-12-24): a bold name with a card opens it by its hash, a branch its tab; the rest stays bold
it('links a bold name to its card or tab, and leaves other bold alone', () => {
  const stubs = { RouterLink: { props: ['to'], template: '<a class="dk-term" :data-to="JSON.stringify(to)"><slot /></a>' } }
  const w = mount(DocketText, { props: { text: 'The **Helix Adept** of the **Apothecarion**, a **Judiciar** or **Mechanicus**, on **Absolute**, within the **Reclusiam**', marks: true }, global: { stubs } })
  expect(w.findAll('a').map((a) => [a.text(), JSON.parse(a.attributes('data-to'))])).toEqual([
    ['Helix Adept', { hash: '#rkHelixAdept' }],
    ['Apothecarion', '/docket/apothecarion'],
    ['Judiciar', { hash: '#rkJudiciarChaplain' }],
    ['Mechanicus', '/docket/rkarmoury'], // its ranks, as the Armoury before it (user, 2026-12-26)
    ['Reclusiam', '/docket/rkreclusiam'], // its ranks, not its accolades
  ])
  expect(w.findAll('b').map((b) => b.text())).toEqual(['Absolute'])
})

// a company's own requirements for Champion and Ancient (user, 2026-12-28): [label](_key) opens that guild post outside
it('links [label](_key) to its guild post, several in a line, and leaves an unknown key as its label', () => {
  const w = mount(DocketText, { props: { text: 'See [1st Company](_coTitles1), [5th Company](_coTitles5) and [Nothing](_noSuchKey).', marks: true } })
  expect(w.findAll('a').map((a) => [a.text(), a.attributes('href'), a.attributes('target')])).toEqual([
    ['1st Company ↗', useDocket().links._coTitles1, '_blank'],
    ['5th Company ↗', useDocket().links._coTitles5, '_blank'],
  ])
  expect(w.text()).toContain(' and Nothing.')
  expect(mount(DocketText, { props: { text: '[1st Company](_coTitles1)' } }).find('a').exists()).toBe(false) // only with marks
})
