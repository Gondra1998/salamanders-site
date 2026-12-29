// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DocketChart from './DocketChart.vue'

const props = { title: 'Chart', src: '/chart.jpg', alt: 'A chart', width: 100, height: 80 }

describe('DocketChart', () => {
  it('steps the zoom with its buttons, within its limits', async () => {
    const w = mount(DocketChart, { props })
    const [out, inn] = w.findAll('.dk-zoom button')
    const img = () => w.find('img').attributes('style')
    expect(out.attributes('disabled')).toBeDefined()
    expect(img()).toContain('width: 100%')
    for (let i = 0; i < 5; i++) await inn.trigger('click')
    expect(w.find('.dk-zoom-n').text()).toBe('300%')
    expect(img()).toContain('width: 300%')
    expect(inn.attributes('disabled')).toBeDefined()
    await out.trigger('click')
    expect(w.find('.dk-zoom-n').text()).toBe('200%')
  })
})
