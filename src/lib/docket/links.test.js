import { describe, it, expect } from 'vitest'
import { LINKS } from './links'
import { BY } from './rules'
import { EVERY_CAT, SHELVED } from './catalogue'

describe('docket links', () => {
  it('points every link of a card at a card that exists, on the guild', () => {
    // a card taken off the page for now (SHELVED) keeps its link for when it comes back
    const shelved = new Set(EVERY_CAT.flatMap(([id, , secs]) => secs.flatMap((s) => s[2].filter((a) => SHELVED.has(id) || SHELVED.has(a.k)).map((a) => a.k))))
    const orphans = Object.keys(LINKS).filter((k) => !k.startsWith('_') && !BY[k] && !shelved.has(k))
    expect(orphans).toEqual([])
    for (const url of Object.values(LINKS)) expect(url).toMatch(/^https:\/\/discord\.com\/channels\/\d+\/\d+(\/\d+)?$/)
  })
})
