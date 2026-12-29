import { describe, it, expect } from 'vitest'
import { MISSIONS } from './catalogue'
import { ALL, BY, createRules, familyOf, msOf } from './rules'
import { marks, search, sentencesOf } from './search'

// Invented records only. units: every row of a search, in order; of: the row of card k
const units = (found) => found.groups.flatMap(([, list]) => list)
const keys = (found) => units(found).map((u) => u.a.k)
const of = (found, k) => units(found).find((u) => u.a.k === k)

describe('search', () => {
  it('finds nothing to search in nothing, or in spaces', () => {
    expect([search(''), search('   '), search(undefined)]).toEqual([null, null, null])
  })

  it('reads requirements, operations, rules, details and section notes, each named as the reason', () => {
    const gene = search('geneseed')
    expect(gene.count).toBeGreaterThan(20)
    expect(of(gene, 'apoWarp').why.label).toBe('Details')
    // a section note: only what explains the page stays one (rules repeated from Discord are gone, user 2026-12-20)
    expect(of(search('supersedes'), 'app7').why).toEqual({
      label: 'Section note (Teaching ranks · Battle Brother or higher)',
      text: 'Highest first; a higher rank supersedes the ones below it.',
    })
    const vox = of(search('vox liberatis'), 'irae')
    expect([vox.hit.field, vox.hit.at, vox.why]).toEqual(['operation', 'l-2', { label: 'Operation', text: 'Vox Liberatis' }]) // its report: every card is in the new design
    const proctor = search('proctor')
    expect(keys(proctor)).toEqual(['obluctor', 'dracoPrimus', 'art3'])
    expect(units(proctor).map((u) => [u.why.label, u.hit.at])).toEqual(Array(3).fill(['Requirement', 'r-0']))
  })

  it('shows whole sentences, so that what a rule leaves out stays with the name it leaves out', () => {
    const vox = search('vox liberatis')
    expect(of(vox, 'furnace').why.text).toBe('Chaos operation (a full one, not Vox Liberatis)')
    expect(of(vox, 'myze').why.text).toContain('(not Vox Liberatis or Disruption)')
    expect(sentencesOf('One rule. Not Inferno here.\nInferno counts', ['inferno'])).toBe('Not Inferno here. … Inferno counts')
  })

  it('puts an exact name or class first, in its category and its category first', () => {
    const sergeant = search('Sergeant')
    expect([sergeant.groups[0][0], keys(sergeant)[0], units(sergeant)[0].rank]).toEqual(['Battle Company Ranks', 'rkSergeant', 0])
    const cls = search('irae legionarii')
    expect(units(cls)[0]).toMatchObject({ rank: 0, open: 'iraeLegionarii', focus: 'iraeLegionarii', why: { label: 'Class', text: 'Irae Legionarii' } })
    expect(units(cls)[0].a.k).toBe('irae') // a class stands in its accolade's card
  })

  it('asks every word to stand in the same place', () => {
    const found = search('absolute tyranid')
    expect(found.count).toBeGreaterThan(0)
    for (const u of units(found)) expect(u.hit.text.toLowerCase()).toMatch(/absolute[\s\S]*tyranid|tyranid[\s\S]*absolute/)
    expect(search('inferno geneseed').count).toBeLessThan(search('geneseed').count)
  })

  it('finds a tracker under All by itself, and inside its card where the card is found as well', () => {
    const teams = search('dragonguard team 2')
    // first by its name; the other teams follow, as "2" begins their Siege row's "Wave 25"
    expect(units(teams).map((u) => [u.a.k, u.card.k, u.open, u.focus, u.inside?.k])[0]).toEqual(['dgTeam2', 'dragonguard', 'dragonguard', 'dgTeam2', 'dragonguard'])
    expect(keys(search('dragonguard')).filter((k) => k.startsWith('dg') || k === 'dragonguard')).toEqual(['dragonguard'])
    // filtered out, the card holds it no longer
    const keep = (a) => a.k !== 'dragonguard'
    expect(keys(search('dragonguard', { keep })).filter((k) => k.startsWith('dg'))).toEqual(['dgTeam1', 'dgTeam2', 'dgTeam3', 'dgEternal'])
  })

  it('under Ready to submit, each ready card, class and tracker stands by itself, found by its own texts', () => {
    const ready = new Set(['iraeSignifer', 'dgTeam2', 'dragonguard'])
    expect(units(search('signifer', { ready })).map((u) => [u.a.k, u.card.k, u.open])).toEqual([['iraeSignifer', 'iraeSignifer', 'iraeSignifer']])
    expect(keys(search('dragonguard', { ready }))).toEqual(['dragonguard'])
    expect(keys(search('dragonguard team', { ready }))).toEqual(['dgTeam2'])
    expect(keys(search('irae', { ready: new Set(['irae']) }))).toEqual(['irae']) // its classes are not ready
  })

  it('counts every row after the filter, however many are shown', () => {
    const all = search('a')
    expect(all.count).toBe(units(all).length)
    expect(all.count).toBeGreaterThan(40)
    const keep = (a) => !a.track
    expect(search('a', { keep }).count).toBe(units(search('a', { keep })).length)
    expect(units(search('a', { keep })).every((u) => !u.a.track)).toBe(true)
    expect(search('a', { keep: () => false }).count).toBe(0)
  })

  it('finds every card by its own name', () => {
    for (const a of ALL) {
      const found = search(a.n)
      const u = units(found).find((x) => x.a.k === a.k || x.open === a.k)
      expect([a.k, !!u]).toEqual([a.k, true])
    }
  })

  // Codex review of 10.6, finding 1: a class's hit goes by that class, for the filter, the reason, the progress and the field
  describe('a hit on a class', () => {
    const begun = (record) => {
      const rules = createRules(record)
      return (a) => rules.status(a) === 'prog' // "In progress", for the item by itself
    }
    it('is that class, under the filter it passes by itself', () => {
      const record = { iraeLegionarii: { m: { 0: true } } }
      const u = of(search('irae legionarii', { record, keep: begun(record) }), 'irae')
      expect([u?.item.k, u?.open, u?.focus]).toEqual(['iraeLegionarii', 'iraeLegionarii', 'iraeLegionarii'])
    })
    it('is none where that class does not pass the filter', () => {
      const record = { iraeLegionarii: { m: { 0: true } } }
      expect(keys(search('irae signifer', { record, keep: begun(record) }))).not.toContain('irae')
    })
    // Codex, 2026-12-19: the page's filter lets the accolade through by a class begun; its own operation must not win
    it.each([
      ['irae', 'iraeLegionarii', 'Obelisk'],
      ['numquam', 'numquamSignifer', 'Obelisk'],
    ])('leads an operation to the class begun, not to %s itself', (k, cls, name) => {
      const record = { [cls]: { m: { 0: true } } }
      const rules = createRules(record)
      const prog = (a) => rules.status(a) === 'prog'
      const keep = (a, alone) => prog(a) || (!alone && familyOf(a.k)?.[0] === a && familyOf(a.k).slice(1).some(prog)) // as the page
      const u = of(search(name, { keep }), k)
      expect([u?.item.k, u?.open, u?.hit.at]).toEqual([cls, cls, `l-${MISSIONS.findIndex(([n]) => n === name)}`])
      expect(of(search(BY[k].n, { keep }), k)?.item.k).toBe(k) // its name still finds the accolade
    })
    it('leaves the accolade itself as it was', () => {
      const u = of(search('irae draconis'), 'irae')
      expect([u.item.k, u.open, u.focus, u.rank]).toEqual(['irae', 'irae', 'irae', 0])
    })
  })

  // finding 3: an operation the card shows comes before a summary that names it too
  it.each([
    ['Inferno', 'myze'],
    ['Inferno', 'ashenVanguard'],
    ['Vox Liberatis', 'flameborne'],
    ['Reliquary', 'castellan'],
    ['Termination', 'myze'],
    ['Obelisk', 'resilient'],
    ['Obelisk', 'castellan'],
    ['Reclamation', 'resilient'],
    ['Disruption', 'resilient'],
    ['Disruption', 'flameborne'],
  ])('leads %s on %s to its operation, not to the card head', (name, k) => {
    const i = MISSIONS.findIndex(([n]) => n === name)
    expect(msOf(BY[k])).toContain(i)
    const u = of(search(name), k)
    expect([u.hit.at, u.why]).toEqual([`l-${i}`, { label: 'Operation', text: name }])
  })

  it('marks every place a word stands, whatever its case', () => {
    expect(marks('Vox Liberatis, vox. VOX', ['vox'])).toEqual([
      { t: 'Vox', m: true },
      { t: ' Liberatis, ', m: false },
      { t: 'vox', m: true },
      { t: '. ', m: false },
      { t: 'VOX', m: true },
    ])
    expect(marks('a+b (c)', ['+b', '(c'])).toEqual([
      { t: 'a', m: false },
      { t: '+b', m: true },
      { t: ' ', m: false },
      { t: '(c', m: true },
      { t: ')', m: false },
    ])
  })
})
