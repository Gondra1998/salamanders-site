import { describe, it, expect } from 'vitest'
import { H, layout, W } from './banner'

// The rack on the banner: every ribbon gets a place inside the frame, clear of the avatar's corner.
describe('banner layout', () => {
  const bottom = H - 46 - 52 - 14
  it.each([1, 12, 48, 120])('places %i ribbons inside the banner, none over the avatar', (n) => {
    const { h, w, spots } = layout(n, bottom)
    expect(spots).toHaveLength(n)
    for (const [x, y] of spots) {
      expect(x).toBeGreaterThanOrEqual(70)
      expect(x + w).toBeLessThanOrEqual(W - 60 + 0.01)
      expect(y + h).toBeLessThanOrEqual(bottom)
      if (y + h > H / 2) expect(x).toBeGreaterThanOrEqual(490)
    }
  })

  it('draws few ribbons large and many small', () => {
    expect(layout(3, bottom).h).toBe(64)
    expect(layout(120, bottom).h).toBeLessThan(46)
  })

  // user, 2026-12-20: a few ribbons stood small in the lower right corner
  it.each([1, 3, 6])('centres a short rack of %i over the nameplate, in the middle of the space under the title', (n) => {
    const { h, w, spots } = layout(n, bottom)
    const xs = spots.map(([x]) => x)
    const ys = spots.map(([, y]) => y)
    expect((Math.min(...xs) + Math.max(...xs) + w) / 2).toBeCloseTo((490 + W - 60) / 2)
    expect((Math.min(...ys) + Math.max(...ys) + h) / 2).toBeCloseTo((112 + bottom) / 2)
  })
})
