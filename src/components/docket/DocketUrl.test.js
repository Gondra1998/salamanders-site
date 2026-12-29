// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DocketUrl from './DocketUrl.vue'

// Invented ids only.
const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'

describe('DocketUrl', () => {
  it('opens an https link it holds, in a new tab', () => {
    const a = mount(DocketUrl, { props: { value: LINK } }).find('a')
    expect(a.attributes()).toMatchObject({ href: LINK, target: '_blank', rel: 'noopener noreferrer' })
  })

  it('makes no link of anything else', () => {
    for (const value of ['', 'javascript:alert(1)', 'http://example.com', 'see https://x.y'])
      expect(mount(DocketUrl, { props: { value } }).find('a').exists(), value).toBe(false)
  })

  it('hands the typed text up, and its other attributes to the field', async () => {
    const w = mount(DocketUrl, { props: { value: '' }, attrs: { 'aria-label': 'Report link' } })
    const input = w.find('input')
    expect(input.attributes('aria-label')).toBe('Report link')
    await input.setValue(LINK)
    expect(w.emitted('change')).toEqual([[LINK]])
  })
})
