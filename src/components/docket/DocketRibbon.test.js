// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useDocket } from '../../stores/docket'
import { BY } from '../../lib/docket/rules'
import DocketRibbon from './DocketRibbon.vue'

vi.mock('../../lib/buildsApi', () => ({}))

// Invented ids only.
beforeEach(() => setActivePinia(createPinia()))

describe('DocketRibbon', () => {
  it('shows an animated emoji as a still device', () => {
    const item = BY.rkChiefLibrarian
    Object.assign(useDocket(), { emoji: { [item.e]: { id: '400000000000000009', animated: true } } })
    const src = mount(DocketRibbon, { props: { item } }).find('.rdev').attributes('src')
    expect(src).toBe('https://cdn.discordapp.com/emojis/400000000000000009.webp?size=48')
  })

  it('draws a picture with a wide empty edge larger', () => {
    const height = (item) => {
      Object.assign(useDocket(), { emoji: { [item.e]: { id: '400000000000000009', animated: false } } })
      return parseFloat(mount(DocketRibbon, { props: { item } }).find('.rdev').element.style.height)
    }
    expect(height(BY.obsidio)).toBeGreaterThan(100)
    expect(height(BY.mors)).toBeNaN() // the stylesheet's own size
  })

  it('puts a picture kept with the page under the item key in the middle when the Discord has none (the Captain)', () => {
    expect(mount(DocketRibbon, { props: { item: BY.rkCaptain } }).find('.rdev').exists()).toBe(true)
    expect(mount(DocketRibbon, { props: { item: BY.rkLieutenant } }).find('.rdev').exists()).toBe(false)
  })

  it('gives the Venerable Dreadnought its icon by name', () => {
    expect(BY.rkVenerableDreadnought.e).toBe('VenerableDreadnought')
  })
})
