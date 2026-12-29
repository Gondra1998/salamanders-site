import { describe, it, expect } from 'vitest'
import { ALL, BY, DIF_OF, DIFS, ROLE_ONLY, autoRow, OPS_REPORTS, reportOf, bindApplicant, bindCompany, bindDeathwatch, bindNitro, bindRoleRanks, createRules, msOf, offRow, opFull, provenBy } from './rules.js'
import { FOE, MISSIONS, RANK_TIER } from './catalogue.js'
import { createEngine } from './engine.js'

// Invented records only. The rules were also compared item by item with the standalone tool on a real record
// (outside the repo): every status and progress matched.
const NOW = new Date(2026, 11, 5, 12).getTime()
const rules = (record) => createRules(record, { now: () => NOW })

describe('the catalogue', () => {
  it('has unique item keys', () => {
    expect(new Set(ALL.map((a) => a.k)).size).toBe(ALL.length)
  })

  it('holds no Discord id or link', async () => {
    const text = JSON.stringify(await import('./catalogue.js'))
    expect(text).not.toMatch(/\d{17,20}/)
    expect(text).not.toMatch(/discord\.com/)
  })
})

describe('earned and superseded', () => {
  it('an item is earned when ticked; a counter item when counted', () => {
    const r = rules({ irae: { on: true }, dmCuprum: { n: 2 } })
    expect(r.status(BY.irae)).toBe('earned')
    expect(r.prog(BY.irae)).toBe(1)
    expect(r.status(BY.dmCuprum)).toBe('earned')
    expect(rules({ dmCuprum: { on: true } }).status(BY.dmCuprum)).toBe('open')
  })

  it('an earned accolade supersedes the ones it outranks, and the lower ones of its chain', () => {
    const r = rules({ immortalis: { on: true }, numquam: { on: true } })
    expect(r.status(BY.obsidio)).toBe('sup')
    expect(r.supBy(BY.obsidio).k).toBe('immortalis')
    expect(r.status(BY.aeternum)).toBe('sup') // after numquam in the ops chain
    expect(r.status(BY.irae)).toBe('open') // before it
  })
})

describe('Sergeant-at-Arms', () => {
  const row = (t) => BY.sgtArms.req.findIndex((x) => x.t?.startsWith(t))
  const [RANK, SGT] = [row('Rank-and-file'), row('All Sergeant')]
  const on = (record, i) => rules(record).rOn(BY.sgtArms, i)

  it('ticks rank-and-file from Battle Brother up', () => {
    expect(on({}, RANK)).toBe(false)
    expect(on({ rkScout: { on: true } }, RANK)).toBe(false)
    for (const k of ['rkBattleBrother', 'rkCompanyAncient']) expect(on({ [k]: { on: true } }, RANK)).toBe(true)
  })

  it('ticks the Sergeant qualifications from a full Sergeant card, or from that rank', () => {
    const r = Object.fromEntries(BY.rkSergeant.req.map((_, i) => [i, true]))
    expect(on({ rkSergeant: { r } }, SGT)).toBe(true)
    expect(on({ rkSergeant: { r: { ...r, 1: false } } }, SGT)).toBe(false)
    expect(on({ rkLieutenant: { on: true } }, SGT)).toBe(true)
    expect(on({ rkCompanyAncient: { on: true } }, SGT)).toBe(false)
  })
})

describe('rows other cards tick', () => {
  const met = (record, k, t) => {
    const i = BY[k].req.findIndex((x) => (x.t || x).startsWith(t))
    expect(i, t).toBeGreaterThan(-1)
    return rules(record).rOn(BY[k], i)
  }
  const on = (...keys) => Object.fromEntries(keys.map((k) => [k, { on: true }]))
  const all = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))

  it('counts the accolades of the own company', () => {
    const me = { _me: { co: 'co2' } }
    expect(met({ ...me, ...on('zulra') }, 'rkSergeant', 'At least one company')).toBe(false) // another company's
    expect(met({ ...on('filius') }, 'rkSergeant', 'At least one company')).toBe(false) // no company known
    expect(met({ ...me, ...on('filius') }, 'rkSergeant', 'At least one company')).toBe(true)
    expect(met({ ...me, ...on('filius', 'resilient') }, 'rkVeteranSergeant', 'Held each')).toBe(false)
    expect(met({ ...me, ...on('filius', 'resilient', 'shieldNocturne') }, 'rkVeteranSergeant', 'Held each')).toBe(false) // Warrior of Themis too (2026-12-25)
    expect(met({ ...me, ...on('filius', 'resilient', 'shieldNocturne', 'themis') }, 'rkVeteranSergeant', 'Held each')).toBe(true)
  })

  it('counts tours and a team with every operation; the event rows by hand', () => {
    // the Events are off the page (user, 2026-12-20): a row about events is ticked by hand, with its report
    const took = (k) => BY[k].req.findIndex((x) => x.t?.startsWith('Took part'))
    expect(met({ rkApothecary: { r: { [took('rkApothecary')]: true } } }, 'rkApothecary', 'Took part')).toBe(true)
    expect([autoRow(BY.rkApothecary.req[took('rkApothecary')]), BY.rkApothecaryBiologis.req[took('rkApothecaryBiologis')].links]).toEqual([false, 2])
    expect(met({ xenosbane: { n: 1 } }, 'art7', 'Deathwatch tour 1')).toBe(true)
    expect(met({ xenosbane: { n: 1 } }, 'art7', 'Deathwatch tour 2')).toBe(false)
    // a team of Company Dragonguard: its tracker marked earned, not its operations alone (Codex review 2026-12-19)
    const teams = { dgTeam2: { on: true }, dgTeam1: { m: all } }
    expect(met(teams, 'dragonguard', 'Team 2')).toBe(true)
    expect(met(teams, 'dragonguard', 'Team 1')).toBe(false)
    expect(rules(teams).rCnt(BY.dragonguard)).toBe(1) // not the Siege rows of the same name
  })

  it('takes a harder run, a Totalum, two classes, and three Eternal War classes', () => {
    expect(met(on('irae'), 'rkHelixAdept', 'Every operation')).toBe(true)
    expect(met(on('numquam'), 'rkJudiciarChaplain', 'Able to')).toBe(true)
    expect(met(on('reliquii'), 'reliquiiPrincipii', 'Primary')).toBe(true)
    expect(met(on('perPrincipii', 'proPrincipii'), 'rkEpistolary', 'Two classes')).toBe(false) // one class
    expect(met(on('perPrincipii', 'proSignifer'), 'rkEpistolary', 'Two classes')).toBe(true)
    expect(met({ ewClasses: { r: { 0: true, 1: true } } }, 'stormProven', 'Three classes')).toBe(false)
    expect(met({ ewClasses: { r: { 0: true, 1: true, 5: true } } }, 'stormProven', 'Three classes')).toBe(true)
    expect(met(on('ewClasses'), 'stormProven', 'Three classes')).toBe(true)
    expect(met(on('rkFiredrakesstCompany'), 'sgtArms', 'All Sergeant')).toBe(true) // as a Veteran Sergeant
  })
})

describe('progress', () => {
  it('counts ticked operations', () => {
    const half = Math.floor(MISSIONS.length / 2)
    const m = Object.fromEntries([...Array(half).keys()].map((i) => [i, true]))
    const r = rules({ numquam: { m } })
    expect(msOf(BY.numquam)).toHaveLength(MISSIONS.length)
    expect(r.prog(BY.numquam)).toBeCloseTo(half / MISSIONS.length)
    expect(r.status(BY.numquam)).toBe('prog')
  })

  it('a note alone makes an item in progress', () => {
    expect(rules({ numquam: { note: 'with the 3rd' } }).status(BY.numquam)).toBe('prog')
  })
})

// Phase 8.1: "In progress" is what the member did on the card, not what ranks and other accolades meet by themselves.
describe('in progress', () => {
  const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
  const status = (k, entry, others = {}) => rules({ ...others, [k]: entry }).status(BY[k])
  const all = (r, s) => ALL.filter((a) => r.status(a) === s).map((a) => a.k)
  const row = (k, find) => BY[k].req.findIndex(find)
  const links = row('rkBattleBrother', (x) => x.links)
  const who = row('rkSergeant', (x) => x.who)

  // the example of the Phase 6 audit: four cards begun, one rank and three accolades held
  const ops = (n) => ({ m: Object.fromEntries([...Array(n)].map((_, i) => [i, true])) })
  const held = {
    _me: { co: 'co3', coSince: '2025-01-01' },
    rkSergeant: { on: true, date: '2025-01-01' },
    ...Object.fromEntries(['proLegionarii', 'proSignifer', 'perLegionarii'].map((k) => [k, { on: true }])),
  }
  const sergeant = { ...held, irae: ops(5), numquam: ops(5), domLegionarii: ops(1), aeternum: ops(13) }

  it('names the four cards of the audit’s Sergeant, not the 31 that only ranks and accolades meet in part', () => {
    const r = rules(sergeant)
    expect(all(r, 'prog')).toEqual(['irae', 'numquam', 'aeternum', 'domLegionarii'])
    expect(all(r, 'prog').filter((k) => !BY[k].track && !BY[k].act)).toHaveLength(4) // the Profile's count
    expect([all(r, 'earned').length, all(r, 'passed').length, all(r, 'sup').length, all(r, 'legacy').length, all(r, 'open').length]).toEqual([4, 1, 0, 0, 204]) // the Events (AA:L among them) and It's also a Hammer off the page: no legacy card is left
    // how far each is, is another question: the same as before
    const pct = (k) => Math.round(r.prog(BY[k]) * 100)
    expect(['irae', 'aeternum', 'domLegionarii', 'domMinister', 'proTotalum', 'rkCompanyVeteran', 'rkHelixAdept'].map(pct)).toEqual([38, 100, 33, 33, 29, 50, 40])
    expect(ALL.filter((a) => r.prog(a) > 0 && r.prog(a) < 1 && r.status(a) === 'open')).toHaveLength(31)
    expect(r.prog(BY.perComperio)).toBe(0) // Peritus Legionarii is held, but the build has no class yet (phase 8.3)
  })

  it('is nothing on an empty record, with a rank from its role, or with accolades earned', () => {
    for (const record of [{}, null, { rkSergeant: { on: true } }, held]) expect(all(rules(record), 'prog')).toEqual([])
    expect(rules({ rkSergeant: { on: true } }).prog(BY.rkFiredrakesstCompany)).toBeGreaterThan(0)
  })

  it('is no card, whatever the rest of the record meets on it', () => {
    const every = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
    const rest = Object.fromEntries(ALL.map((a) => [a.k, { on: true, n: 9, date: '2020-01-01', m: every }]))
    for (const a of ALL) {
      const record = { ...rest, _me: { co: 'co1', coSince: '2020-01-01' }, _dm: { h: [{ mo: 'January', y: '2020', p: '40' }] } }
      delete record[a.k]
      expect([a.k, rules(record).status(a)]).not.toEqual([a.k, 'prog'])
    }
  })

  // what the page, the roles or an import leave behind without anything in it
  const EMPTY = {
    'no field': {},
    'a star': { pin: true },
    'not earned': { on: false },
    'the date and post of a former grant': { date: '2026-01-01', post: LINK },
    'a class': { cls: 'Tactical' },
    'empty objects': { m: {}, r: {}, pr: {}, l: {}, rl: {}, ll: {}, rs: {}, rn: {}, byCls: {}, cl_n: {} },
    'empty lists': { ll: { 0: [], 1: ['', ''] }, runs: [], mb: [] },
    'empty entries': { runs: [{}, { t: '', d: '', u: '', m: {}, l: {} }], mb: [{ w: '' }, { w: '', home: true }], byCls: { Tactical: {}, '': { m: {}, l: {}, team: '' } } },
    'empty texts': { team: '', note: ' ', u: '', l: { 0: '' }, rl: { 0: ' ' }, rs: { 0: '' }, rn: { 0: '' }, cl_n: { 0: '' } },
    'ticks taken back': { m: { 0: false }, r: { 0: false }, pr: { 0: false } },
    zeros: { n: 0, wave: 0, inc: 0, ops: 0, ft: 0, ev: 0, mis: 0, c0: 0 },
    'a proctor’s mark on an operation unticked since': { pr: { 0: true } },
  }
  it.each(Object.entries(EMPTY))('is no card with only %s', (_, entry) => {
    const r = rules(Object.fromEntries(ALL.map((a) => [a.k, entry])))
    expect(all(r, 'prog')).toEqual([])
  })

  const proctor = row('dracoPrimus', (x) => x.proctor)
  it.each([
    ['a ticked operation', 'numquam', { m: { 3: true } }],
    ['a finished report on an operation', 'numquam', { l: { 3: LINK } }],
    ['an unfinished one', 'numquam', { l: { 3: 'discord.com/' } }],
    ['a ticked requirement', 'finalTempering', { r: { 0: true } }],
    ['an older tick by hand on a row the rules meet', 'crux', { r: { 1: true } }, { irae: { on: true } }],
    ['a finished report on a requirement', 'finalTempering', { rl: { 0: LINK } }],
    ['an unfinished one on a requirement', 'finalTempering', { rl: { 0: 'h' } }],
    ['one of several reports', 'rkBattleBrother', { ll: { [links]: [LINK] } }],
    ['reports with gaps', 'rkBattleBrother', { ll: { [links]: ['', '', 'pending'] } }],
    ['a contest’s time, not confirmed', 'rkCompanyAncient', { rs: { 6: '25' }, r: {} }],
    ['a name that recommends', 'rkSergeant', { rn: { [who]: 'Test Brother Two' } }],
    ['the proctor’s name without the mark', 'dracoPrimus', { rn: { [proctor]: 'Test Brother Two' } }],
    ['a report on a proctor’s row', 'dracoPrimus', { rl: { [proctor]: LINK } }],
    ['the team', 'numquam', { team: 'Test Brother Two' }],
    ['the one report of a card without rows', 'obsidio', { u: 'pending' }],
    ['a note an older record brought', 'numquam', { note: 'with the 3rd' }],
    ['a step counted', 'libWarp', { cm: 1 }],
    ['a count that is no progress', 'ardens', { wave: 3 }],
    ['a link of a counter', 'armOmni', { cl_rev: { 0: 'pending' } }],
    ['a brother helped, only named', 'domMinister', { mb: [{ w: 'Test Brother Two', home: true }] }],
    ['a class’s operations, filed away', 'soloOps', { cls: 'Heavy', byCls: { Tactical: { m: { 0: true } } } }],
    ['a team’s members', 'dgTeam2', { team: 'Test Brother Two' }],
    ['a run on a card no longer marked earned', 'numquam', { on: false, runs: [{ t: 'Test Brother Two', d: '2026-01-01' }], n: 1 }],
    ['runs counted without one on file', 'irae', { n: 2 }],
  ])('is a card with %s', (_, k, entry, others) => {
    expect(status(k, entry, others)).toBe('prog')
  })

  it('ends with the last thing taken back, and leaves what the rules meet', () => {
    const others = { irae: { on: true } }
    const before = rules(others).prog(BY.crux)
    expect(before).toBeGreaterThan(0)
    expect(status('crux', { r: { 16: true } }, others)).toBe('prog')
    expect(status('crux', { r: {} }, others)).toBe('open')
    expect(rules({ ...others, crux: { r: {} } }).prog(BY.crux)).toBe(before)
  })

  it('comes after earned, superseded and former', () => {
    expect(status('numquam', { ...ops(3), on: true })).toBe('earned')
    expect(status('obsidio', { u: LINK }, { immortalis: { on: true } })).toBe('sup')
    expect(status('rkBattleBrother', { r: { 0: true } }, { rkSergeant: { on: true } })).toBe('passed')
  })

  it('counts a tracker and a class on its own card only', () => {
    const r = rules({ dgTeam1: ops(13), dgTeam2: { on: true }, iraeSignifer: ops(2) })
    expect(all(r, 'prog')).toEqual(['iraeSignifer', 'dgTeam1'])
    expect(r.prog(BY.dragonguard)).toBeGreaterThan(0)
  })
})

describe('requirements that tick themselves', () => {
  const ownTotalum = BY.rkBattleBrother.req.findIndex(
    (x) => x.all === 'proTotalum' || [].concat(x.all).includes('proTotalum'),
  )

  it('a Totalum meets a "Totalum or N class accolades" line alone', () => {
    expect(ownTotalum).toBeGreaterThan(-1)
    expect(rules({ proTotalum: { on: true } }).rOn(BY.rkBattleBrother, ownTotalum)).toBe(true)
    expect(rules({}).rOn(BY.rkBattleBrother, ownTotalum)).toBe(false)
  })

  it('a rank held long enough meets a "held for N days" line, and a fresh one does not', () => {
    const i = BY.rkSergeant.req.findIndex((x) => (x.held || x.min) && x.days === 14)
    expect(rules({ rkBattleBrother: { on: true, date: '2026-11-01' } }).rOn(BY.rkSergeant, i)).toBe(true)
    expect(rules({ rkBattleBrother: { on: true, date: '2026-12-01' } }).rOn(BY.rkSergeant, i)).toBe(false)
    expect(rules({ rkBattleBrother: { on: true } }).rOn(BY.rkSergeant, i)).toBe(false)
  })

  it('every rank line "Hold the rank of X or higher" ticks from X or any higher rank', () => {
    const rows = ALL.flatMap((a) =>
      (a.req || []).map((x, i) => [a, i, x]).filter(([, , x]) => x.rank && /or higher\.$/.test(x.t)),
    )
    expect(rows.length).toBe(13)
    for (const [a, i, x] of rows) {
      expect(RANK_TIER[x.min], a.k).toBeGreaterThan(RANK_TIER.rkBattleBrother)
      expect(rules({ rkCompanyAncient: { on: true } }).rOn(a, i), a.k).toBe(true)
      expect(rules({ rkBattleBrother: { on: true } }).rOn(a, i), a.k).toBe(false)
    }
  })

  it('ticks "2 full Tyranid / Chaos operations" from the ticked operations of each enemy', () => {
    const rows = BY.domSpeculatores.req.map((x, i) => [x.foe, i]).filter(([foe]) => foe)
    const at = (name) => MISSIONS.findIndex(([n]) => n === name)
    const ticked = (...names) => ({ domSpeculatores: { m: Object.fromEntries(names.map((n) => [at(n), true])) } })
    const on = (record) => rows.map(([foe, i]) => [foe, rules(record).rOn(BY.domSpeculatores, i)])
    expect(on(ticked('Inferno', 'Reliquary', 'Ballistic Engine', 'Obelisk'))).toEqual([
      ['Tyranid', true],
      ['Chaos', true],
    ])
    expect(on(ticked('Inferno', 'Decapitation', 'Ballistic Engine', 'Obelisk'))).toEqual([
      ['Tyranid', true],
      ['Chaos', false],
    ])
  })

  it('a ticked line counts even when its accolades are not held', () => {
    expect(rules({ rkSergeant: { r: { 0: true } } }).rOn(BY.rkSergeant, 0)).toBe(true)
  })
})

describe('rank', () => {
  it('is the highest earned rank tier', () => {
    expect(rules({}).topRank()).toBeNull()
    expect(rules({ rkScout: { on: true }, rkSergeant: { on: true } }).topRank().k).toBe('rkSergeant')
  })
})

it('never writes the record it reads', () => {
  const record = Object.freeze({})
  const r = rules(record)
  for (const a of ALL) r.status(a)
  expect(record).toStrictEqual({})
})

it('a required accolade is met by a held higher one that replaces it (Wise Shield: Immortalis Vigili for Solituus)', () => {
  const r = rules({ immortalis: { on: true } })
  const i = BY.wiseShield.req.findIndex((x) => x.a?.includes('immsolo'))
  expect(r.rOn(BY.wiseShield, i)).toBe(true)
  expect(rules({ mors: { on: true } }).rOn(BY.wiseShield, i)).toBe(false) // a lower one does not
})

it('ticks rank and accolade requirements that were text only (Wise Shield, Warp Harvester, Master of Arms)', () => {
  const at = (k, t) => BY[k].req.findIndex((x) => (x.t || x).startsWith(t))
  const vet = at('wiseShield', 'Firedrake Veteran')
  expect(rules({ rkFiredrakesstCompany: { on: true, date: '2026-08-01' } }).rOn(BY.wiseShield, vet)).toBe(true)
  expect(rules({ rkFiredrakesstCompany: { on: true, date: '2026-11-01' } }).rOn(BY.wiseShield, vet)).toBe(false) // not 3 months
  const warp = at('apoWarp', 'Hold the rank')
  expect(rules({ rkCodicier: { on: true } }).rOn(BY.apoWarp, warp)).toBe(true)
  expect(rules({ rkLexicanium: { on: true, date: '2026-11-01' } }).rOn(BY.apoWarp, warp)).toBe(true)
  expect(rules({ rkLexicanium: { on: true, date: '2026-12-01' } }).rOn(BY.apoWarp, warp)).toBe(false) // not 14 days
  expect(rules({ sgtArms: { on: true } }).rOn(BY.masterArms, at('masterArms', 'Sergeant at Arms'))).toBe(true)
})

it('counts "Held Battle Brother for at least 2 weeks" from Battle Brother or any higher rank', () => {
  const keys = ['rkSergeant', 'rkJudiciarChaplain', 'rkHelixAdept', 'rkTechAdept', 'rkLexicanium']
  for (const k of keys) {
    const i = BY[k].req.findIndex((x) => /^Held (the )?Battle Brother/.test(x.t || ''))
    expect(i, k).toBeGreaterThanOrEqual(0)
    expect(rules({ rkCompanyAncient: { on: true, date: '2026-08-01' } }).rOn(BY[k], i), k).toBe(true) // a higher rank
    expect(rules({ rkBattleBrother: { on: true, date: '2026-08-01' } }).rOn(BY[k], i), k).toBe(true)
    expect(rules({ rkBattleBrother: { on: true, date: '2026-12-05' } }).rOn(BY[k], i), k).toBe(false) // not 2 weeks
    expect(rules({ rkScout: { on: true, date: '2026-08-01' } }).rOn(BY[k], i), k).toBe(false) // a lower rank
    expect(rules({ rkCompanyAncient: { on: true } }).rOn(BY[k], i), k).toBe(false) // still needs a date
  }
})

it('ticks "Proctor witnessed a full Chaos / Tyranid operation" from operations marked With proctor', () => {
  const at = (foe) => BY.dracoPrimus.req.findIndex((x) => x.proctor === foe)
  const chaos = MISSIONS.findIndex(([n]) => n === 'Obelisk')
  const nid = MISSIONS.findIndex(([n]) => n === 'Inferno')
  const r = rules({ dracoPrimus: { m: { [chaos]: true, [nid]: true }, pr: { [chaos]: true } } })
  expect(r.rOn(BY.dracoPrimus, at('Chaos'))).toBe(true)
  expect(r.rOn(BY.dracoPrimus, at('Tyranid'))).toBe(false) // ticked, but not witnessed
  // a proctor mark on an operation no longer ticked counts for nothing
  expect(rules({ dracoPrimus: { pr: { [chaos]: true } } }).rOn(BY.dracoPrimus, at('Chaos'))).toBe(false)
  for (const k of ['obluctor', 'dracoPrimus', 'art3']) expect(BY[k].req.filter((x) => x.proctor), k).toHaveLength(2)
})

describe('provenBy (the roles, Earned by)', () => {
  it('a role proves its own honour', () => {
    expect([...provenBy(['irae'])]).toContain('irae')
  })

  it('a higher rung proves what it outranks and the lower rungs of its chain', () => {
    const p = provenBy(['immortalis', 'irae'])
    expect(p.has('obsidio')).toBe(true)
    expect(p.has('numquam')).toBe(true) // after irae in the ops chain
  })

  it('without ladders a higher rung proves only itself, a Totalum still its parts', () => {
    const p = provenBy(['immortalis', 'irae', 'proTotalum'], { ladders: false })
    for (const k of ['obsidio', 'mors', 'numquam', 'punctum']) expect(p.has(k)).toBe(false)
    expect(p.has('irae')).toBe(true)
    expect(p.has('proLegionarii')).toBe(true)
  })

  it('a Totalum proves every class accolade of its kind, and nothing of another kind', () => {
    const p = provenBy(['proTotalum'])
    expect(p.has('proLegionarii')).toBe(true)
    expect(p.has('perLegionarii')).toBe(false)
    // keys that only start alike, and a Peritus honour the Totalum does not ask for
    for (const k of ['probatus', 'provocatio']) expect(p.has(k)).toBe(false)
    expect(provenBy(['perTotalum']).has('perComperio')).toBe(false)
    expect(provenBy(['domTotalum']).has('domMinister')).toBe(true)
    // Vigilia Mortis is the Deathwatch's Totalum: its five accolades and the five Oaths
    const dw = provenBy(['vigilia'])
    for (const k of ['purgatus', 'tresVictoriae', 'castellan', 'xenopurge', 'xenosbane']) expect(dw.has(k)).toBe(true)
    for (const k of ['ictus', 'decretum', 'ruptura', 'provocatio', 'venatio']) expect(dw.has(k)).toBe(true)
    expect(dw.size).toBe(11)
  })

  it('a rank proves only itself, and an unknown key nothing', () => {
    expect([...provenBy(['rkSergeant', 'nope'])]).toStrictEqual(['rkSergeant'])
  })
})

describe('role-only ranks', () => {
  it('are the Legion Command and High Command ranks', () => {
    expect(ROLE_ONLY).toContain('rkChapterMaster')
    expect(ROLE_ONLY).toContain('rkMasteroftheForge')
    expect(ROLE_ONLY).not.toContain('rkCaptain')
  })

  it('follow the Discord roles, whatever the record says', () => {
    const record = { rkChapterMaster: { on: true, date: '2026-01-01' }, rkPyreGuard: {}, rkCaptain: { on: true } }
    bindRoleRanks(record, new Set(['rkPyreGuard']))
    expect(record.rkChapterMaster).toEqual({ date: '2026-01-01' })
    expect(record.rkPyreGuard.on).toBe(true)
    expect(record.rkCaptain.on).toBe(true)
  })
})

describe('bindApplicant', () => {
  it('signs with a mention of the Discord account, over a typed name', () => {
    const record = { _me: { applicant: '@Typed', co: 'co3' } }
    bindApplicant(record, '200000000000000001')
    expect(record._me).toStrictEqual({ applicant: '<@200000000000000001>', co: 'co3' })
  })

  it('leaves the record alone without a usable id', () => {
    const record = { _me: { applicant: '@Typed' } }
    for (const id of [undefined, null, '', 'x1']) bindApplicant(record, id)
    expect(record._me).toStrictEqual({ applicant: '@Typed' })
  })
})

describe('bindNitro', () => {
  it('follows the Discord account: Nitro only, not Basic; unknown keeps the record', () => {
    const record = { _me: {} }
    bindNitro(record, 2)
    expect(record._me.nitro).toBe(true)
    bindNitro(record, null)
    expect(record._me.nitro).toBe(true)
    bindNitro(record, 3)
    expect(record._me.nitro).toBe(false)
  })

  it('keeps Nitro the member said they have', () => {
    const record = { _me: { nitro: true, nitroSaid: true } }
    bindNitro(record, 0)
    expect(record._me.nitro).toBe(true)
  })
})

describe('bindDeathwatch', () => {
  it('follows the Deathwatch roles, and keeps the record when the roles are unknown', () => {
    const record = { _me: { co: 'co1' } }
    bindDeathwatch(record, true)
    expect(record._me).toStrictEqual({ co: 'co1', dw: true })
    bindDeathwatch(record, undefined)
    expect(record._me.dw).toBe(true)
    bindDeathwatch(record, false)
    expect(record._me.dw).toBe(false)
  })
})

describe('bindCompany', () => {
  it('follows the Discord role, and drops the date of the company before', () => {
    const record = { _me: { co: 'co2', coSince: '2025-01-01', cmd: '@x' } }
    bindCompany(record, 3)
    expect(record._me).toStrictEqual({ co: 'co3', cmd: '@x' })
  })

  it('keeps the date while the company is the same, and the record while no role is known', () => {
    const record = { _me: { co: 'co3', coSince: '2025-01-01' } }
    for (const n of [3, undefined, 99]) bindCompany(record, n)
    expect(record._me).toStrictEqual({ co: 'co3', coSince: '2025-01-01' })
  })

  it('takes an imported company away where the roles were read and name none, and keeps what was ticked', () => {
    const record = { _me: { co: 'co5', coSince: '2025-01-01', cmd: '@x' }, rkCompanyChampion: { r: { 25: true } } }
    bindCompany(record, null)
    expect(record).toStrictEqual({ _me: { cmd: '@x' }, rkCompanyChampion: { r: { 25: true } } })
    bindCompany(record, null)
    expect(record._me).toStrictEqual({ cmd: '@x' })
  })
})

it('knows the ranks passed on the way to a held one, and where the way is not certain, and reads no kept Service Record', () => {
  const by = (record, k) => rules(record).passedBy(BY[k])?.k ?? null
  const held = (k) => ({ [k]: { on: true } })
  // the chain of "Previous rank", down to Battle Brother
  expect(by(held('rkCaptain'), 'rkLieutenant')).toBe('rkCaptain')
  expect(by(held('rkCaptain'), 'rkVeteranSergeant')).toBe('rkCaptain')
  expect(by(held('rkCaptain'), 'rkSergeant')).toBe('rkCaptain')
  expect(by(held('rkCodicier'), 'rkLexicanium')).toBe('rkCodicier')
  expect(by(held('rkCodicier'), 'rkBattleBrother')).toBe('rkCodicier')
  // not back from Battle Brother to Scout, nor to Recruit
  expect(by(held('rkCaptain'), 'rkScout')).toBeNull()
  expect(by(held('rkCaptain'), 'rkRecruit')).toBeNull()
  expect(by(held('rkScout'), 'rkRecruit')).toBeNull()
  // the Scout Sergeant came through the Scouts, not as a Battle Brother
  expect(by(held('rkScoutSergeant'), 'rkScout')).toBe('rkScoutSergeant')
  expect(by(held('rkScoutSergeant'), 'rkBattleBrother')).toBeNull()
  // no "Previous rank": only Battle Brother is certain; a kept Service Record (off the page, user 2026-12-20) counts for nothing
  expect(by(held('rkFiredrakesstCompany'), 'rkBattleBrother')).toBe('rkFiredrakesstCompany')
  expect(by(held('rkFiredrakesstCompany'), 'rkSergeant')).toBeNull()
  const marked = { ...held('rkFiredrakesstCompany'), _sr: { l: [{ k: 'rkSergeant', from: '2025-06-01' }] } }
  expect(by(marked, 'rkSergeant')).toBeNull()
  expect(rules(marked).status(BY.rkSergeant)).toBe('open')
  // a rank held is held, not passed; a higher one is not passed
  expect(by(held('rkCaptain'), 'rkCaptain')).toBeNull()
  expect(by(held('rkSergeant'), 'rkCaptain')).toBeNull()
})

describe('the operations a Discord count row finds on the cards (opsCount)', () => {
  // a message id posted on a given day (the id carries its time), and its link in the operations-reports channel
  const id = (day, n = 0) => ((BigInt(new Date(day + 'T12:00').getTime() - 1420070400000) << 22n) + BigInt(n)).toString()
  const at = (day, n = 0) => `https://discord.com/channels/900000000000000001/${OPS_REPORTS}/${id(day, n)}`
  const op = (name) => MISSIONS.findIndex(([m]) => m === name)
  const row = (k) => BY[k].req.find((x) => x?.opsBy)
  const lex = row('rkLexicanium') // 10 Chaos on Ruthless or higher, since Battle Brother

  it('reads the day from a Discord link, and names a difficulty for every card with operations it can', () => {
    expect(new Date(reportOf(at('2026-03-04')).at).toISOString().slice(0, 10)).toBe('2026-03-04')
    // one message however its link is written; any other channel, a picture or a page is no report
    const same = [at('2026-03-04', 7), ` https://ptb.discordapp.com/channels/900000000000000001/${OPS_REPORTS}/${id('2026-03-04', 7)}?x=1 `]
    expect(same.map((u) => reportOf(u).id)).toEqual([id('2026-03-04', 7), id('2026-03-04', 7)])
    const not = [
      `https://discord.com/channels/900000000000000001/900000000000000002/${id('2026-03-04')}`, // another channel
      'https://example.com/a',
      at('2026-03-04').replace('https', 'http'),
      at('2026-03-04') + ' and more',
      '',
      at('2026-03-04').replace('discord.com', 'other.discord.com'), // a host Discord does not use
      at('2026-03-04').replace('discord.com', 'discord.com.evil.example'),
      at('2026-03-04') + '/extra', // more path after the message
      at('2026-03-04').replace('/channels/900000000000000001/', '/channels/9/'),
    ]
    expect(not.map(reportOf)).toEqual(Array(not.length).fill(null))
    expect([at('2026-03-04') + '/', at('2026-03-04') + '#x', at('2026-03-04').replace('discord.com', 'www.discord.com')].map((u) => !!reportOf(u))).toEqual([true, true, true])
    expect([DIFS[DIF_OF.irae], DIFS[DIF_OF.iraeTechnicus], DIFS[DIF_OF.aeternum], DIFS[DIF_OF.castellan]]).toEqual(['Absolute', 'Absolute', 'Lethal', 'Substantial'])
    // a Siege the card also asks for is no operation: its difficulty does not lower the card's
    expect(['dgTeam1', 'drakeHunter', 'tresVictoriae', 'perComperio', 'armPraeceptor'].map((k) => DIFS[DIF_OF[k]])).toEqual(Array(5).fill('Absolute'))
    expect(ALL.filter((a) => a.opsBy).length).toBe(0) // the field sits on rows only
    expect(ALL.flatMap((a) => (a.req || []).filter((x) => x?.opsBy)).length).toBe(6)
    // only on a row Discord counts; an enemy the operations have, a difficulty, a card or a day to count from
    for (const x of ALL.flatMap((a) => (a.req || []).filter((y) => y?.opsBy))) {
      const { n, foe, dif, since } = x.opsBy
      expect([x.discord, n > 0, !foe || Object.values(FOE).includes(foe), !dif || DIFS.includes(dif), !since || !!BY[since] || /^\d{4}-\d{2}-\d{2}$/.test(since)], x.t).toEqual([1, true, true, true, true])
    }
  })

  it('counts each Chaos report once, from cards hard enough, since the rank; mixed operations never', () => {
    const a = at('2026-05-02', 1), b = at('2026-05-03', 2), old = at('2026-01-02', 3), mixed = at('2026-05-04', 4)
    const r = createRules({
      rkBattleBrother: { on: true, date: '2026-04-01' },
      irae: { l: { [op('Reliquary')]: a, [op('Inferno')]: at('2026-05-05', 5), [op('Vox Liberatis')]: mixed } },
      iraeTechnicus: { runs: [{ id: 'x', l: { [op('Obelisk')]: b } }], l: { [op('Reliquary')]: a } }, // a again on the same operation, another card: once
      domLegionarii: { l: { [op('Fall of Atreus')]: old } }, // before Battle Brother
      castellan: { l: { [op('Reliquary')]: at('2026-05-06', 6) } }, // Substantial: not hard enough
    })
    const c = r.opsCount(lex)
    expect([c.n, c.need, c.undated, c.list.map((o) => o.op).sort()]).toEqual([2, 10, false, ['Obelisk', 'Reliquary']])
    // a link to another channel, or the same report written another way, adds none
    const more = createRules({
      rkBattleBrother: { on: true, date: '2026-04-01' },
      irae: { l: { [op('Reliquary')]: a } },
      domLegionarii: { l: { [op('Reliquary')]: a.replace(OPS_REPORTS, '900000000000000002') } }, // on two operations it would be a twin (Codex 16)
      numquam: { l: { [op('Reliquary')]: a.replace('https://discord.com', 'https://canary.discord.com') + '/' } },
    })
    expect(more.opsCount(lex).n).toBe(1)
    // no enemy, difficulty or date asked: every operation counts, the mixed one and Castellan's too (the Apothecary's 75)
    expect(r.opsCount(row('rkApothecary')).n).toBe(6)
    // every card with operations names its difficulty now (`dif` where its text does not: Probatus, Obluctor; the class Peritus have no operations since 2026-12-28)
    expect(ALL.filter((x) => x.ms && !(x.k in DIF_OF)).map((x) => x.k)).toEqual([])
    expect(['probatus', 'obluctor'].map((k) => DIFS[DIF_OF[k]])).toEqual(Array(2).fill('Absolute'))
    // an operation the card does not list (a record may hold one: an import) is not on it, and counts nowhere
    const off = MISSIONS.findIndex(([m], i) => FOE[m] === 'Chaos' && !msOf(BY.perComperio).includes(i))
    expect(off).toBeGreaterThanOrEqual(0)
    expect(createRules({ rkBattleBrother: { on: true, date: '2026-04-01' }, perComperio: { l: { [off]: a } } }).opsCount(lex).n).toBe(0)
  })

  it('counts every report while the rank has no date, and says so', () => {
    const r = createRules({ rkBattleBrother: { on: true }, irae: { l: { [op('Reliquary')]: at('2020-05-02') } } })
    expect([r.opsCount(lex).n, r.opsCount(lex).undated]).toEqual([1, true])
    // ten of them still tick nothing: which came after the rank is unknown
    const ten = createRules({ rkBattleBrother: { on: true }, irae: { l: Object.fromEntries(['Reliquary', 'Obelisk', 'Vortex', 'Fall of Atreus'].map((m, n) => [op(m), at('2026-05-02', n)])) } })
    const many = createRules({ rkBattleBrother: { on: true }, ...Object.fromEntries(ALL.filter((a) => DIF_OF[a.k] >= 3 && a.ms).slice(0, 10).map((a, n) => [a.k, { l: { [op('Reliquary')]: at('2026-05-02', n + 10) } }])) })
    expect([ten.opsCount(lex).n, many.opsCount(lex).n, many.refOk(lex)]).toEqual([4, 10, false])
    many.S('rkBattleBrother').date = '2026-04-01'
    expect(many.refOk(lex)).toBe(true)
  })
})

describe('opFull: the enemy rows must still fit', () => {
  const of = (foe) => MISSIONS.map((_, i) => i).filter((i) => FOE[MISSIONS[i][0]] === foe)
  const ticks = (list) => ({ m: Object.fromEntries(list.map((i) => [i, true])) })
  const [ty, ch] = [of('Tyranid'), of('Chaos')]
  const none = MISSIONS.map((_, i) => i).filter((i) => !FOE[MISSIONS[i][0]])

  it('keeps an exact quota (Dominus: 2 + 2 of 4)', () => {
    const a = BY.domLegionarii
    const t = ty.filter((i) => msOf(a).includes(i))
    expect(opFull(a, ticks(t.slice(0, 2)), t[2])).toBe(true)
    expect(opFull(a, ticks(t.slice(0, 1)), t[1])).toBe(false)
  })

  it('leaves the one free place of 4 + 4 of 9 to either enemy or none (Mechadendrite Praeceptor)', () => {
    const a = BY.armPraeceptor
    expect(opFull(a, ticks(ty.slice(0, 4)), ty[4])).toBe(false) // a fifth Tyranid
    expect(opFull(a, ticks(ty.slice(0, 5)), ty[5])).toBe(true) // a sixth leaves no room for four Chaos
    expect(opFull(a, ticks(ty.slice(0, 5)), none[0])).toBe(true) // nor does an operation of no enemy
    expect(opFull(a, ticks([...ty.slice(0, 4), ...ch.slice(0, 4)]), none[0])).toBe(false)
  })
})

describe('Mechadendrite Praeceptor counts the builds of Peritus Comperio', () => {
  const comperio = (...cls) => ({ perComperio: { on: true, n: cls.length, runs: cls.map((c) => ({ cls: c })) } })
  const held = { perLegionarii: { on: true }, perPrincipii: { on: true }, perSagittarii: { on: true } }
  const rows = (record) => [2, 3].map((i) => createRules(record).autoOn(BY.armPraeceptor, i))

  it('meets both rows with three builds and the Peritus of their classes', () => {
    expect(rows({ ...held, ...comperio('Tactical', 'Heavy', 'Sniper') })).toEqual([true, true])
    expect(rows({ ...held, ...comperio('Tactical', 'Heavy') })).toEqual([false, false])
    expect(rows({ ...held, ...comperio('Tactical', 'Heavy', 'Vanguard') })).toEqual([false, true]) // no Peritus Speculatores
  })
})

// A company's own requirements replace the Legion's for its members (user, 2026-12-28): Company Champion and Ancient
describe("a company's own requirements (only)", () => {
  const a = BY.rkCompanyChampion
  const rows = (co) => a.req.flatMap((x, i) => (offRow(a, i, createRules(co ? { _me: { co } } : {}).S) ? [] : [x.only || 0]))
  it("count the Legion's rows for a member of another company or none, and only their own for theirs", () => {
    for (const co of [undefined, 'co3']) expect(new Set(rows(co))).toEqual(new Set([0]))
    expect(new Set(rows('co1'))).toEqual(new Set([1]))
    expect(new Set(rows('co5'))).toEqual(new Set([5]))
  })
  it('make up the progress of that member alone', () => {
    const own = a.req.flatMap((x, i) => (x.only === 5 ? [i] : []))
    const r = createRules({ _me: { co: 'co5' }, [a.k]: { r: Object.fromEntries(a.req.map((_, i) => [i, true])) } })
    expect(r.rAll(a)).toBe(own.length)
    expect(createRules({ [a.k]: {} }).rAll(a)).toBe(a.req.filter((x) => !x.only && !x.gone).length) // gone: no longer asked
  })
})

// a row no longer asked (gone) keeps its place, and counts, posts and shows for no one (user, 2026-12-28)
it('counts and posts no row that is gone, ticked or not', () => {
  for (const k of ['rkCompanyChampion', 'rkCompanyAncient']) {
    const a = BY[k]
    const i = a.req.findIndex((x) => x.gone)
    expect(i, k).toBe(5)
    const on = createRules({ [k]: { r: { [i]: true } } })
    expect([on.rCnt(a), on.status(a)]).toEqual([0, 'open'])
    expect(createEngine({ record: { [k]: { r: { [i]: true } } } }).app(a)).not.toContain("Your company's own requirements")
  }
})
