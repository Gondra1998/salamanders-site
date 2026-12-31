import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createEngine } from './engine'
import { ALL, BY, createRules, hasRibbon, msOf, opTwins } from './rules'
import { POSTS } from './posts'
import { CLASSES, MISSIONS } from './catalogue'
import { missingLinks, nextStep } from './next'
import { FOREIGN, splitMessage } from './discord'
import { LINKS } from './links'

// Invented ids only. The engine is generated from the standalone tool (golden-checked there); these guard the seams.
describe('docket engine', () => {
  // Every member's ribbons are drawn from these patterns. Moving items between tabs must not change them: this fingerprint
  // changes only when a pattern does. Update it only for a ribbon change made on purpose: a removed card, or a new one (listed in ADDED in engine.js).
  it('keeps every ribbon pattern as it was', () => {
    const { RIBG } = createEngine({ record: {} })
    const print = createHash('sha256')
      .update(JSON.stringify(Object.entries(RIBG).sort()))
      .digest('hex')
      .slice(0, 16)
    expect(print).toBe('fda51a1f2ae728af') // the sixteen layouts, the class families and the tabs' own colours of 2026-12-20 (user); + the Final Vault's companies and events, Medica Ignis's Forging Trials (2026-12-22, the others unchanged); + Warrior of Themis (2026-12-25, the others unchanged)
  })

  // Codex review, 2026-12-20: a rank shows its line in the field and its step in the stripes and the gold, all outside the
  // centre, where its icon sits; a higher step in a line never wears less gold or fewer stripes
  it('draws each rank by its line and step, the centre plain', () => {
    const { RIBG } = createEngine({ record: {} })
    const ranks = ALL.filter((a) => a.track === 3 && RIBG[a.k] && !/^rkCo[2-7]/.test(a.k))
    expect(ranks.length).toBe(36)
    for (const a of ranks) {
      const bands = RIBG[a.k].split(',').map((st) => st.split(' '))
      expect(bands.some(([, f, to]) => parseFloat(f) <= 37 && parseFloat(to) >= 50), a.k).toBe(true)
    }
    const gold = (k) => RIBG[k].split(',').filter((st) => st.startsWith('#d4a83a')).length
    const stripes = (k) => RIBG[k].split(',').length
    for (const line of [['rkBattleBrother', 'rkSergeant', 'rkVeteranSergeant', 'rkLieutenant'], ['rkJudiciarChaplain', 'rkCompanyChaplain', 'rkReclusiarchChaplain'], ['rkHelixAdept', 'rkApothecary', 'rkApothecaryBiologis'], ['rkLexicanium', 'rkCodicier', 'rkEpistolary']])
      for (let j = 1; j < line.length; j++) {
        expect(gold(line[j]) >= gold(line[j - 1]) && stripes(line[j]) >= stripes(line[j - 1]), line[j]).toBe(true)
        expect(RIBG[line[j]]).not.toBe(RIBG[line[j - 1]])
      }
  })

  // user, 2026-12-20: the accolades by class wear their family's band with the class's colour either side of the centre (the
  // device covers the centre), the same in each family; the Totalum wears all seven, Technicus's black under the device
  it('shows a family by class on its ribbons, and the Totalum as all of them', () => {
    const { RIBG } = createEngine({ record: {} })
    const centre = (g) => g.split(',')[3].split(' ')[0]
    const rest = (g) => g.split(',').filter((_, j) => ![2, 3, 4, 6, 7, 8].includes(j)).join(',') // both stripes and their pinstripes apart (bone round Technicus's black)
    for (const f of ['pro', 'per', 'dom']) {
      const ribs = CLASSES.map(([, l]) => RIBG[f + l])
      expect(new Set(ribs.map(rest)).size).toBe(1)
      expect(new Set(ribs.map(centre)).size).toBe(7)
      expect(new Set(RIBG[f + 'Totalum'].split(',').map((st) => st.split(' ')[0]))).toEqual(new Set([...ribs.map(centre), ...ribs[0].split(',').map((st) => st.split(' ')[0]), '#d4a83a', '#16130f']))
    }
    expect(CLASSES.map(([, l]) => centre(RIBG['pro' + l]))).toEqual(CLASSES.map(([, l]) => centre(RIBG['dom' + l])))
    for (const g of ['pro', 'per', 'dom'].flatMap((f) => [...CLASSES.map(([, l]) => f + l), f + 'Totalum']).map((k) => RIBG[k])) {
      const mid = g.split(',').find((st) => { const [, f, to] = st.split(' '); return parseFloat(f) <= 39 && parseFloat(to) >= 61 })
      expect(mid, g).toBeTruthy() // one band runs under the whole device (39 % to 61 %)
    }
  })

  // user, 2026-12-20: no ribbon a dark block or a pale one, and none worn twice (the company ribbons are the pauldron's, apart)
  it('keeps black and white in bounds on every ribbon, and gives each its own', () => {
    const { RIBG } = createEngine({ record: {} })
    const share = (g, col) =>
      g.split(',').reduce((n, st) => {
        const [c, f, to] = st.trim().split(' ')
        return c === col ? n + parseFloat(to) - parseFloat(f) : n
      }, 0)
    const ribs = Object.entries(RIBG).filter(([k]) => !k.startsWith('_') && !/^rkCo[2-7]/.test(k))
    const free = ribs.filter(([k]) => !k.startsWith('rk')) // the ranks wear their line's colour, drawn by hand (RANK_RIB)
    const over = (dark, light) =>
      free.filter(([, g]) => share(g, '#16130f') > dark || share(g, '#f1f1ec') > light || share(g, '#e6dcc2') > light)
    // a tracker (track 1) wears no ribbon (hasRibbon): its pattern is never drawn (the Final Vault's 1st Company, in the Apothecarion's white)
    expect(over(90, 65).filter(([k]) => !BY[k] || hasRibbon(BY[k])).map(([k]) => k)).toEqual([])
    // the tight bounds on nearly all: where a palette runs short of them, the next bounds
    expect(over(60, 35).length).toBeLessThan(free.length / 15)
    expect(new Set(ribs.map(([, g]) => g)).size).toBe(ribs.length)
  })

  it('ticks Dominus by its class Reliquii or by Reliquii Totalum, and Totalum by all seven', () => {
    const row = BY.domSignifer.req.findIndex((x) => x.a?.includes('reliquiiSignifer'))
    const on = (record) => createRules(record).rOn(BY.domSignifer, row)
    expect([on({}), on({ reliquiiSignifer: { on: true } }), on({ reliquii: { on: true } })]).toEqual([false, true, true])
    const six = Object.fromEntries(BY.reliquii.req[0].a.slice(1).map((k) => [k, { on: true }]))
    expect(createRules(six).rOn(BY.reliquii, 0)).toBe(false)
    expect(createRules({ ...six, reliquiiLegionarii: { on: true } }).rOn(BY.reliquii, 0)).toBe(true)
  })

  // Codex 01 (2026-12-29): one report with a slash or a query added ticked a second operation and made the card ready
  it('counts one report on one operation only, however its link is written: progress, quota, step and post', () => {
    const U = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
    const ms = msOf(BY.domLegionarii).slice(0, BY.domLegionarii.need) // as many as it needs: a twin leaves it one short
    const own = (i) => U.replace(/3$/, String(10 + i))
    for (const again of [U + '/', U + '?x=1', ' ' + U.replace('discord.com', 'Discord.com')]) {
      const l = Object.fromEntries(ms.map((i) => [i, own(i)]))
      const [a, b] = ms
      Object.assign(l, { [a]: U, [b]: again })
      const record = { domLegionarii: { m: Object.fromEntries(ms.map((i) => [i, true])), l, r: {} } }
      const rules = createRules(record)
      expect(rules.prog(BY.domLegionarii)).toBeLessThan(createRules({ domLegionarii: { ...record.domLegionarii, l: { ...l, [b]: own(b) } } }).prog(BY.domLegionarii))
      const step = nextStep(BY.domLegionarii, { rules, engine: createEngine({ record }), drafts: [], confirmed: () => false, me: {}, held: [] })
      expect([step.text, step.at]).toEqual([`One report on two operations: ${MISSIONS[a][0]} and ${MISSIONS[b][0]}`, 'l-' + b])
      const post = createEngine({ record }).app(BY.domLegionarii)
      expect(post).toContain(`${MISSIONS[b][0]} (same report as ${MISSIONS[a][0]}`)
      expect(post.split(U).length - 1).toBe(1) // the report once
    }
  })

  // Codex 09, 10 (2026-12-29)
  it('counts a report on two operations for the first only, in an operations count and in the run and team posts', () => {
    const U = (n) => 'https://discord.com/channels/900000000000000001/1322056090468356099/90000000000000002' + n
    const at = (name) => MISSIONS.findIndex(([n]) => n === name)
    const [tyr, chaos] = [at('Inferno'), at('Reliquary')]
    const x = ALL.flatMap((a) => (a.req || []).filter((q) => q.opsBy?.foe === 'Chaos'))[0]
    const count = (l) => createRules({ irae: { m: { [tyr]: true, [chaos]: true }, l } }).opsCount(x).n
    expect([count({ [tyr]: U(1), [chaos]: U(2) }), count({ [tyr]: U(1), [chaos]: U(1) })]).toEqual([1, 0])
    // the run post of an earned Irae and a Dragonguard team's post name the second without the link
    const once = (post) => post.split(U(1)).length - 1
    const twin = { m: { [tyr]: true, [chaos]: true }, l: { [tyr]: U(1), [chaos]: U(1) + '/' } }
    const run = createEngine({ record: { irae: { on: true, runs: [{ id: 'r1', t: '', d: '', u: '', m: {}, l: {} }], ...twin } } }).app(BY.irae)
    expect([once(run), run.includes('Reliquary (same report as Inferno')]).toEqual([1, true])
    const team = createEngine({ record: { dgTeam1: twin } }).app(BY.dgTeam1)
    expect([once(team), team.includes('Reliquary (same report as Inferno')]).toEqual([1, true])
  })


  // Codex 12, 13 (2026-12-29): which operation a report goes to may not hang on the order the count reads the links in
  it('gives a report on two operations to the one the card takes, and leaves a report linked to two in different runs to none', () => {
    const U = 'https://discord.com/channels/900000000000000001/1322056090468356099/900000000000000040'
    const rows = ALL.flatMap((a) => (a.req || []).filter((q) => q.opsBy))
    // a card whose order is not the missions' numbers (Peritus Comperio: Termination before Fall of Atreus)
    const [a, p, q] = ALL.flatMap((b) => msOf(b).flatMap((p, i) => msOf(b).slice(i + 1).filter((q) => q < p).map((q) => [b, p, q])))[0]
    const both = { [a.k]: { m: { [p]: true, [q]: true }, l: { [p]: U, [q]: U } } }
    expect([...opTwins(a, both[a.k])]).toEqual([[q, p]]) // the card takes p, the earlier on it
    const ops = rows.map((x) => createRules(both).opsCount(x).list.map((f) => f.op)).flat()
    expect(ops.length).toBeGreaterThan(0)
    expect(ops.every((op) => op === MISSIONS[p][0])).toBe(true)
    // one report on Inferno in a saved run and on Reliquary in the run being made: in doubt, before saving and after
    const at = (name) => MISSIONS.findIndex(([n]) => n === name)
    const [tyr, chaos] = [at('Inferno'), at('Reliquary')]
    const run = (l) => ({ id: 'r' + Object.keys(l)[0], t: '', d: '', u: '', m: {}, l })
    const before = { irae: { runs: [run({ [tyr]: U })], m: { [chaos]: true }, l: { [chaos]: U } } }
    const after = { irae: { runs: [run({ [tyr]: U }), run({ [chaos]: U })] } }
    const n = (record) => rows.map((x) => createRules(record).opsCount(x).n)
    expect(n(before)).toEqual(n(after))
    expect(n(before).every((v) => v === 0)).toBe(true)
  })

  // Codex 15, 16 (2026-12-29)
  it('names a report in doubt where it stands, and takes a twin as the card does whatever channel its first link is in', () => {
    const id = '900000000000000060'
    const U = 'https://discord.com/channels/900000000000000001/1322056090468356099/' + id
    const at = (name) => MISSIONS.findIndex(([n]) => n === name)
    const [tyr, chaos] = [at('Inferno'), at('Reliquary')]
    const x = ALL.flatMap((a) => (a.req || []).filter((q) => q.opsBy?.foe === 'Chaos'))[0]
    const run = { id: 'r', t: '', d: '', u: '', m: {}, l: { [tyr]: U } }
    const c = createRules({ irae: { l: { [chaos]: U } }, numquam: { runs: [run] } }).opsCount(x)
    expect([c.n, c.doubt]).toEqual([0, [[{ k: 'irae', op: 'Reliquary', at: 'l-' + chaos }, { k: 'numquam', op: 'Inferno', run: 1, at: '' }]]])
    // a report linked to one operation only is in doubt nowhere
    expect(createRules({ irae: { l: { [chaos]: U } } }).opsCount(x).doubt).toEqual([])
    // the first link in another channel: the card's twin is the second, so the count takes neither (16)
    const wrong = U.replace('1322056090468356099', '900000000000000002')
    const card = { m: { [tyr]: true, [chaos]: true }, l: { [tyr]: wrong, [chaos]: U } }
    expect([[...opTwins(BY.irae, card)], createRules({ irae: card }).opsCount(x).n]).toEqual([[[chaos, tyr]], 0])
  })

  // Codex 18 (2026-12-29): the classes filed away count, and one report on Inferno as Bulwark and on Reliquary as Heavy is in doubt
  it('leaves a report linked to two operations in two classes to none, whichever class is picked', () => {
    const U = 'https://discord.com/channels/900000000000000001/1322056090468356099/900000000000000050'
    const at = (name) => MISSIONS.findIndex(([n]) => n === name)
    const bulwark = { m: { [at('Inferno')]: true }, l: { [at('Inferno')]: U } }
    const heavy = { m: { [at('Reliquary')]: true }, l: { [at('Reliquary')]: U } }
    const rows = ALL.flatMap((a) => (a.req || []).filter((q) => q.opsBy))
    const n = (irae) => rows.map((x) => createRules({ irae }).opsCount(x).n)
    const asBulwark = n({ cls: 'Bulwark', ...bulwark, byCls: { Heavy: heavy } })
    expect(n({ cls: 'Heavy', ...heavy, byCls: { Bulwark: bulwark } })).toEqual(asBulwark)
    expect(asBulwark.every((v) => v === 0)).toBe(true)
  })

  it('counts the reports of a class filed away on the card in an operations count', () => {
    const U = (n) => 'https://discord.com/channels/900000000000000001/1322056090468356099/90000000000000001' + n
    const rows = ALL.flatMap((a) => (a.req || []).filter((x) => x.opsBy))
    const counts = msOf(BY.irae).flatMap((m) =>
      rows.map((x) => {
        const shown = createRules({ irae: { cls: 'Bulwark', m: { [m]: true }, l: { [m]: U(m) } } }).opsCount(x).n
        const away = createRules({ irae: { cls: 'Heavy', byCls: { Bulwark: { m: { [m]: true }, l: { [m]: U(m) } } } } }).opsCount(x).n
        return [shown, away]
      }),
    )
    expect(counts.some(([shown]) => shown > 0)).toBe(true)
    expect(counts.every(([shown, away]) => shown === away)).toBe(true)
  })

  it('asks Vigilia Mortis for any five Oaths', () => {
    const oaths = BY.vigilia.req.at(-1)
    const four = Object.fromEntries(oaths.a.slice(1).map((k) => [k, { on: true }]))
    expect(createRules(four).rOn(BY.vigilia, 5)).toBe(false)
    expect(createRules({ ...four, [oaths.a[0]]: { on: true } }).rOn(BY.vigilia, 5)).toBe(true)
  })

  it('takes the Eternal War deeds as proof where an accolade asks for that level', () => {
    const post = 'https://discord.com/channels/1/2/3'
    const record = { ewVeterancy: { on: true, post }, ewClasses: { on: true } }
    const on = (k, t) => createRules(record).rOn(BY[k], BY[k].req.findIndex((x) => x.t?.includes(t)))
    expect(on('sgtArms', 'veterancy level 25')).toBe(true)
    expect(on('stormProven', 'Veterancy Rank 30')).toBe(true)
    expect(on('stormProven', 'Three classes at max level')).toBe(true)
    expect(on('masterArms', 'Veterancy maxed out')).toBe(true)
    expect(on('rkCompanyChaplain', 'Veterancy Level 10')).toBe(true)
    expect(createEngine({ record }).app(BY.masterArms)).toContain(`[**${BY.ewVeterancy.n}**](${post})`)
  })

  it('ticks the Dominus Minister rows from four reported operations a brother, and lists each with its class', () => {
    const U = (n) => 'https://discord.com/channels/9/9/' + n
    const rows = BY.domMinister.req.map((x, i) => [x, i]).filter(([x]) => x.mb)
    const four = (c2) => [0, 1, 8, 9].map((m, j) => ({ m, c: j < 2 ? 'Principii' : c2, u: U(m + 10) }))
    const record = {
      _me: { co: 'co4' },
      domMinister: {
        mb: [
          { w: '<@900000000000000011>', home: true, ops: four('Legionarii').slice(0, 3) }, // three operations: no set
          { w: 'Brother Two', home: true, ops: four('Legionarii') }, // classes mixed
          { w: 'Brother Three', ops: [...four('Signifer').slice(0, 3), { m: 2, c: 'Signifer', u: U(1) }] }, // Vox Liberatis: no enemy
        ],
      },
    }
    expect(rows.map(([, i]) => createRules(record).rOn(BY.domMinister, i))).toEqual([true, false])
    const post = createEngine({ record }).app(BY.domMinister)
    expect(post).toContain('Your company: 1 brother, 4 Dominus operations each')
    expect(post).toContain('>   - ***Brother Two*** :Co4thBranded:')
    expect(post).toContain(`>     - :${BY.domPrincipii.e}: [Inferno](${U(10)}) :1Inferno: :${BY.domPrincipii.e}: [Decapitation](${U(11)}) :2Decapitation:`)
    expect(post).toContain(`:${BY.domLegionarii.e}: [Vortex](${U(19)}) :10Vortex:`)
    expect(post).not.toContain('<@900000000000000011>')
    expect(post).not.toContain('Outside your company') // only met rows go into the application
  })

  it('names each part in a Totalum’s own application, not the Totalum again', () => {
    const parts = BY.perTotalum.req.flatMap((x) => x.a || [])
    const record = Object.fromEntries([['perTotalum', { on: true }], ...parts.map((k) => [k, { on: true }])])
    const own = createEngine({ record }).app(BY.perTotalum)
    for (const k of parts) expect(own).toContain(BY[k].n)
    expect(own.split(BY.perTotalum.n).length - 1).toBeLessThan(parts.length)
  })

  it('sends an application to the head of its specialty, else to the command of the member’s company', () => {
    const cmd = (record, k, roles) =>
      createEngine({ record, roles })
        .app(BY[k])
        .match(/\*\*Command Designation\*\* : ?(.*)/)[1]
    const me = { _me: { co: 'co3', cmd: '@fallback' } }
    expect(cmd(me, 'rkHelixAdept')).toBe('@chiefapothecary')
    expect(cmd(me, 'rkTechmarine')).toBe('@masteroftheforge')
    expect(cmd(me, 'rkCodicier')).toBe('@chieflibrarian')
    expect(cmd(me, 'rkCompanyChaplain')).toBe('@lordchaplain')
    expect(cmd(me, 'rkSergeant')).toBe('@3rdcompanycommand')
    expect(cmd(me, 'domTechnicus')).toBe('@3rdcompanycommand')
    expect(cmd(me, 'divineWard')).toBe('@Chief Librarian') // the card's own
    expect(cmd(me, 'castellan')).toBe('@deathwatchcommand')
    expect(cmd({ _me: { cmd: '@typed' } }, 'rkSergeant')).toBe('') // filled in in the post window
    expect(cmd(me, 'rkSergeant', { _cmdco3: ['42'] })).toBe('<@&42>')
  })

  it('writes the reports of a grouped row by group (Master of Arms: by mode)', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const post = createEngine({ record: { masterArms: { r: { 2: true }, ll: { 2: [L(1), '', '', '', '', '', L(7), L(8)] } } } }).app(BY.masterArms)
    expect(post).toContain(':EWAnnihilation: Annihilation: [1](' + L(1) + ')')
    expect(post).toContain(':EWSeizeGround: Seize Ground: [1](' + L(7) + ') · [2](' + L(8) + ')')
    expect(post).not.toContain('Capture and Control:')
  })

  it('lists every report of a row that asks for several in an accolade application (Mechadendrite)', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const sq = { 0: { 0: 'Brother A, Brother B', 2: 'Brother C' } } // who played each trial (user, 2026-12-21)
    const tm = { 0: { 0: 3 } } // Chaos 1 was Reliquary: its mission's emoji and name, else the enemy and number
    const post = createEngine({ record: { armMech: { r: { 0: true }, ll: { 0: [L(1), L(2), L(3)] }, sq, tm } } }).app(BY.armMech)
    expect(post).toContain(
      [`>   - :4Reliquary: [Reliquary](${L(1)}) · Squad: Brother A, Brother B`, `>   - :Chaos: [Chaos 2](${L(2)})`, `>   - :Tyranid: [Tyranid 1](${L(3)}) · Squad: Brother C`].join('\n'),
    )
  })

  // Phase 10.5: Storm Proven's application as members send it
  const [INF, DEC, ATR, VOR, TER] = ['Inferno', 'Decapitation', 'Fall of Atreus', 'Vortex', 'Termination'].map((n) => MISSIONS.findIndex(([m]) => m === n))
  const storm = (s) => createEngine({ record: { stormProven: s }, emoji: { '1Inferno': { id: '7' } } }).app(BY.stormProven)
  const verification = (post) => post.slice(post.indexOf('## Gameplay Requirements')).split('\n')

  it('lists the operations of Storm Proven under the foe row each meets, by name, and nowhere else', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    expect(INF).toBe(0) // operation 0
    const post = storm({ m: { [INF]: true, [DEC]: true, [ATR]: true, [VOR]: true }, l: { [INF]: L(1), [DEC]: L(2), [ATR]: L(3), [VOR]: L(4) }, r: { 8: true, 9: true } })
    expect(verification(post)).toEqual([
      '## Gameplay Requirements', // its rows alone: no second heading
      '> - True solo: 2 full :Tyranid: Tyranid operations.',
      `> -# Reports: <:1Inferno:7> [Inferno](${L(1)}) · :2Decapitation: [Decapitation](${L(2)})`,
      '> - True solo: 2 full :Chaos: Chaos operations.',
      `> -# Reports: :5FallOfAtreus: [Fall of Atreus](${L(3)}) · :10Vortex: [Vortex](${L(4)})`,
      '> - Eternal War Veterancy Rank 30.',
      '> - Three classes at max level in Eternal War.',
    ])
    expect(post).not.toContain('Operation Reports')
  })

  it('writes a foe row of Storm Proven as met only where its quota is', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    expect(verification(storm({ m: { [ATR]: true }, l: { [ATR]: L(3) } }))).toEqual([
      '## Gameplay Requirements', // its rows alone: no second heading
      '> - Not met yet: True solo: 2 full :Chaos: Chaos operations.',
      `> -# Report: :5FallOfAtreus: [Fall of Atreus](${L(3)})`,
    ])
    // an older tick by hand, with as many earlier reports as the row asks for: listed with them, not met (final review of 10.5:
    // the quota of the operations decides, as on the card and in the next step)
    expect(storm({ r: { 0: true, 1: true }, ll: { 0: [L(1), L(2)], 1: [L(3)] } })).toMatch(/> - Not met yet: True solo: 2 full :Tyranid:.*\n.*\n> - Not met yet: True solo: 2 full :Chaos:/)
    expect(storm({})).not.toContain('True solo') // nothing ticked, nothing to list
  })

  it('keeps the reports Storm Proven held before its operations, numbered, until each is given to one, and none twice', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const old = { r: { 0: true, 1: true }, ll: { 0: [L(1), L(2)] }, rl: { 1: L(3) } }
    expect(verification(storm(old)).slice(1)).toEqual([
      '> - Not met yet: True solo: 2 full :Tyranid: Tyranid operations.', // no operation ticked yet
      `> -# Reports: [1](${L(1)}) · [2](${L(2)})`,
      '> - Not met yet: True solo: 2 full :Chaos: Chaos operations.',
      `> -# Report: [1](${L(3)})`,
    ])
    // one given to Inferno; the same link still in the list, as two devices giving reports away at once may leave it; an unfinished one
    const partly = { ...old, m: { [INF]: true, [TER]: true }, l: { [INF]: L(1) }, ll: { 0: [L(1), L(2), 'discord.com/channels'] } }
    expect(verification(storm(partly))[2]).toBe(`> -# Reports: <:1Inferno:7> [Inferno](${L(1)}) · :7Termination: Termination · [1](${L(2)})`)
  })

  // Final review of 10.5, 2: the quota itself decides the tick; a report is left out only where the post names it already
  it('ticks a foe row of Storm Proven by its operations alone, and drops no report it does not show elsewhere', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const half = verification(storm({ r: { 0: true }, m: { [INF]: true }, ll: { 0: [L(1)] } }))
    expect(half.slice(1)).toEqual(['> - Not met yet: True solo: 2 full :Tyranid: Tyranid operations.', `> -# Reports: <:1Inferno:7> Inferno · [1](${L(1)})`])
    // the same link on Decapitation, which is not ticked: the post shows it nowhere else, so it stays
    const unticked = verification(storm({ m: { [INF]: true }, l: { [INF]: L(2), [DEC]: L(1) }, ll: { 0: [L(1), L(1)] } }))
    expect(unticked[2]).toBe(`> -# Reports: <:1Inferno:7> [Inferno](${L(2)}) · [1](${L(1)})`)
  })

  // Final fix of 10.5: one report on two ticked operations (two devices) proves one: not met, the link once, and the hint how to settle it
  it('confirms no foe row on one report given to two operations, until each has its own', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const twin = { m: { [INF]: true, [DEC]: true }, l: { [INF]: L(1), [DEC]: L(1) } }
    const rows = verification(storm(twin)).slice(1, 3)
    expect(rows[0]).toBe('> - Not met yet: True solo: 2 full :Tyranid: Tyranid operations.')
    expect(rows[1]).toBe(`> -# Reports: <:1Inferno:7> [Inferno](${L(1)}) · :2Decapitation: Decapitation (same report as Inferno: replace or remove it on one)`)
    // its own report on Decapitation: as any other
    expect(verification(storm({ ...twin, l: { [INF]: L(1), [DEC]: L(2) } })).slice(1, 3)).toEqual([
      '> - True solo: 2 full :Tyranid: Tyranid operations.',
      `> -# Reports: <:1Inferno:7> [Inferno](${L(1)}) · :2Decapitation: [Decapitation](${L(2)})`,
    ])
    // Decapitation unticked, its link kept: the post names the report once, on Inferno, and the row is not met by one operation
    expect(verification(storm({ ...twin, m: { [INF]: true } })).slice(1, 3)).toEqual([
      '> - Not met yet: True solo: 2 full :Tyranid: Tyranid operations.',
      `> -# Report: <:1Inferno:7> [Inferno](${L(1)})`,
    ])
  })

  it('writes the rows of Storm Proven as sentences, without the hints on how to prove them, and other cards as they were', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const post = createEngine({ record: { stormProven: { r: { 8: true, 9: true }, rl: { 8: L(50) } } } }).app(BY.stormProven)
    expect(post).toContain(`\n> - [Eternal War Veterancy Rank 30](${L(50)}).\n`) // a screenshot or its report proves it too (rep, Codex review 2026-12-19)
    expect(post).toMatch(/^> - Three classes at max level in Eternal War\.$/m)
    expect(post).not.toMatch(/screenshot|Attached/i)
    const other = createEngine({ record: { masterArms: { r: { 1: true } } } }).app(BY.masterArms)
    expect(other).toMatch(/^> - Eternal War Veterancy maxed out \(screenshot, or the report in which you reached it\)$/m)
  })

  it('lists Black Helm Vigil\'s Decapitation as one of its operations (user, 2026-12-24)', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const [rel, atr, dec] = ['Reliquary', 'Fall of Atreus', 'Decapitation'].map((n) => MISSIONS.findIndex(([m]) => m === n))
    const post = createEngine({ record: { blackHelm: { m: { [rel]: true, [atr]: true, [dec]: true }, l: { [rel]: L(1), [atr]: L(2), [dec]: L(3) } } } }).app(BY.blackHelm)
    expect(post.split('## Gameplay Requirements\n')[1].split('\n')).toEqual([
      '> :Operations: ***Operation Reports:***',
      `> - :4Reliquary: [Reliquary](${L(1)})`,
      `> - :5FallOfAtreus: [Fall of Atreus](${L(2)})`,
      `> - :2Decapitation: [Decapitation](${L(3)})`,
    ])
  })

  it('names the proctor of each enemy on its operation, and leaves the proctor rows out of Requirements', () => {
    const [ob, vo, nid] = ['Obelisk', 'Vortex', 'Inferno'].map((n) => MISSIONS.findIndex(([m]) => m === n))
    const rows = BY.dracoPrimus.req.map((x, i) => [x.proctor, i]).filter(([p]) => p)
    const at = Object.fromEntries(rows)
    const post = createEngine({
      record: { dracoPrimus: { m: { [ob]: true, [vo]: true, [nid]: true }, pr: { [ob]: true, [nid]: true }, rn: { [at.Chaos]: '@ash' } } },
    }).app(BY.dracoPrimus)
    expect(post).toMatch(/Obelisk · Proctor: @ash$/m)
    expect(post).toMatch(/Inferno · With proctor$/m) // marked, no name given yet
    expect(post).toMatch(/Vortex$/m)
    expect(post).not.toContain('Proctor witnessed')
  })

  it('names the one class a solo deed was done with, and none when the classes were mixed', () => {
    expect(createEngine({ record: { soloOps: { cls: 'Heavy' } } }).app(BY.soloOps)).toContain('All of them with the **Heavy**.')
    expect(createEngine({ record: { soloOps: {} } }).app(BY.soloOps)).not.toContain('All of them with')
  })

  it('writes an application as the guild does: team, then one Gameplay Requirements block with the reports, no modifiers', () => {
    const u = 'https://discord.com/channels/1/2/3'
    const record = {
      _me: { applicant: '@me', co: 'co3' },
      domTechnicus: { team: '@a, @b', m: { 1: true, 5: true }, l: { 1: u } },
    }
    expect(createEngine({ record }).app(BY.domTechnicus)).toBe(
      [
        '# :zfire: Accolade Application — Dominus Technicus :AcDominusTechnicus:',
        '**Applicant** : @me',
        '**Command Designation** : @3rdcompanycommand',
        '',
        '__**Team Members:**__',
        '> @a',
        '> @b',
        '',
        '## Gameplay Requirements',
        '> :Operations: ***Operation Reports:***',
        `> - :2Decapitation: [Decapitation](${u})`,
        '> - :6BallisticEngine: Ballistic Engine',
      ].join('\n'),
    )
  })

  it('lists the Sieges of a Deathwatch accolade, and no modifiers (Command reads them from the post)', () => {
    const text = createEngine({ record: { xenopurge: { r: { 0: true } } } }).app(BY.xenopurge)
    expect(text).toContain(
      '> :SiegeMode: ***Siege Report:***\n> - :AbsoluteDifficulty: Absolute Siege to Wave 20, max 2 team incaps',
    )
    expect(text).not.toMatch(/Modifiers|Doomed Offensive/)
    // the map it was run on, Fortress or Hive (user, 2026-12-22), under its row; one not of the two is left out
    expect(createEngine({ record: { xenopurge: { r: { 0: true }, sm: { 0: 'Hive' } } } }).app(BY.xenopurge)).toContain(
      '> - :AbsoluteDifficulty: Absolute Siege to Wave 20, max 2 team incaps\n> -# Map: :SiegeHive: Siege Hive',
    )
    expect(createEngine({ record: { xenopurge: { r: { 0: true }, sm: { 0: 'Moon' } } } }).app(BY.xenopurge)).not.toContain('Map:')
    for (const k of Object.keys(POSTS)) expect(createEngine({ record: {} }).app(BY[k]), k).not.toMatch(/[{}]|undefined/)
  })

  it('names the held higher accolade as the proof of a lower one it replaces', () => {
    const en = createEngine({ record: { immortalis: { on: true, post: 'https://discord.com/channels/1/2/3' } } })
    const i = BY.wiseShield.req.findIndex((x) => x.a?.includes('immsolo'))
    expect(en.fixedRow(BY.wiseShield, i)).toEqual([['Immortalis Vigili', 'https://discord.com/channels/1/2/3']])
    expect(en.refPost(BY.wiseShield, i)).toEqual(['Immortalis Vigili', 'https://discord.com/channels/1/2/3'])
  })

  it('a long modifier set on a card says what each known modifier does', () => {
    expect(POSTS.obluctor).toContain('{Buff} **Deep Pockets** *— Ammo Reserve is doubled.*')
    expect(POSTS.ultrix).toContain('{Debuff} **Twice the Foe** *— ')
    for (const k of ['obluctor', 'ultrix', 'probatus']) expect(POSTS[k], k).not.toMatch(/\*\*\n/) // no bare names
  })

  it('shows a held Totalum as the proof of its class part ("all"), linked to its post', () => {
    const post = 'https://discord.com/channels/9/9/9'
    const record = { reliquii: { on: true, date: '2026-09-14', post } }
    const i = BY.domSpeculatores.req.findIndex((x) => x.all === 'reliquii')
    expect(createRules(record).rOn(BY.domSpeculatores, i)).toBe(true)
    expect(createEngine({ record }).fixedRow(BY.domSpeculatores, i)).toEqual([[BY.reliquii.n, post]])
  })

  it('asks The Eye of Vulkan for any five of the seven Dominus classes, or the Totalum', () => {
    const five = (n) => Object.fromEntries(BY.art2.req[1].a.slice(-n).map((k) => [k, { on: true }]))
    const ticked = (record) => createRules(record).rOn(BY.art2, 1)
    expect(BY.art2.req[1].a.every((k) => BY[k])).toBe(true)
    expect([ticked(five(4)), ticked(five(5)), ticked({ domTotalum: { on: true } })]).toEqual([false, true, true])
  })

  it('holds no Discord ids of its own', () => {
    const src = readFileSync(new URL('./engine.js', import.meta.url), 'utf8')
    expect(src.match(/\b\d{17,20}\b/g)).toBeNull()
  })

  it('writes emoji the server knows, and names the rest', () => {
    const e = createEngine({ record: {}, emoji: { Irae: { id: '400000000000000001', animated: false } } })
    expect(e.em('Irae')).toBe('<:Irae:400000000000000001>')
    expect(e.em('Unknown')).toBe(':Unknown:')
  })

  it('writes an application naming the accolade and its ticked operations', () => {
    const record = { numquam: { m: { 0: true } } }
    const text = createEngine({ record }).app(BY.numquam)
    expect(text).toContain(BY.numquam.n)
  })

  it('puts our own emoji in place of the other server\'s wherever we have one, else leaves those out with the space beside them unless the member says they can send them', () => {
    const L = (n) => 'https://discord.com/channels/1/2/' + n
    const emoji = { ...FOREIGN, '18thLegion': { id: '7' }, zGeneseed: { id: '8' } } // guild emoji: one of the same name as the other server's, one of ours in place of Geneseed
    const record = (me) => ({ _me: me, blackHelm: { m: { 3: true }, l: { 3: L(1) } } })
    const off = createEngine({ record: record({}), emoji })
    expect(off.app(BY.blackHelm)).toContain(`\n> ***Operation Report:***\n> - [Reliquary](${L(1)})`)
    expect(off.app(BY.blackHelm)).not.toContain('\u0000')
    expect([off.em('4Reliquary'), off.tok('a {Chaos} b'), off.tok('{Chaos} b'), off.tok('a {Chaos}'), off.em('18thLegion'), off.em('Geneseed'), off.em('Terminus')]).toEqual(['', 'a b', 'b', 'a', '<:18thLegion:7>', '<:zGeneseed:8>', ''])
    const on = createEngine({ record: record({ otherEmoji: true }), emoji })
    expect(on.app(BY.blackHelm)).toContain(`\n> - <:4Reliquary:${FOREIGN['4Reliquary'].id}> [Reliquary](${L(1)})`)
    expect([on.em('Geneseed'), on.em('Terminus')]).toEqual(['<:zGeneseed:8>', `<a:Terminus:${FOREIGN.Terminus.id}>`]) // ours first, even with Emoji Plus (user, 2026-12-23)
    expect([off.em('AbsoluteDifficulty'), off.em('ArmouryRelic')]).toEqual(['', '']) // ours unknown to this server: left out
  })

  it('writes each team member the roster knows behind their company\'s emoji: in an application, a run post and a team post', () => {
    const find = (t) => (t === '<@400000000000000001>' ? { id: '400000000000000001', company: 4 } : undefined)
    const team = '<@400000000000000001>, A Guest'
    const e = createEngine({
      record: { libTempestas: { team }, iraeLegionarii: { team }, sgtTeam1: { team } },
      emoji: { Co4thBranded: { id: '5' } },
    })
    for (const k of ['libTempestas', 'iraeLegionarii', 'sgtTeam1']) {
      const post = e.app(BY[k], find).split('\n')
      expect(post).toContain('> <:Co4thBranded:5> <@400000000000000001>')
      expect(post).toContain('> A Guest')
    }
  })

  it('takes links and role mentions from the server', () => {
    const link = 'https://discord.com/channels/900000000000000001/900000000000000002'
    const e = createEngine({ record: {}, links: { irae: link }, roles: { _dmCommand: ['900000000000000003'] } })
    expect(e.reqLink('irae')).toBe(link)
  })
})

describe('a held Totalum', () => {
  it('stands for its accolades in the posts, which are not listed beside it', () => {
    const record = { domTotalum: { on: true }, domLegionarii: { on: true }, domSignifer: { on: true }, irae: { on: true } }
    const e = createEngine({ record })
    for (const text of [e.honours(), e.app(BY.art2)]) {
      expect(text).toContain(BY.domTotalum.n)
      expect(text).not.toContain(BY.domLegionarii.n)
      expect(text).not.toContain(BY.domSignifer.n)
    }
    expect(e.honours()).toContain(BY.irae.n)
    // without the Totalum each accolade is named
    expect(createEngine({ record: { domLegionarii: { on: true } } }).honours()).toContain(BY.domLegionarii.n)
  })

  it('stands for every one of them', () => {
    const ofClass = (k) => CLASSES.map(([, latin]) => k + latin)
    const parts = {
      proTotalum: ofClass('pro'),
      perTotalum: ofClass('per'),
      domTotalum: ['domMinister', ...ofClass('dom')],
      vigilia: ['purgatus', 'tresVictoriae', 'castellan', 'xenopurge', 'xenosbane'], // its oaths are in no list of honours
    }
    const listed = (record) => createEngine({ record }).honours()
    for (const [k, list] of Object.entries(parts))
      for (const part of list) {
        const held = { [part]: { on: true, n: 1 } }
        expect(listed(held), part).toContain(BY[part].n)
        expect(listed({ ...held, [k]: { on: true } }), part).not.toContain(BY[part].n)
      }
  })
})

it('offers the first Draconis month as proof of the activity only once that is long enough', () => {
  const i = BY.rkLieutenant.req.findIndex((x) => x.dm)
  const offered = (mo) => {
    const h = [{ y: '2026', mo, p: '40', u: 'https://discord.com/channels/1/2/3' }]
    return createEngine({ record: { _dm: { h } } }).refPost(BY.rkLieutenant, i)?.[1]
  }
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 15) })
  try {
    expect([offered('June'), offered('May')]).toEqual([undefined, 'https://discord.com/channels/1/2/3'])
  } finally {
    vi.useRealTimers()
  }
})

describe('a row that either of two ranks meets', () => {
  it.each(['apoVault', 'apoMedica', 'apoWarp'])('names the one held, with its granted post (%s)', (k) => {
    for (const rank of ['rkApothecary', 'rkHelixAdept']) {
      const post = 'https://discord.com/channels/1/2/3'
      const text = createEngine({ record: { [rank]: { on: true, date: '2020-01-01', post } } }).app(BY[k])
      expect(text).toContain(`[**${BY[rank].n}**](${post})`)
    }
  })
})

describe('a row proven by two accolades', () => {
  it('names only the higher one', () => {
    const both = createEngine({ record: { irae: { on: true }, ultrix: { on: true }, immsolo: { on: true }, immortalis: { on: true } } })
    const post = both.app(BY.crux)
    expect(post).toContain(BY.ultrix.n)
    expect(post).not.toContain('**' + BY.irae.n + '**')
    expect(post).toContain(BY.immortalis.n)
    expect(post).not.toContain('**' + BY.immsolo.n + '**')
    expect(createEngine({ record: { irae: { on: true } } }).app(BY.crux)).toContain('**' + BY.irae.n + '**')
  })
})

it('names Irae without Numquam in every post, and Numquam when it is the highest', () => {
  const posts = (...keys) => {
    const e = createEngine({ record: Object.fromEntries(keys.map((k) => [k, { on: true }])) })
    return [BY.rkFiredrakesstCompany, BY.rkHelixAdept, BY.apoWarp].map((a) => e.app(a)).concat(e.honours())
  }
  for (const text of posts('irae', 'numquam')) {
    expect(text).toContain(BY.irae.n)
    expect(text.replace('Achieved', '')).not.toMatch(/\*\*Numquam Amicus\*\*|AcNumquamAmicus: Numquam Amicus(?! or)/)
  }
  for (const text of posts('numquam')) expect(text).toContain(BY.numquam.n)
})

it('names Ultrix before Probatus before Irae, unless the card asks for both', () => {
  const on = (...keys) => Object.fromEntries(keys.map((k) => [k, { on: true }]))
  const proof = (record, k, t) => {
    const i = BY[k].req.findIndex((x) => x.a?.includes('irae') && x.t.includes(t))
    return createRules(record).rOn(BY[k], i) && createEngine({ record }).fixedRow(BY[k], i).map(([n]) => n)
  }
  for (const k of ['rkFiredrakesstCompany', 'dragonguard', 'rkHelixAdept']) {
    const t = k === 'rkHelixAdept' ? 'Geneseed' : 'Irae'
    expect(proof(on('irae', 'numquam'), k, t), k).toEqual([BY.irae.n])
    expect(proof(on('irae', 'numquam', 'probatus'), k, t), k).toEqual([BY.probatus.n])
    expect(proof(on('irae', 'numquam', 'probatus', 'ultrix'), k, t), k).toEqual([BY.ultrix.n])
    for (const o of ['probatus', 'ultrix']) expect(proof(on(o), k, t), k).toBe(false) // the row names Irae: nothing else meets it
  }
  // Crux names Irae or Ultrix: those two, never Probatus
  expect(proof(on('probatus'), 'crux', 'Irae')).toBe(false)
  expect(proof(on('irae', 'probatus'), 'crux', 'Irae')).toEqual([BY.irae.n])
  expect(proof(on('irae', 'ultrix'), 'crux', 'Irae')).toEqual([BY.ultrix.n])
  // Storm Proven asks for Irae and for Ultrix: each row names its own
  expect(proof(on('irae', 'ultrix'), 'stormProven', 'Irae')).toEqual([BY.irae.n])
  const list = createEngine({ record: on('irae', 'numquam', 'probatus', 'ultrix') }).honours()
  expect(list).toContain(BY.ultrix.n)
  for (const k of ['irae', 'numquam', 'probatus']) expect(list).not.toContain(BY[k].n)
})

it('names each part of a Totalum once, as its link', () => {
  const U = 'https://discord.com/channels/1/2/3'
  const parts = BY.proTotalum.req.map((x) => x.a[0])
  const post = createEngine({ record: Object.fromEntries(parts.map((k) => [k, { on: true, post: U }])) }).app(BY.proTotalum)
  for (const k of parts) expect(post.split(BY[k].n)).toHaveLength(2)
  expect(post).toContain(`[**${BY.proLegionarii.n}**](${U})`)
  // a row that says more than the name keeps its line
  expect(createEngine({ record: { proTotalum: { on: true } } }).app(BY.sgtArms)).toContain('> -# Achieved')
})

it('writes a class Numquam as its own proof post and ticks Peritus with it, unless the class Irae is held too', () => {
  const post = createEngine({ record: { numquamSignifer: { m: { 0: true } } } }).app(BY.numquamSignifer)
  expect(post).toContain('Numquam Signifer')
  expect(post).toContain('**Bulwark**')
  expect(post).toContain('zero **Personal Incapacitations**')
  expect(post).not.toContain('requirement.')
  expect(post).not.toContain('Irae')
  expect(post).toContain('**first (1)**')
  expect(createEngine({ record: { numquam: { on: true } } }).app(BY.numquamSignifer)).toContain('**second (2)**')
  const i = BY.perSignifer.req.findIndex((x) => x.a?.includes('numquamSignifer'))
  const proof = (...keys) => {
    const record = Object.fromEntries(keys.map((k) => [k, { on: true }]))
    return createRules(record).rOn(BY.perSignifer, i) && createEngine({ record }).fixedRow(BY.perSignifer, i).map(([n]) => n)
  }
  expect(proof('numquamSignifer')).toEqual(['Numquam Signifer'])
  expect(proof('iraeSignifer', 'numquamSignifer')).toEqual(['Irae Signifer'])
  expect(proof('numquamHeavy', 'numquam')).toBe(false)
})

describe('Xenosbane Sigil', () => {
  it('links the newest completed Deathwatch Tour as its verification', () => {
    const t = (n) => `https://discord.com/channels/900000000000000001/900000000000000002/90000000000000000${n}`
    const post = createEngine({ record: { xenosbane: { n: 2, cl_n: { 0: t(1), 1: t(2) } } } }).app(BY.xenosbane)
    expect(post).toContain('## Gameplay Requirements')
    expect(post).toContain(`[Completed Deathwatch Tour](${t(2)})`)
    expect(post).not.toContain(t(1))
  })

  it('reads only places as counter links: any other key (an import may bring it) is left out', () => {
    const t = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000001'
    const odd = { note: 'pending', 500: t, x: t } // 500: past Xenosbane's 99
    const e = createEngine({ record: { xenosbane: { cl_n: odd }, mors: { on: true, n: 1, cl_n: { note: 'pending', x: t, '05': t, 0: t } } } })
    expect(e.newestProof(BY.xenosbane)).toBeNull()
    expect(e.app(BY.xenosbane)).not.toContain(t)
    const runs = e.app(BY.mors)
    expect(runs).not.toMatch(/NaN|Report 6/)
    expect(runs).toContain(`[Report 1](${t})`)
  })

  it("reads a counter's links within its own limit, a run card's without one, and only places written one way", () => {
    const L = (n) => `https://discord.com/channels/900000000000000001/900000000000000002/9${String(n).padStart(17, '0')}`
    // The Disciple: nine operations, so a tenth link (an import) is none, as the card shows nine fields
    const ops = createEngine({ record: { appDisciple: { ops: 9, cl_ops: { 8: L(9), 9: L(10) } } } }).app(BY.appDisciple)
    expect(ops).toContain(`[Report 9](${L(9)})`)
    expect(ops).not.toContain(L(10))
    // Mors Draconis: a hundredth run keeps its report (past ten, ten a line by number)
    const runs = Array.from({ length: 100 }, (_, i) => ({ id: 'r' + i, t: '', d: '2026-01-01', u: L(i + 1), m: {}, l: {} }))
    const cl_n = Object.fromEntries(runs.map((r, i) => [i, r.u]))
    const mors = createEngine({ record: { mors: { on: true, n: 100, runs, cl_n } } }).app(BY.mors)
    expect(mors).toContain(`· [100](${L(100)})`)
    // "02" and "00" are no places: Tour 2 still has no link, and Report 1 stands once
    const e = createEngine({ record: { xenosbane: { n: 2, cl_n: { 0: L(1), '02': L(2) } }, mors: { on: true, n: 1, cl_n: { 0: L(1), '00': L(1) } } } })
    expect(e.newestProof(BY.xenosbane)).toEqual({ i: 1, u: '' })
    expect(e.app(BY.mors).match(/Report 1\]/g)).toHaveLength(1)
  })

  it('names no report while the newest is unfinished: an older one never stands in', () => {
    const t = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000001'
    for (const x of [{ n: 2, cl_n: { 0: t, 1: 'pending' } }, { n: 2, cl_n: { 0: t, 1: '' } }, { n: 2, cl_n: { 0: t } }]) {
      const post = createEngine({ record: { xenosbane: x } }).app(BY.xenosbane)
      expect(post, JSON.stringify(x)).toContain('> - Completed Deathwatch Tour')
      expect(post, JSON.stringify(x)).not.toContain(t)
    }
  })
})

describe('the rank line', () => {
  it('is the highest rank held, linked to its post, and empty without one', () => {
    expect(createEngine({ record: {} }).rankLine()).toBe('')
    const post = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
    const line = createEngine({ record: { rkScout: { on: true }, rkLieutenant: { on: true, post } } }).rankLine()
    expect(line).toContain(`[**${BY.rkLieutenant.n}**](${post})`)
    expect(line).not.toContain(BY.rkScout.n)
  })
})

describe('my service', () => {
  it('marks a specialty for a rank in it or for its head, not for a typed role', () => {
    const mine = (record) => createEngine({ record }).mineTab
    expect(mine({ rkApothecary: { on: true } })('apothecarion')).toBe(true)
    expect(mine({ rkChiefLibrarian: { on: true } })('librarium')).toBe(true)
    expect(mine({ rkMasterofSanctity: { on: true } })('reclusiam')).toBe(true)
    expect(mine({ rkArchivistLibrarian: { on: true } })('librarium')).toBe(true)
    expect(mine({ _me: { roles: ['armoury'] } })('armoury')).toBe(false)
  })
})

// Each member links their own Discord tables in Settings, each to the post that links back to it.
describe('docket posts link back to the member’s own tables', () => {
  const MINE = 'https://discord.com/channels/900000000000000001/900000000000000004/900000000000000005'
  const OTHER = 'https://discord.com/channels/900000000000000001/900000000000000008/900000000000000009'
  const SERVER = 'https://discord.com/channels/900000000000000001/900000000000000006/900000000000000007'
  const table = (n, u, f) => ({ n, u, for: f })
  const dmApp = (tables, links) => {
    const e = createEngine({ record: { _me: { tables } }, links })
    return e.dmText(e.DM())
  }

  it('links the Draconis Medal application to the tables set for it', () => {
    const text = dmApp([table('My Medals', MINE, '_dm'), table('Mors Table', OTHER, 'numquam')], { _dmTable: SERVER })
    expect(text).toContain(`Return to [My Medals](${MINE})`)
    expect(text).not.toContain(OTHER)
    expect(text).not.toContain(SERVER)
  })

  it('leaves the line out with no table of the member’s own, whatever the links hold', () => {
    expect(dmApp(undefined, LINKS)).not.toContain('Return to')
    expect(dmApp(undefined, { ...LINKS, _dmTable: SERVER })).not.toContain(SERVER)
  })

  it('puts a card’s tables under its application header', () => {
    const record = {
      _me: { applicant: '@Me', tables: [table('Mors Table', MINE, 'numquam')] },
      numquam: { on: true, m: { 0: true } },
    }
    const lines = createEngine({ record }).app(BY.numquam).split('\n')
    const at = lines.indexOf(`-# - Return to [Mors Table](${MINE}).`)
    expect(at).toBeGreaterThan(lines.findIndex((l) => l.startsWith('**Command Designation**')))
    expect(lines[at + 1]).toBe('')
  })

  it('links nothing without a name, without an https link, or to a card it is not set for', () => {
    const tables = [
      table('', MINE, 'numquam'),
      table('Bad', 'javascript:alert(1)', 'numquam'),
      table('Else', MINE, 'irae'),
    ]
    expect(createEngine({ record: { _me: { tables } } }).app(BY.numquam)).not.toContain('Return to')
  })

  it('keeps brackets in a name from breaking the link', () => {
    const tables = [table('[Mors] Table', MINE, 'numquam')]
    expect(createEngine({ record: { _me: { tables } } }).app(BY.numquam)).toContain(`Return to [Mors Table](${MINE})`)
  })

  it('links an Irae post to the tables set for Irae or for its class', () => {
    const record = {
      _me: { tables: [table('Irae Tracker', MINE, 'irae'), table('Legionarii Runs', OTHER, 'iraeLegionarii')] },
      irae: { post: SERVER },
    }
    const text = createEngine({ record }).app(BY.iraeLegionarii)
    expect(text).toContain(`Return to [Irae Tracker](${MINE})`)
    expect(text).toContain(`Return to [Legionarii Runs](${OTHER})`)
    expect(text).not.toContain(SERVER)
  })

  it('falls back to the Irae granted post for the tracker', () => {
    const record = { irae: { post: SERVER } }
    expect(createEngine({ record }).app(BY.iraeLegionarii)).toContain(
      `Return to [Irae Draconis Tracker](${SERVER})`,
    )
  })

  it('writes another run of one held as a post: its count, team and reports, no applicant, its note last', () => {
    const record = { mors: { on: true, post: SERVER, u: MINE, team: '@one, @two', note: 'Run with the Tactical' } }
    const text = createEngine({ record }).app(BY.mors)
    expect(text.split('\n').slice(0, 4)).toEqual([
      '# :zfire: :AcMorsDraconis: Mors Draconis :AcMorsDraconis: :zfire:', // no guild links here
      `-# - Return to [Mors Draconis Tracker](${SERVER}).`,
      '',
      'This is my **second (2)** :AcMorsDraconis: Mors Draconis alongside my brothers.',
    ])
    expect(text).toContain(`[Substantial Siege · Wave 25 · zero team incaps](${MINE})`)
    expect(text).toContain('> @two')
    expect(text).not.toContain('Applicant')
    expect(text.endsWith('\nRun with the Tactical')).toBe(true)
    expect(createEngine({ record: { mors: { u: MINE } } }).app(BY.mors)).toContain('Accolade Application') // not held yet
  })

  it('writes the runs of Aeternum on Lethal with the team, and of Punctum with personal incapacitations', () => {
    const post = (k) => createEngine({ record: { [k]: { on: true } } }).app(BY[k])
    expect(post('aeternum')).toContain('**Lethal** difficulty')
    expect(post('aeternum')).toContain('zero **Team Incapacitations**')
    expect(post('punctum')).toContain('**Lethal** difficulty')
    expect(post('punctum')).toContain('zero **Personal Incapacitations**')
    expect(post('numquam')).toContain('**Absolute** difficulty')
    expect(post('numquam')).toContain('zero **Personal Incapacitations**')
    expect(post('punctum').split('\n')[0]).toBe('# :zfire: Punctum Aeternum :zfire:') // no emoji of its own
    expect(post('punctum')).toContain('This is my **second (2)** Punctum Aeternum alongside')
  })

  // Review of the run posts, 2: past twenty the number takes its own ending
  it.each([[19, 'twentieth'], [20, '21st'], [21, '22nd'], [22, '23rd'], [110, '111th'], [111, '112th'], [112, '113th'], [120, '121st']])(
    'counts the run after %i saved as %s',
    (saved, word) => {
      const runs = Array.from({ length: saved }, () => ({ t: '', d: '', u: '', m: {}, l: {} }))
      const text = createEngine({ record: { mors: { on: true, runs, n: saved } } }).app(BY.mors)
      expect(/This is my \*\*([\w-]+) \((\d+)\)\*\*/.exec(text).slice(1)).toEqual([word, String(saved + 1)])
    },
  )

  // Review of the run posts, 4: each link under its own run's number, only whole links, a siege's as Siege reports
  // user, 2026-12-21: Master of the Warp names each report's mission, a line each, as members write them (a long
  // counter of plain links goes ten a line: Mors Draconis, below)
  it('writes each link of Master of the Warp with its mission, and a plain one where none is picked', () => {
    const L = (n) => `https://discord.com/channels/1/2/${n}`
    const record = { libWarp: { cm: 3, cl_cm: { 0: L(1), 1: L(2), 2: L(3) }, op_cm: { 0: 11, 2: 9 } } }
    const lines = createEngine({ record }).app(BY.libWarp).split('\n').filter((l) => l.includes('discord.com'))
    expect(lines).toEqual([`> :12Disruption: [1 Disruption](${L(1)})`, `> - [Report 2](${L(2)})`, `> :10Vortex: [3 Vortex](${L(3)})`])
  })

  it('numbers the earlier links by their run and leaves out what is no link', () => {
    const L = 'https://discord.com/channels/1/2/3'
    const runs = [{ u: '' }, { u: L }, { u: 'pending' }].map((r) => ({ t: '', d: '', m: {}, l: {}, ...r }))
    const record = { mors: { on: true, runs, n: 3, cl_n: { 1: L, 2: 'pending' } } }
    const text = createEngine({ record }).app(BY.mors)
    expect(text).toContain(`> ***Previous Siege Report:***\n> - [Report 2](${L})`)
    expect(text).not.toContain('Report 1')
    expect(text).not.toContain('Report 3')
    expect(text).not.toContain('Granted posts')
  })
})

describe('Company Dragonguard trackers', () => {
  const L = (n) => 'https://discord.com/channels/1/2/' + n
  it("writes a team's proof post: its members and operations, under its company and number", () => {
    const [inf, dec] = ['Inferno', 'Decapitation'].map((n) => MISSIONS.findIndex(([m]) => m === n))
    const record = { _me: { co: 'co4' }, dgTeam2: { team: '<@1>, <@2>', m: { [inf]: true, [dec]: true }, l: { [inf]: L(1) } } }
    const post = createEngine({ record }).app(BY.dgTeam2)
    expect(post).toMatch(/^# .*Company Dragonguard.* — 4th Company · Team 2 :Co4thBranded: /)
    expect(post).toContain('> <@1>\n> <@2>')
    expect(post).toContain('[Inferno](' + L(1) + ')')
    expect(post).toContain('Decapitation')
    expect(createEngine({ record: { dgTeam1: {} } }).app(BY.dgTeam1)).toMatch(/ — Team 1 /) // no company known: the team alone
  })

  // Codex review 2026-12-19: every team's operations done is no application yet; its report, posted and linked, is
  it('lists each team with its report, and is ready only once all three are linked', () => {
    const all = Object.fromEntries(MISSIONS.map((_, i) => [i, true]))
    const team = (n) => ({ on: true, m: all, l: Object.fromEntries(MISSIONS.map((_, i) => [i, L(100 * n + i)])), r: { 0: true }, rl: { 0: L(50 + n) }, post: L(n), team: '<@1>, <@2>' })
    const base = { _me: { co: 'co4' }, irae: { on: true }, mors: { on: true }, dgEternal: { on: true, r: { 0: true }, ll: { 0: Array.from({ length: 10 }, (_, j) => L(400 + j)) }, post: L(4), team: '<@1>, <@2>' }, dragonguard: { r: { 8: true, 10: true }, rl: { 8: L(8) } } } // Absolute Siege once for all three teams; Substantial in each team
    const docketOf = (record) => ({ rules: createRules(record), engine: createEngine({ record }), drafts: [], confirmed: () => false, me: {}, held: [] })
    const ops = { ...base, dgTeam1: { m: all }, dgTeam2: { m: all }, dgTeam3: { m: all } }
    expect(nextStep(BY.dragonguard, docketOf(ops)).at).not.toBe('write')
    const linked = { ...base, dgTeam1: team(1), dgTeam2: team(2), dgTeam3: { ...team(3), post: 'pending' } }
    expect(nextStep(BY.dragonguard, docketOf(linked)).at).toBe('in:dgTeam3:post')
    const ready = { ...linked, dgTeam3: team(3) }
    expect(nextStep(BY.dragonguard, docketOf({ ...ready, dgTeam3: { ...team(3), parts: ['pending'] } })).at).toBe('write') // the post's first message is enough (user, 2026-12-22)
    expect(nextStep(BY.dragonguard, docketOf(ready)).at).toBe('write')
    // a team's Siege run ticked without its report: the card waits for it, in that tracker
    expect(nextStep(BY.dragonguard, docketOf({ ...ready, dgTeam2: { ...team(2), rl: {} } })).at).toBe('in:dgTeam2:rl-0')
    expect(createEngine({ record: ready }).app(BY.dgTeam2)).toContain(`- *Siege Wave 25 on :SubstantialDifficulty: Substantial with this team.*\n> [Siege Report](${L(52)})`)
    expect(createEngine({ record: { ...ready, dgTeam2: { ...team(2), sm: { 0: 'Fortress' } } } }).app(BY.dgTeam2)).toContain(`> [Siege Report](${L(52)}) · :SiegeFortress: Siege Fortress`)
    const post = createEngine({ record: ready }).app(BY.dragonguard)
    expect(post).toContain(`>   - :Co4thBranded: [Team 1](${L(1)}) — <@1> & <@2>`)
    expect(post).toContain(`>   - [Team 1](${L(51)})`) // under the Siege heading, its Siege report
    expect(post).toContain(`[Complete Siege Wave 25 on Absolute difficulty with one team, which may be one of the three above.](${L(8)})`)
    expect(post).toContain(`>   - :Co4thBranded: [Eternal War](${L(4)}) — <@1> & <@2>`) // under its row, whose text it is not

    // Codex, 2026-12-30: one report on two of a team's operations proves one: the card waits for the other's
    const doubled = { ...ready, dgTeam2: { ...team(2), l: { ...team(2).l, 5: L(200) } } }
    expect(nextStep(BY.dragonguard, docketOf(doubled))).toMatchObject({ text: 'Complete the report: Dragonguard Team 2', at: 'in:dgTeam2:l-5' })

    // Codex review 2026-12-19, second round. 2: older ticks by hand on the team and Siege rows, nothing in the trackers: they
    // stay and count, but the card waits for the reports the post lists
    const old = { ...base, dragonguard: { r: { 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, 8: true, 10: true }, rl: { 8: L(8) } } }
    expect(createRules(old).rOn(BY.dragonguard, 2)).toBe(true)
    expect(nextStep(BY.dragonguard, docketOf(old)).at).toBe('in:dgTeam1:team') // the first thing its report lacks
    // 3: a team earned with its post link but without members or operations is no complete report
    const empty = { ...ready, dgTeam2: { on: true, r: { 0: true }, rl: { 0: L(52) }, post: L(2) } }
    expect(nextStep(BY.dragonguard, docketOf(empty)).at).toBe('in:dgTeam2:team')
    expect(nextStep(BY.dragonguard, docketOf({ ...empty, dgTeam2: { ...empty.dgTeam2, team: '<@1>, <@2>' } })).at).toBe('in:dgTeam2:l-0') // its report ticks it (Codex 2026-12-25)
  })
  it('writes the Eternal War pair post with every win linked', () => {
    const post = createEngine({ record: { dgEternal: { team: '<@1>, <@2>', ll: { 0: [L(1), L(2)] } } } }).app(BY.dgEternal)
    expect(post).toMatch(/ — Eternal War /)
    expect(post).toContain('Ten :EternalWar: Eternal War wins with the same two members of your company.')
    expect(post).toContain('Reports: [1](' + L(1) + ') · [2](' + L(2) + ')')
  })
})

// a class Reliquii is proven by screenshots of its weapon slots, one row each
it('writes each row of a class Reliquii with its screenshot', () => {
  const post = createEngine({ record: { reliquiiSignifer: { r: { 0: true, 1: true } } } }).app(BY.reliquiiSignifer)
  expect(post).toContain('> - Secondary weapons at max Relic tier · ***Screenshot Attached.***')
  expect(post).toContain('> - Melee weapons at max Relic tier · ***Screenshot Attached.***')
  expect(post).not.toContain('Reliquii Totalum')
})

it('says the screenshot is attached on a row one proves, unless a link proves it', () => {
  const row = (k, t) => BY[k].req.findIndex((x) => x.t?.includes(t))
  const SHOT = '***Screenshot Attached.***'
  const i = row('sgtArms', 'Glorious Victory')
  const post = (x) => createEngine({ record: { sgtArms: { r: { [i]: true }, ...x } } }).app(BY.sgtArms)
  expect(post({})).toContain('> - Eternal War ordeal: Glorious Victory · ' + SHOT)
  expect(post({ rl: { [i]: 'https://discord.com/channels/1/2/3' } })).not.toContain(SHOT)
  for (const [k, t] of [['completur', 'Ordeals'], ['defender', 'achievements'], ['rkCodicier', 'Rubicae']])
    expect(createEngine({ record: { [k]: { r: { [row(k, t)]: true } } } }).app(BY[k])).toContain(SHOT) // a rank's application too
})

// The rack follows the guild's Discord roles, top to bottom; a card without a role comes after them
it('orders the ribbons as the Discord roles stand', () => {
  const { RORD, ROLE_ORDER } = createEngine({ record: {} })
  expect(ROLE_ORDER.filter((k) => !BY[k])).toEqual([])
  expect(new Set(ROLE_ORDER).size).toBe(ROLE_ORDER.length)
  const sorted = (ks) => [...ks].sort((x, y) => RORD(BY[x]) - RORD(BY[y]))
  const roles = ['seeker', 'stormProven', 'libTempestas', 'crux', 'domTotalum', 'perTotalum', 'obluctor', 'irae', 'completur', 'proSignifer', 'defender', 'dmAureum', 'recFlame']
  expect(sorted([...roles].reverse())).toEqual(roles)
  // a new card with a ribbon gets its place in ROLE_ORDER once it has a role on Discord
  const none = ALL.filter((a) => a.track !== 3 && !a.track && !ROLE_ORDER.includes(a.k)).map((a) => a.k)
  // themis: no Discord role known yet (2026-12-25)
  expect(none).toEqual(['libHammer', 'evTzeentch', 'evNurgle', 'evTome', 'evChronicles', 'evBurningWalk', 'evFireVigil', 'drakeTempered', 'aal', 'themis'].filter((k) => none.includes(k)))
  expect(Math.max(...ROLE_ORDER.map((k) => RORD(BY[k])))).toBeLessThan(Math.min(...none.map((k) => RORD(BY[k]))))
})

// Defender of Humanity: a screenshot alone, even where an older record holds a link on the row (it stays stored)
it('writes Defender of Humanity with its screenshot, never with a link', () => {
  const record = { defender: { r: { 0: true }, rl: { 0: 'https://discord.com/channels/1/2/3' } } }
  const post = createEngine({ record }).app(BY.defender)
  expect(post).toContain('> - 100% of in-game achievements · ***Screenshot Attached.***')
  expect(post).not.toContain('discord.com/channels/1/2/3')
  expect(record.defender.rl).toEqual({ 0: 'https://discord.com/channels/1/2/3' })
})

// Completur Facta: the nine categories of the game's Ordeals screen, one tick each on the card; the post has the one row with its screenshot
it('keeps the Ordeal categories of Completur Facta on the card, out of the post', () => {
  const NINE = ["Titus's Story", 'Operations', 'Eternal War', 'Combat Squad', 'Extermination', 'Extremis and Terminus Targets', 'Collection', 'Siege', 'Trials of Resolve']
  expect(BY.completur.req.slice(1).map((x) => x.t)).toEqual(NINE)
  const post = createEngine({ record: { completur: { r: { 0: true, 1: true, 3: true } } } }).app(BY.completur)
  expect(post).toContain('> - 100% of Ordeals completed · ***Screenshot Attached.***')
  for (const t of ['Each category', ...NINE]) expect(post).not.toContain(t)
  // the first row ticks itself once all nine are ticked, and the next step leads to the categories meanwhile
  const nine = { completur: { r: Object.fromEntries(NINE.map((_, j) => [j + 1, true])) } }
  const stepOf = (record) => {
    const rules = createRules(record)
    return nextStep(BY.completur, { rules, engine: createEngine({ record }), drafts: [], stale: false, me: {}, held: [], confirmed: rules.rOn }).at
  }
  expect([createRules(nine).rOn(BY.completur, 0), createRules({ completur: { r: { 1: true } } }).rOn(BY.completur, 0)]).toEqual([true, false])
  expect([stepOf({}), stepOf({ completur: { r: { 1: true } } }), stepOf(nine)]).toEqual(['r-1', 'r-2', 'write'])
  expect(createEngine({ record: nine }).app(BY.completur)).toContain('> - 100% of Ordeals completed · ***Screenshot Attached.***')
  // the tick is enough: no report link asked for, and all ten ticked is ready
  const all = { completur: { r: Object.fromEntries(BY.completur.req.map((_, i) => [i, true])) } }
  const rules = createRules(all)
  const docket = { rules, engine: createEngine({ record: all }), drafts: [], stale: false, me: {}, held: [], confirmed: rules.rOn }
  expect([missingLinks(BY.completur, docket, true), nextStep(BY.completur, docket).at]).toEqual([[], 'write'])
})

// Review of phase 8.1: an import may bring a report field of nothing but spaces. The granted post proves the row then too.
describe('a granted post behind an empty report field', () => {
  const PROOF = 'https://example.org/proof'
  const OWN = 'https://discord.com/channels/1/2/3'
  // each way a row is written: named after the card that proves it, its own text linked (here: to the second tour), and a rank's
  const ROWS = [
    ['masterArms', 0, 'sgtArms'],
    ['art7', 1, 'xenosbane'],
    ['rkTerminator', 1, 'crux'],
  ]
  const docketOf = (record) => ({ rules: createRules(record), engine: createEngine({ record }), drafts: [], confirmed: () => false, me: {}, held: [] })
  const record = (k, i, by, rl, post = PROOF) => ({ [by]: { on: true, n: 2, post, cl_n: { 1: post } }, [k]: { ...(rl !== undefined && { rl: { [i]: rl } }) } })
  const post = (...x) => createEngine({ record: record(...x) }).app(BY[x[0]])

  it.each(ROWS)('links it on %s row %i without a report of its own, however empty the field is', (k, i, by) => {
    expect(post(k, i, by)).toContain(PROOF)
    for (const rl of ['', '   ', ' \t\n']) expect(post(k, i, by, rl)).toBe(post(k, i, by))
  })
  // these rows the rules meet take no report (user, 2026-12-18): one stored from before is not posted
  it.each(ROWS)('keeps to it on %s row %i whatever the member typed there before', (k, i, by) => {
    for (const rl of [OWN, 'pending', 'https://']) expect(post(k, i, by, rl)).toBe(post(k, i, by))
  })
  it.each(ROWS)('is no link on %s row %i when the granted post itself is none', (k, i, by) => {
    for (const bad of ['pending', '   ', 'https://', undefined]) {
      expect(post(k, i, by, '   ', bad)).toBe(post(k, i, by, '', bad))
      expect(post(k, i, by, '   ', bad)).not.toMatch(/\]\((pending| |https:\/\/\))/)
    }
  })

  it('reads a field of spaces as an empty one on every row of every card', () => {
    const same = (n, v) => Object.fromEntries([...Array(n)].map((_, i) => [i, v]))
    const granted = Object.fromEntries(
      ALL.map((a) => [a.k, { on: true, post: PROOF, date: '2020-01-01', n: 9, m: same(MISSIONS.length, true), cl_n: same(9, PROOF) }]),
    )
    const rest = { ...granted, _me: { co: 'co1', coSince: '2020-01-01' }, _dm: { h: [{ mo: 'January', y: '2020', p: '40', u: PROOF }] } }
    let linked = 0
    for (const a of ALL) {
      const rows = (a.req || []).length
      const says = (v) => {
        const own = { rl: same(rows, v), r: same(rows, true), u: v }
        const d = docketOf({ ...rest, [a.k]: own })
        const before = JSON.stringify(own)
        const out = {
          app: d.engine.app(BY[a.k]),
          rows: (a.req || []).map((_, i) => [d.engine.fixedRow(a, i), d.engine.rowLinks(a.k, i), d.engine.fillsItself(a, i), d.rules.rOn(a, i)]),
          next: nextStep(a, d),
          missing: missingLinks(a, d),
        }
        expect(JSON.stringify(own)).toBe(before)
        return out
      }
      const empty = says('')
      expect([a.k, says('   ')]).toEqual([a.k, empty])
      if (empty.app.includes(PROOF)) linked++
    }
    expect(linked).toBeGreaterThan(40)
  })
})

it('lists the ticked Eternal War ordeals in one line', () => {
  const [a, b, c] = ['Glorious Victory', 'War Machine', 'Massacre'].map((t) => BY.sgtArms.req.findIndex((x) => x.t?.endsWith(t)))
  const post = (rl) => createEngine({ record: { sgtArms: { r: { [a]: true, [b]: true, [c]: true }, rl } } }).app(BY.sgtArms)
  expect(post()).toContain('> - Eternal War ordeal: Glorious Victory, War Machine, Massacre · ***Screenshot Attached.***')
  expect(post().match(/Eternal War ordeal/g)).toHaveLength(1)
  // one linked before keeps its link in the line
  expect(post({ [b]: 'https://discord.com/channels/1/2/3' })).toContain(
    'ordeal: Glorious Victory, [War Machine](https://discord.com/channels/1/2/3), Massacre · ***Screenshot',
  )
})

// Sergeant-at-Arms (user, 2026-12-18): each team and company writes its report; the application lists them all, each with every
// part Discord split it into and its members. Invented names and links only.
// Ardens and Cineres Vigili are passed on, not applied for (user, 2026-12-22): the run's report, as the guild posts it
describe('a Siege leaderboard report', () => {
  it('writes the mission, waves, difficulty, company and members, no applicant line or command', () => {
    const record = { _me: { co: 'co1', applicant: '<@1>' }, cineres: { wave: 30, team: '<@2>, <@3>', sm: { c: 'Fortress' }, tc: { me: 'Tactical', '<@3>': 'Techmarine', '<@9>': 'Heavy' } } }
    expect(createEngine({ record }).app(BY.cineres)).toBe(
      [
        '## :CineresVigili: Cineres Vigili :CineresVigili:',
        'Mission: :SiegeFortress: Siege Fortress',
        'Waves completed: 30 waves',
        'Difficulty: Absolute',
        'Company: :Co1stFiredrakes:',
        'Members:',
        '> :zclasstactical: <@1>',
        '> <@2>', // no class picked
        '> :zclasstechmarine: <@3>',
      ].join('\n'),
    )
    expect(createEngine({ record: {} }).app(BY.ardens)).toMatch(/^## .*Ardens Vigili.*\nMission: Siege\nWaves completed: 0 waves\nDifficulty: Substantial\nMembers:$/)
  })
})

describe('Sergeant-at-Arms', () => {
  const L = (n) => `https://discord.com/channels/1/2/${n}`
  const group = (n, k) => ({ on: true, post: L(n), team: 'Brother Alpha, Brother Beta', ll: Object.fromEntries([0, 1, 2, 3].map((i) => [i, Array.from({ length: k }, (_, j) => L(100 * n + 10 * i + j))])) })
  const others = Object.fromEntries([2, 3, 4, 5, 6, 7].map((c) => ['sgtCo' + c, group(c + 10, 3)]))
  const full = { _me: { co: 'co1' }, sgtTeam1: { ...group(1, 5), parts: [L(901)] }, sgtTeam2: group(2, 5), sgtTeam3: group(3, 5), ...others }

  it('writes a team report with its members and each match under its game type, in the colours of your company', () => {
    const post = createEngine({ record: full }).app(BY.sgtTeam1)
    expect(post.split('\n')[0]).toContain('— 1st Company · Team 1 :Co1stFiredrakes:')
    expect(post).toContain('> Brother Alpha\n> Brother Beta')
    for (const [i, t] of ['Annihilation', 'Capture & Control', 'Seize Ground', 'Helbrute Onslaught'].entries())
      expect(post).toContain(`### :${BY.sgtTeam1.req[i].i}: ${t}\n` + [0, 1, 2, 3, 4].map((j) => `> - [${t}](${L(100 + 10 * i + j)})`).join('\n'))
    expect(createEngine({ record: full }).app(BY.sgtCo2).split('\n')[0]).toContain('— 2nd Company :Co2ndDefendersofNocturne:')
  })

  it('lists every report in the application by its first message, with its members', () => {
    const post = createEngine({ record: full }).app(BY.sgtArms)
    expect(post).toContain('>   - :Co1stFiredrakes: [Team 1](' + L(1) + ') — Brother Alpha & Brother Beta') // an older part stays stored, unused (user, 2026-12-22)
    expect(post).toContain('>   - :Co2ndDefendersofNocturne: [2nd Company](' + L(12) + ') — Brother Alpha & Brother Beta')
    expect(post).not.toContain('1st Company')
    expect(post).not.toMatch(/Annihilation with|counted/) // the six counters are gone
  })

  it('meets its rows by all three teams and six other companies, marked earned', () => {
    const rules = (record) => createRules(record)
    const [teams, companies] = BY.sgtArms.req.flatMap((x, i) => (x.crew ? [i] : []))
    const { sgtTeam3, sgtCo7, ...short } = full
    expect([rules(full).rOn(BY.sgtArms, teams), rules(full).rOn(BY.sgtArms, companies)]).toEqual([true, true])
    expect([rules(short).rOn(BY.sgtArms, teams), rules(short).rOn(BY.sgtArms, companies)]).toEqual([false, false])
    expect(createEngine({ record: short }).app(BY.sgtArms)).not.toContain('Team 1')
    expect(createEngine({ record: { ...full, sgtTeam1: { ...full.sgtTeam1, on: false } } }).fillsItself(BY.sgtArms, teams)).toBe(true) // no report field
  })

  const docketOf = (record) => ({ rules: createRules(record), engine: createEngine({ record }), drafts: [], confirmed: () => false, me: {}, held: [] })
  // its rank row met by the rank (an older tick by hand proves nothing now), the others ticked
  const ready = (record) => ({ ...record, rkBattleBrother: { on: true, date: '2020-01-01' }, sgtArms: { r: Object.fromEntries(BY.sgtArms.req.map((_, i) => [i, true])) } })

  // Codex review, finding 1: your own company's tracker counts nowhere, though it stays stored
  it('counts no tracker of your own company, also after you moved to it', () => {
    const [, companies] = BY.sgtArms.req.flatMap((x, i) => (x.crew ? [i] : []))
    const six = { ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((c) => ['sgtCo' + c, group(c + 10, 3)])) }
    expect(createRules({ ...six, _me: { co: 'co7' } }).rOn(BY.sgtArms, companies)).toBe(true)
    const moved = { ...six, _me: { co: 'co1' } }
    expect(createRules(moved).rOn(BY.sgtArms, companies)).toBe(false)
    expect(createEngine({ record: moved }).app(BY.sgtArms)).not.toContain(L(11))
    expect(missingLinks(BY.sgtCo1, docketOf({ ...moved, sgtCo1: { on: true } }))).toEqual([])
    expect(moved.sgtCo1).toEqual(group(11, 3))
    // second round, 4: nor does it stand in the Overview, Tracked or Ready to submit (its next step is none)
    expect(nextStep(BY.sgtCo1, docketOf({ ...moved, sgtCo1: { ...group(11, 3), on: false } }))).toEqual({ rank: 3, text: '' })
    expect(nextStep(BY.sgtCo2, docketOf({ ...moved, sgtCo2: { ...group(12, 3), on: false } })).rank).not.toBe(3) // another company's has its step
  })

  // finding 2: met by the trackers marked earned, ready only once each has its report links, every part whole
  it('is ready only once every report it lists has its links', () => {
    const at = (record) => nextStep(BY.sgtArms, docketOf(ready(record))).at
    expect(at(full)).toBe('write')
    expect(at({ ...full, sgtTeam2: { ...full.sgtTeam2, post: '' } })).toBe('in:sgtTeam2:post')
    expect(at({ ...full, sgtTeam1: { ...full.sgtTeam1, parts: [L(901), 'pending'] } })).toBe('write') // parts ask for nothing (user, 2026-12-22)
    expect(missingLinks(BY.sgtTeam1, docketOf({ ...full, sgtTeam1: { ...full.sgtTeam1, parts: ['pending', L(903)] } }))).toEqual([])
    // a team earned and linked, but a game type short of its matches, is no complete report
    expect(at({ ...full, sgtTeam3: { ...full.sgtTeam3, ll: { ...full.sgtTeam3.ll, 2: [L(1)] } } })).toBe('in:sgtTeam3:ll-2-1')
    // Codex 2026-12-19, third round. 1: a report names both brothers of the pair, not one
    expect(at({ ...full, sgtTeam2: { ...full.sgtTeam2, team: 'Brother Alpha' } })).toBe('in:sgtTeam2:team')
    expect(at({ ...full, sgtCo3: { ...full.sgtCo3, team: 'Brother Alpha' } })).toBe('in:sgtCo3:team')
    expect(nextStep(BY.sgtTeam2, docketOf({ ...full, sgtTeam2: { ...full.sgtTeam2, on: false, r: { 0: true, 1: true, 2: true, 3: true }, team: 'Brother Alpha' } }))).toMatchObject({ text: 'Name your team members · 1 of 2', at: 'team' })
    // 2: every field of a game type full, one of them no link: that field, not the one after them, which the card does not show
    const five = [L(1), L(2), 'pending', L(4), L(5)]
    expect(at({ ...full, sgtTeam1: { ...full.sgtTeam1, ll: { ...full.sgtTeam1.ll, 0: five } } })).toBe('in:sgtTeam1:ll-0-2')
    // fourth round, 4: a name with a comma may be one member ("Brother Alpha, Co4"): while the roster comes the card waits; once
    // there, it counts as one
    const comma = ready({ ...full, sgtTeam2: { ...full.sgtTeam2, team: 'Brother Alpha, Co4' } })
    const alpha = (name) => (name === 'Brother Alpha, Co4' ? { id: '1', name } : undefined)
    expect(nextStep(BY.sgtArms, { ...docketOf(comma), rosterLoading: true })).toMatchObject({ text: 'Waiting for the member list: Sergeant-at-Arms Team 1', at: 'in:sgtTeam1:team' }) // typed names: each pair may be one
    expect(nextStep(BY.sgtArms, { ...docketOf(comma), find: alpha }).at).toBe('in:sgtTeam2:team')
    expect(nextStep(BY.sgtTeam2, { ...docketOf({ ...comma, sgtTeam2: { ...comma.sgtTeam2, on: false, r: { 0: true, 1: true, 2: true, 3: true } } }), rosterLoading: true }).at).toBe('team')
    const line = (t) => createEngine({ record: { ...full, sgtTeam1: { ...full.sgtTeam1, ...t } } }).app(BY.sgtArms).split('\n').find((l) => l.includes('Team 1'))
    expect(line({ parts: ['pending', L(903)] })).toContain(`[Team 1](${L(1)}) —`)
    expect(line({ post: 'pending', parts: [L(902)] })).toContain('Team 1 —')
  })
})

describe('Codex review of the report fields (2026-12-19)', () => {
  const docketOf = (record) => ({ rules: createRules(record), engine: createEngine({ record }), drafts: [], confirmed: () => false, me: {}, held: [] })
  // finding 3: a report kept on a row that takes none begins nothing
  it('takes a report kept on an automatic row for nothing begun', () => {
    expect(createRules({ masterArms: { rl: { 0: 'pending' } } }).status(BY.masterArms)).toBe('open')
    expect(createRules({ defender: { rl: { 0: 'pending' } } }).status(BY.defender)).toBe('open')
    expect(createRules({ masterArms: { ll: { 2: ['pending'] } } }).status(BY.masterArms)).toBe('prog')
  })
  // finding 4: a tick row asks for no report, whatever was kept on it
  it('asks for no report on a row the tick alone proves', () => {
    const step = nextStep(BY.defender, docketOf({ defender: { pin: true, r: { 0: true }, rl: { 0: 'pending' } } }))
    expect(step.at).toBe('write')
  })
  // finding 5: a Totalum without its post gives way to the posts of the accolades held, on every row it meets
  it('names the posts of the accolades where the Totalum has none, on Crux too', () => {
    const L = (k) => 'https://example.org/' + k
    const post = createEngine({ record: { domTotalum: { on: true }, domLegionarii: { on: true, post: L('leg') }, domOppugnatores: { on: true, post: L('opp') } } }).app(BY.crux)
    expect(post).toContain(`[**Dominus Legionarii**](${L('leg')})`)
    expect(post).toContain(`[**Dominus Oppugnatores**](${L('opp')})`)
    expect(post).not.toContain('**Dominus Totalum**')
  })
})

describe('a Discord count the cards meet (opsBy) lists its reports', () => {
  const ch = '1322056090468356099' // the operations-reports channel (OPS_REPORTS)
  const at = (n) => `https://discord.com/channels/900000000000000001/${ch}/${((BigInt(Date.UTC(2026, 0, 1) + n * 6e4 - 1420070400000) << 22n) + 7n).toString()}`
  // n reports, thirteen operations a card, on cards with every operation
  const record = (n) => {
    const cards = ALL.filter((a) => a.ms === true)
    return Object.fromEntries(cards.map((a, c) => [a.k, { l: Object.fromEntries([...Array(13)].map((_, m) => [m, c * 13 + m < n ? at(c * 13 + m) : ''])) }]))
  }
  const app = (n) => createEngine({ record: record(n) }).app(BY.rkApothecary)

  it('as many as the row asks, the newest first, once the rules meet it; none before', () => {
    const text = app(80)
    const lines = text.split('\n').filter((l) => l.startsWith('> -# Reports '))
    expect([lines.length, lines[0].slice(0, 20), lines.at(-1).slice(0, 21)]).toEqual([8, '> -# Reports 1–10: [', '> -# Reports 71–75: ['])
    const links = lines.flatMap((l) => [...l.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]))
    expect([links.length, links[0], links.includes(at(4)), links.includes(at(5))]).toEqual([75, at(79), false, true])
    expect(app(74)).not.toContain('> -# Reports')
    // split for Discord, every message keeps its links whole (none cut at the limit)
    for (const max of [2000, 4000]) {
      const parts = splitMessage(text, max)
      const whole = parts.flatMap((p) => [...p.matchAll(/\]\((https:[^)]+)\)/g)].map((m) => m[1]))
      expect(whole.filter((u) => links.includes(u)).length).toBe(75)
    }
  })
})
