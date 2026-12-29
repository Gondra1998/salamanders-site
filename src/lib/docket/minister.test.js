import { describe, it, expect } from 'vitest'
import { brothersOk, fullSets, isSet } from './minister'

const U = 'https://discord.com/channels/9/9/9'

describe('Dominus Minister: full sets', () => {
  const ops = (more = {}) => [0, 1, 6, 9].map((m, j) => ({ m, c: j % 2 ? 'Signifer' : 'Sagittarii', u: U, ...more }))
  it('a set is four operations, each a mission of one enemy, a Dominus class and its report; classes may differ', () => {
    expect(isSet({ w: 'A', ops: ops() })).toBe(true)
    expect(isSet({ w: 'A', ops: ops().slice(0, 3) })).toBe(false)
    expect(isSet({ w: 'A', ops: ops({ c: '' }) })).toBe(false)
    expect(isSet({ w: 'A', ops: ops({ c: 'Tactical' }) })).toBe(false) // the Dominus name, not the class's
    expect(isSet({ w: 'A', ops: ops({ u: 'javascript:x' }) })).toBe(false)
    expect(isSet({ w: 'A', ops: ops({ m: 2 }) })).toBe(false) // Vox Liberatis
    expect(isSet({ w: 'A', c: 'Sagittarii', u: U })).toBe(false) // an older entry: one class and an application
  })

  it('counts the sets of each group', () => {
    const list = [
      { w: 'A', home: true, ops: ops().slice(1) },
      { w: 'C', ops: ops() },
      { w: 'D', ops: ops() },
    ]
    expect(brothersOk(list, { mb: 'home', sets: 1 })).toBe(false)
    expect(brothersOk(list, { mb: 'other', sets: 2 })).toBe(true)
    expect(fullSets(list.slice(0, 2), false)).toHaveLength(1)
    expect(brothersOk(undefined, { mb: 'home', sets: 1 })).toBe(false)
  })
})
