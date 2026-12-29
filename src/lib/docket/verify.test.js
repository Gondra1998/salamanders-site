import { describe, expect, it } from 'vitest'
import { ALL, BY, createRules } from './rules'
import { POSTS, WHOLE } from './posts'
import { MOD_SECTION, modsInText, modsOf, rulesOf, shotsOf } from './verify'

// The detail views (user, 2026-12-23): the rules and modifiers, shown once and never ticked (no conditions under each mission, user 2026-12-24)
describe('verify', () => {
  it('lists Warp Harvester’s modifiers on every mission, and its two rules left (two went to the Requirements)', () => {
    const a = BY.apoWarp
    expect(modsOf(a).map((m) => m.n)).toEqual(['Intelligence Lapse', 'Supremacy of the Strong', 'Warp Storm', 'Strike Out'])
    expect(modsOf(a).map((m) => [m.kind, m.at, m.why.length > 0])).toEqual([['b', '', true], ['d', '', true], ['d', '', true], ['d', '', true]])
    expect(rulesOf(a)).toHaveLength(4)
    expect(a.hero.reqLines[0][0]).toContain('must collect the {Geneseed} **Gene-seed**')
    expect(a.hero.reqs[0].at(-1)).toContain('must join each operation') // a sub-line of the rank row
  })

  it('gives each of Custis Antiqui’s maps its own modifiers; its rules stand in the Requirements', () => {
    const c = BY.apoCustis
    expect(modsOf(c).filter((m) => m.at === 'Reliquary').map((m) => m.key)).toEqual(['mod0', 'mod1', 'mod2', 'mod3'])
    expect([rulesOf(c), c.hero.reqLines.at(-1)[0]]).toEqual([[], expect.stringContaining('**Unmatched Zeal** is __not allowed__ on **Disruption**')]) // the post's three rules
  })

  it('asks nothing of them: a mission counts by its kills or its tick', () => {
    expect(createRules({ apoCustis: { m: { 3: true } } }).prog(BY.apoCustis)).toBeCloseTo(1 / 5)
    const u = 'https://discord.com/channels/1/2/'
    expect(createRules({ apoWarp: { ll: { 3: [u + 1, u + 1, u + 2, u + 3] } } }).rOn(BY.apoWarp, 3)).toBe(true)
    // a tick stored there meets nothing: the reports taken out, the mission is open again (user, 2026-12-23)
    expect(createRules({ apoWarp: { r: { 3: true }, ll: { 3: [u + 1] } } }).rOn(BY.apoWarp, 3)).toBe(false)
  })
})

// user, 2026-12-25: in the new design the modifiers stand in their panel, never in the banner's text. Where a card lists none of
// its own, its post's are read there; nothing of that section may be lost on the way
describe('the modifiers a post lists', () => {
  const cards = ALL.filter((a) => !a.mods?.length && MOD_SECTION.test(POSTS[a.k] ?? WHOLE[a.k] ?? ''))
  it('are found on the cards that list none of their own', () => expect(cards.length).toBeGreaterThan(10))
  it.each(cards.map((a) => [a.k, a]))('%s: every line is a heading or a modifier read', (_, a) => {
    const text = POSTS[a.k] ?? WHOLE[a.k]
    const lines = MOD_SECTION.exec(text)[1].split('\n').map((l) => l.replace(/^>\s?/, '').trim()).filter(Boolean)
    expect(modsInText(text).length + lines.filter((l) => l.startsWith('###')).length).toBe(lines.length)
  })
  it('keeps two sets under the same heading apart (Purgatus)', () => {
    const groups = new Set(modsInText(POSTS.purgatus ?? WHOLE.purgatus).map((m) => m.g))
    expect(groups.size).toBe(2)
  })
})

// a Verification's screenshots as a small table (user, 2026-12-27)
describe('shotsOf', () => {
  it('reads the rows, the total and its note; what stands before over the table, what after under it', () => {
    expect(shotsOf([
      'Bring the corpse.',
      'Requires a **total of eight (8) to nine (9) Screenshots.** — (Reports with missing screenshots will **not** be counted.)',
      '(1) Screenshot of the Victory (Objectives) screen.',
      '(1) Screenshot showing the active modifiers __in-game__, near the end of the operation. (for {Stratagems} Custom Stratagems)',
      '(1) Screenshot or video of the active modifiers.',
      '(3) Screenshot of Individual player statistics — one for each participant.',
      'All slots comply.',
    ])).toEqual({
      before: ['Bring the corpse.'],
      rows: [
        { n: 1, what: 'Victory (Objectives) screen', sub: '' },
        { n: 1, what: 'Active modifiers __in-game__', sub: 'near the end of the operation · for {Stratagems} Custom Stratagems' },
        { n: 1, what: 'Active modifiers', sub: 'or a video' },
        { n: 3, what: 'Individual player statistics', sub: 'one for each participant' },
      ],
      total: '8–9',
      note: 'Reports with missing screenshots will **not** be counted.',
      after: ['All slots comply.'],
    })
    expect(shotsOf(['Only a rule.']).before).toEqual(['Only a rule.'])
  })
})
