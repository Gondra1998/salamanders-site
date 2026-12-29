import { describe, it, expect } from 'vitest'
import { memberFinder, membersOf, readTeam, suggest } from './team'
import { createEngine } from './engine'
import { BY } from './rules'

// Invented names and ids only.
const A = { id: '400000000000000001', name: 'Firedrake Alpha', company: 1 }
const B = { id: '400000000000000002', name: 'Branded Beta, 4th Co.', company: 4 }
const C = { id: '400000000000000003', name: '𝐹𝒾𝓇𝑒𝒹𝓇𝒶𝓀𝑒 Gámma', company: null }
const roster = {
  highCommand: [{ members: [A] }],
  branches: [{ head: { members: [A] }, aside: [], rows: [{ members: [B] }] }],
  unassigned: { rows: [{ members: [C] }] },
}

describe('docket team members', () => {
  it('finds a member by mention, id or server name', () => {
    const find = memberFinder(roster)
    for (const t of [`<@${A.id}>`, `<@!${A.id}>`, '@' + A.id, '@firedrake alpha']) expect(find(t), t).toBe(A)
    expect(find('firedrake gamma')).toBe(C)
    expect(find('@someone')).toBeUndefined()
    expect(memberFinder(null)('@Firedrake Alpha')).toBeUndefined()
  })

  it('suggests members by any part of their name, a word that starts with it first', () => {
    const all = membersOf(roster)
    expect(all).toHaveLength(3)
    expect(suggest(all, 'beta')).toEqual([B])
    expect(suggest(all, '@FIRE')).toHaveLength(2)
    expect(suggest(all, 'a')[0]).toBe(A) // "Alpha" starts with it; the others only hold it
    expect(suggest(all, '  ')).toEqual([])
  })

  it('makes a known name a mention, keeps a name with a comma whole, and leaves a stranger as typed', () => {
    expect(readTeam(`@${B.name}, <@${A.id}>, @guest`, memberFinder(roster))).toEqual([
      { text: `<@${B.id}>`, name: B.name, company: 4 },
      { text: `<@${A.id}>`, name: A.name, company: 1 },
      { text: '@guest', name: '@guest', company: null },
    ])
    expect(readTeam(' , @a,, @b ').map((x) => x.text)).toEqual(['@a', '@b'])
    expect(readTeam(undefined)).toEqual([])
  })

  it('puts the pauldron before the mention in an application, and nothing without the roster', () => {
    const e = createEngine({ record: { domTechnicus: { team: `${A.name}, @guest` } } })
    expect(e.app(BY.domTechnicus, memberFinder(roster))).toContain(`> :Co1stFiredrakes: <@${A.id}>\n> @guest`)
    expect(e.app(BY.domTechnicus)).toContain(`> ${A.name}\n> @guest`)
  })
})
