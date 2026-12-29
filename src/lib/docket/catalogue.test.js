import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { CATS, CLASSES, EVERY_CAT, FOE, MISSIONS, NAVG, RANK_TIER, SHELVED } from './catalogue'
import { PREV } from './rules'

// The catalogue is kept by hand. These catch the slips that otherwise show only on the page: a card no tab shows,
// a requirement naming a card that is not there, a rank with no place in the chain of command.
const ALL = CATS.flatMap((c) => c[2].flatMap((s) => s[2]))
const KEYS = new Set(ALL.map((a) => a.k))
const CAT_IDS = CATS.map((c) => c[0])
const list = (x) => (x === undefined ? [] : [].concat(x))

// A card's requirements as [its name in a failure, the requirement]: "card #row", and "card #row or.1" for one inside it.
const rowsOf = (a) =>
  list(a.req).flatMap((raw, i) => {
    const inside = (at, r) => [[at, r], ...list(r.or).flatMap((y, j) => inside(`${at} or.${j}`, y))]
    return inside(`${a.k} #${i}`, typeof raw === 'string' ? { t: raw } : raw)
  })
const opsOf = (a) => (a.ms === true ? MISSIONS.map((_, i) => i) : list(a.ms))
// the class an accolade is for, by the end of its key
const classOf = (k) => CLASSES.find(([, latin]) => k.endsWith(latin))?.[1]

// Every field of a card and of a requirement. A new one that names a card, a category or a choice is checked in problems().
const CARD_FIELDS = new Set(
  `k n e s x ms team ctr ctrFoe tabs track over zoom o need req once d say mods nocheck act cmd exp of in pick t mhd art write nlink
  pickCls info pal norecord plain legacy run notes company members dif teamMax siege board builds restrict opsWith hero lore verify trial`.split(/\s+/),
)
const ROW_FIELDS = new Set(
  `t i o hd note sec proof rank shot discord opsBy rep one links per who proctor sc calc foe n a all cls held days min co coId
  dm met team times cat mb sets or build builds armoury name reports help opsWith tick nopost inTracker rows crew squad tab over sub trk trial duo only hdLines game gone`.split(/\s+/),
)

// Each way round once: [[card, where it names the next], …, [the first card again]]. next(card) → [[card, where], …]
function cycles(keys, next) {
  const out = []
  const clear = new Set()
  const go = (k, path) => {
    const at = path.findIndex(([p]) => p === k)
    if (at >= 0) return out.push([...path.slice(at), [k]])
    if (clear.has(k)) return
    for (const [to, where] of next(k)) go(to, [...path, [k, where]])
    clear.add(k)
  }
  keys.forEach((k) => go(k, []))
  return out
}

/** What is wrong with the relationships of these cards, a line each: the card, the requirement, the field, what it names. */
function problems(all) {
  const by = Object.fromEntries(all.map((a) => [a.k, a]))
  const out = []
  const say = (at, field, what) => out.push(`${at} ${field}: ${what}`)
  const cards = (at, field, keys) => keys.filter((k) => !by[k]).forEach((k) => say(at, field, `no card "${k}"`))
  const category = (at, field, id) => CAT_IDS.includes(id) || say(at, field, `no category "${id}"`)
  const fields = (at, x, names) =>
    Object.keys(x).filter((f) => !names.has(f)).forEach((f) => say(at, f, 'a field this test does not know'))

  for (const a of all) {
    fields(a.k, a, CARD_FIELDS)
    if (by[a.k] !== a) say(a.k, 'k', 'another card has this key too')
    for (const f of ['over', 'in', 'of']) cards(a.k, f, list(a[f]))
    if (a.x && all.filter((b) => b.x === a.x).length < 2) say(a.k, 'x', `nothing else in the chain "${a.x}"`)
    if (a.pal) category(a.k, 'pal', a.pal)
    const ops = opsOf(a)
    ops.filter((i) => !MISSIONS[i]).forEach((i) => say(a.k, 'ms', `no operation ${i}`))
    if (a.need > ops.length) say(a.k, 'need', `${a.need} of ${ops.length} operations`)

    for (const [at, x] of rowsOf(a)) {
      fields(at, x, ROW_FIELDS)
      for (const f of ['a', 'all', 'held', 'min', 'met']) cards(at, f, list(x[f]))
      // crew: the trackers inside this card meet the row, each with its own post
      if (x.crew) list(x.a).filter((k) => by[k] && by[k].of !== a.k).forEach((k) => say(at, 'crew', `"${k}" is no tracker of this card`))
      for (const f of ['held', 'min'])
        list(x[f]).filter((k) => by[k] && !(k in RANK_TIER)).forEach((k) => say(at, f, `"${k}" is not a rank`))
      if (x.coId) category(at, 'coId', x.coId)
      if (x.cat && x.cat !== 'mine') category(at, 'cat', x.cat)
      if (x.times) cards(at, 'times', [x.times[0]])
      if (x.team) {
        const [k, choice] = x.team
        cards(at, 'team', [k])
        if (by[k] && !list(by[k].pick).includes(choice)) say(at, 'team', `"${k}" has no choice "${choice}"`)
      }
      // build: the card whose Build class picks one of these, by the end of its key: exactly one for every class
      // builds: the card whose runs are builds (builds: 1), each run's class picking one of these, as build does
      if (x.builds) {
        cards(at, 'builds', [x.builds])
        if (by[x.builds] && !by[x.builds].builds) say(at, 'builds', `"${x.builds}" keeps no builds`)
      }
      if (x.build || x.builds) {
        cards(at, 'build', [x.build || x.builds])
        for (const [, latin] of CLASSES) {
          const n = list(x.a).filter((k) => k.endsWith(latin)).length
          if (n !== 1) say(at, 'build', `${n} accolades for "${latin}"`)
        }
        if (list(x.a).length !== CLASSES.length) say(at, 'build', `${list(x.a).length} accolades for ${CLASSES.length} classes`)
      }
      if (x.mb && !['home', 'other'].includes(x.mb)) say(at, 'mb', `no group "${x.mb}"`)
      for (const f of ['foe', 'proctor']) {
        if (!x[f]) continue
        const [has, asks] = [ops.filter((i) => FOE[MISSIONS[i]?.[0]] === x[f]).length, (f === 'foe' && x.n) || 1]
        if (has < asks) say(at, f, `${has} operations against "${x[f]}", it asks for ${asks}`)
      }
      // never more than there is to count: requirements of a card, else the accolades listed (cls: their classes)
      const what = (keys) => new Set(x.cls ? keys.map(classOf).filter(Boolean) : keys).size
      const has = x.met ? by[x.met]?.req?.length || 0 : x.a ? what(x.a) : Infinity
      if (by[x.met] && !has) say(at, 'met', `"${x.met}" has no requirements`)
      else if (x.n > has) say(at, 'n', `${x.n} of ${has}`)
      // all meets the row alone, so it must itself take as many of the listed accolades as the row asks for
      for (const t of list(x.all).filter((k) => by[k] && k !== x.met)) {
        const parts = partsOf(by[t])
        const covers = what(list(x.a).filter((k) => parts.has(k)))
        if (covers < (x.n || 1)) say(at, 'all', `"${t}" takes ${covers} of the listed, the row asks for ${x.n || 1}`)
      }
    }
  }
  // What the rules follow from card to card comes to an end. (a, held and the like only read what is marked earned: two
  // cards may name each other there, as Reliquii Totalum and its classes do.)
  const follow = {
    met: (a) => rowsOf(a).flatMap(([at, x]) => list(x.met).map((k) => [k, at])),
    ...Object.fromEntries(['over', 'in', 'of'].map((f) => [f, (a) => list(a[f]).map((k) => [k, a.k])])),
  }
  for (const [f, next] of Object.entries(follow))
    for (const way of cycles(Object.keys(by), (k) => (by[k] ? next(by[k]) : [])))
      say(way[0][1], f, `goes round: ${way.map(([k]) => k).join(' → ')}`)
  return out
}
// the accolades a card's requirements name
const partsOf = (a) => new Set(rowsOf(a).flatMap(([, x]) => list(x.a)))

// What members have saved: the cards by key, their requirements and the operations by position. Never rename a key, nor
// move or take out a row; a new card or a row at the end changes its entry here ("key:rows").
const SAVED = `
  irae:0 numquam:0 aeternum:0 punctum:0 iraeLegionarii:0 iraeOppugnatores:0 iraeSpeculatores:0 iraeSignifer:0
  iraeSagittarii:0 iraePrincipii:0 iraeTechnicus:0 numquamLegionarii:0 numquamOppugnatores:0 numquamSpeculatores:0
  numquamSignifer:0 numquamSagittarii:0 numquamPrincipii:0 numquamTechnicus:0 immortalis:0 immsolo:0 mors:0
  obsidio:0 ardens:0 cineres:0 ultrix:0 probatus:0 obluctor:2 proLegionarii:1 proOppugnatores:1 proSpeculatores:1
  proSignifer:1 proSagittarii:1 proPrincipii:1 proTechnicus:1 proTotalum:7 reliquii:1 completur:10 defender:1
  sgtArms:18 sgtTeam1:4 sgtTeam2:4 sgtTeam3:4 sgtCo1:4 sgtCo2:4 sgtCo3:4 sgtCo4:4 sgtCo5:4 sgtCo6:4 sgtCo7:4
  reliquiiLegionarii:3 reliquiiOppugnatores:2 reliquiiSpeculatores:3 reliquiiSignifer:2
  reliquiiSagittarii:3 reliquiiPrincipii:2 reliquiiTechnicus:3 perLegionarii:3 perOppugnatores:3 perSpeculatores:3
  perSignifer:3 perSagittarii:3 perPrincipii:3 perTechnicus:3 perTotalum:8 perComperio:4 domLegionarii:5
  domOppugnatores:5 domSpeculatores:5 domSignifer:5 domSagittarii:5 domPrincipii:5 domTechnicus:5 domMinister:3
  domTotalum:3 crux:17 appDisciple:0 app0:0 app7:0 app6:0 app5:0 app4:0 app3:0 app2:0 app1:0 dmCuprum:0 dmAes:0
  dmArgentum:0 dmAureum:0 dmInfinitus:0 apoVault:16 vaultCo1:1 vaultCo2:1 vaultCo3:1 vaultCo4:1 vaultCo5:1 vaultCo6:1 vaultCo7:1 vaultEvents:1 apoMedica:5 medicaTrials:1 apoWarp:6 apoCustis:2 apoLitany:2 apoSublata:2
  armMech:7 armOmni:4 armPraeceptor:7 divineWard:0 libHammer:1 libTempestas:1 libPyriel:1 libWarp:0 libPericula:0 blackHelm:3
  recDevourer:1 recFlame:1 recAsh:3 recShield:3 dragonguard:11 dgTeam1:1 dgTeam2:1 dgTeam3:1 dgEternal:1 stormProven:11 wiseShield:13
  dracoPrimus:3 masterArms:9 seeker:10 art1:6 art2:3 art3:3 art4:9 art5:6 art6:2 art7:4 art8:2 art9:1
  combatMaster:0 resilient:0 themis:5 filius:1 shieldNocturne:0 zulra:1 furnace:3 myze:1 flameborne:0 cicatrix:4 branded:6
  ashmantle:1 litany:2 luceior:0 drakeHunter:2 gloomWalkers:0 pyreSentinel:0 ashenVanguard:0 infernus:0
  flameforged:2 deliverance:3 finalTempering:2 shepMastery:3 incursion:1 observance:1 shadowFlame:1 purgatus:0
  tresVictoriae:3 castellan:1 xenopurge:1 xenosbane:0 vigilia:6 killMarine:0 ictus:0 decretum:2 ruptura:3
  provocatio:1 venatio:0 evSlaanesh:0 evTzeentch:0 evNurgle:0 evTome:0 evChronicles:0 evBurningWalk:0
  evFireVigil:0 evHelbrutes:3 drakeTempered:0 aal:0 soloOps:0 ewClasses:7 ewVeterancy:1 rkRecruit:0 rkScout:0
  rkBattleBrother:6 rkCompanyVeteran:6 rkTerminator:5 rkScoutSergeant:8 rkSergeant:7 rkVeteranSergeant:6
  rkVeteranSergeantFiredrakePath:6 rkFiredrakesstCompany:5 rkCompanyChampion:37 rkCompanyAncient:34 rkLieutenant:5
  rkCaptain:3 rkJudiciarChaplain:4 rkCompanyChaplain:7 rkReclusiarchChaplain:6 rkHelixAdept:5 rkApothecary:9
  rkApothecaryBiologis:9 rkTechAdept:7 rkTechmarine:7 rkLexicanium:5 rkCodicier:7 rkEpistolary:5 rkDreadnought:0
  rkOtherClassificationDreadnought:0 rkArchivistLibrarian:0 rkMasteroftheForge:1 rkMasterofSanctity:0
  rkChiefApothecary:0 rkChiefLibrarian:0 rkVenerableDreadnought:0 rkChapterMaster:0 rkPyreGuard:0
  rkPrimarchtheLordofDrakes:0
`
const OPERATIONS = [
  'Inferno',
  'Decapitation',
  'Vox Liberatis',
  'Reliquary',
  'Fall of Atreus',
  'Ballistic Engine',
  'Termination',
  'Obelisk',
  'Exfiltration',
  'Vortex',
  'Reclamation',
  'Disruption',
  'Purgation',
]

describe('docket catalogue', () => {
  it('gives every card its own key', () => {
    const twice = ALL.map((a) => a.k).filter((k, i, ks) => ks.indexOf(k) !== i)
    expect(twice).toEqual([])
  })

  it('gives every category its own id', () => {
    expect(CAT_IDS.filter((id, i) => CAT_IDS.indexOf(id) !== i)).toEqual([])
  })

  it('shows every category in exactly one tab', () => {
    const tabs = NAVG.flatMap(([, ts]) => ts.map(([id]) => id))
    for (const id of CAT_IDS)
      expect(
        tabs.filter((t) => t === id),
        id,
      ).toHaveLength(1)
  })

  it('takes the Events and It\'s also a Hammer off the page: no tab, no card in the lists', () => {
    expect([...SHELVED]).toEqual(['events', 'libHammer'])
    expect(CATS.map((c) => c[0])).toEqual(EVERY_CAT.map((c) => c[0]).filter((id) => !SHELVED.has(id)))
    expect(NAVG.flatMap(([, ts]) => ts.map(([id]) => id)).filter((id) => SHELVED.has(id))).toEqual([])
    expect(KEYS.has('evHelbrutes') || KEYS.has('drakeTempered') || KEYS.has('aal') || KEYS.has('libHammer')).toBe(false)
    expect(CATS.flatMap(([, , secs]) => secs.filter(([head]) => head === 'Legacy'))).toEqual([]) // no Legacy section is left on the page
  })

  it('points every tab at a category, or at one of the pages the Docket draws itself', () => {
    const pages = ['guide', 'overview', 'settings']
    const tabs = NAVG.flatMap(([, ts]) => ts.map(([id]) => id))
    expect(tabs.filter((id) => !CAT_IDS.includes(id) && !pages.includes(id))).toEqual([])
  })

  it('keeps what is saved by key and by position', () => {
    // the cards taken off the page for now too: a record keeps what it holds of them
    const every = EVERY_CAT.flatMap((c) => c[2].flatMap((s) => s[2]))
    expect(every.map((a) => `${a.k}:${list(a.req).length}`).sort()).toEqual(SAVED.trim().split(/\s+/).sort())
    expect(MISSIONS.map(([name]) => name)).toEqual(OPERATIONS)
  })

  it('names only cards, categories, ranks, choices and operations that exist, and never goes round', () => {
    expect(problems(ALL)).toEqual([])
  })

  it('finds the rank before wherever a rank names one, down to an end', () => {
    const named = ALL.filter((a) => a.track === 3 && a.s?.startsWith('Previous rank:')).map((a) => a.k)
    expect(named.length).toBeGreaterThan(10)
    expect(named.filter((k) => !PREV[k])).toEqual([])
    expect(cycles(Object.keys(PREV), (k) => list(PREV[k]).map((p) => [p, k]))).toEqual([])
  })

  it('takes a Totalum for each of its parts', () => {
    const totals = [...new Set(ALL.flatMap(rowsOf).flatMap(([, x]) => list(x.all)))].map((k) => ALL.find((a) => a.k === k))
    const without = totals.flatMap((t) =>
      ALL.filter((a) => a !== t)
        .flatMap(rowsOf)
        .filter(([, x]) => list(x.a).some((k) => partsOf(t).has(k)) && ![...x.a, ...list(x.all)].includes(t.k))
        .map(([at]) => `${at}: ${t.k}`),
    )
    expect(without).toEqual([])
  })

  // Decided in phase 8.2. The Totalum is only another way to meet the row: what the row names stays as it is.
  it('lets a Totalum stand for the one accolade a class card names, and for the five of armOmni', () => {
    const row = (k, i) => ALL.find((a) => a.k === k).req[i]
    const latin = CLASSES.map(([, l]) => l)
    for (const l of latin) {
      expect(row('per' + l, 0)).toEqual({ t: expect.stringContaining('Promethean ' + l), a: ['pro' + l], all: 'proTotalum', sec: 1 })
      expect(row('dom' + l, 1)).toEqual({ t: expect.stringContaining('Peritus ' + l), a: ['per' + l], all: 'perTotalum', sec: 1 })
    }
    expect(row('art2', 0)).toEqual({ t: expect.stringContaining('Dominus Minister'), a: ['domMinister'], all: 'domTotalum', sec: 0 })
    expect({ ...row('armOmni', 1), a: [...row('armOmni', 1).a].sort() }).toEqual({
      t: '{18thLeadreilquiitotalum} Promethean Totalum or five (5) class-specific Promethean Accolades achieved.', a: latin.map((l) => 'pro' + l).sort(), n: 5, all: 'proTotalum', sec: 1,
    })
  })

  it('places every rank in the chain of command, and nothing else', () => {
    const ranks = ALL.filter((a) => a.track === 3).map((a) => a.k)
    expect(ranks.filter((k) => !(k in RANK_TIER))).toEqual([])
    expect(Object.keys(RANK_TIER).filter((k) => !ranks.includes(k))).toEqual([])
  })

  it('gives every card a name', () => {
    expect(ALL.filter((a) => !a.n?.trim()).map((a) => a.k)).toEqual([])
  })

  it('holds no Discord ids', () => {
    const src = readFileSync(new URL('./catalogue.js', import.meta.url), 'utf8')
    expect(src.match(/\b\d{17,20}\b/g)).toBeNull()
  })
})

// A requirement that names a count ("2 full Tyranid operations", "3 matches of each mode", "75 operations in the
// operation reports channel") must say how that count is proven, or the card asks for one link where several are needed:
// links (a field per report), discord (Discord counts the reports: the tick is enough), one (the number is a condition
// inside one game: one report), or a rule that ticks it (an accolade, a rank, a date, the operations above, names).
describe('every requirement that names a count says how it is proven', () => {
  const W = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 }
  const NOUN = '(operations?|ops|matches|wins|victories|runs|reports|missions|games|stratagems|kills|times|rounds)'
  const RE = new RegExp(`\\b(\\d[\\d,]*|${Object.keys(W).join('|')})\\b\\s+(?:[^.;:]{0,40}?\\s)?${NOUN}\\b`, 'i')
  const KINDS = ['links', 'discord', 'one', 'a', 'held', 'min', 'or', 'dm', 'co', 'foe', 'mb', 'who', 'proctor', 'calc']
  const rows = ALL.flatMap((a) =>
    (a.req || []).map((r, i) => [a.k, i, typeof r === 'string' ? { t: r } : r]).filter(([, , x]) => {
      const m = RE.exec((x.t || '').replace(/\{\w+\}\s*/g, ''))
      return m && (W[m[1].toLowerCase()] || +m[1].replace(/,/g, '')) >= 2
    }),
  )
  it('finds the counted rows', () => expect(rows.length).toBeGreaterThan(50))
  it.each(rows.map(([k, i, x]) => [`${k} #${i}`, x]))('%s', (_, x) => {
    expect(KINDS.some((f) => x[f]), x.t).toBe(true)
  })
})

it('asks for a screenshot, not a report, wherever Ordeals are required', () => {
  const rows = ALL.flatMap((a) => (a.req || []).map((x) => [a.k, x])).filter(([, x]) => /\bordeals?\b/i.test(x.t ?? x))
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.filter(([, x]) => !x.shot && !x.proof)).toEqual([])
})

describe('the check of the relationships', () => {
  const ok = { k: 'ok', n: 'Fine', req: ['Done'] }
  const part = (k) => ({ k, n: k })
  const card = (x) => [ok, { k: 'bad', n: 'Bad', ...x }]
  const row = (x) => card({ req: ['First', { t: 'Second', ...x }] })
  it.each([
    ['a card twice', [ok, { ...ok }], 'ok k: another card has this key too'],
    ['over', card({ over: ['gone'] }), 'bad over: no card "gone"'],
    ['in', card({ in: 'gone' }), 'bad in: no card "gone"'],
    ['of', card({ of: 'gone' }), 'bad of: no card "gone"'],
    ['x', card({ x: 'alone' }), 'bad x: nothing else in the chain "alone"'],
    ['pal', card({ pal: 'co99' }), 'bad pal: no category "co99"'],
    ['ms', card({ ms: [0, 99] }), 'bad ms: no operation 99'],
    ['need', card({ ms: [0, 1], need: 3 }), 'bad need: 3 of 2 operations'],
    ['a field of a card', card({ ovr: ['ok'] }), 'bad ovr: a field this test does not know'],
    ['a field of a row', row({ hled: ['ok'] }), 'bad #1 hled: a field this test does not know'],
    ['a', row({ a: ['gone'] }), 'bad #1 a: no card "gone"'],
    ['crew', row({ a: ['ok'], crew: 1 }), 'bad #1 crew: "ok" is no tracker of this card'],
    ['all', row({ a: ['ok'], all: 'gone' }), 'bad #1 all: no card "gone"'],
    ['held', row({ held: ['gone'] }), 'bad #1 held: no card "gone"'],
    ['a rank that is none', row({ held: ['ok'] }), 'bad #1 held: "ok" is not a rank'],
    ['min', row({ min: 'gone' }), 'bad #1 min: no card "gone"'],
    ['met', row({ met: 'gone' }), 'bad #1 met: no card "gone"'],
    ['times', row({ times: ['gone', 1] }), 'bad #1 times: no card "gone"'],
    ['team', row({ team: ['gone', 'Team 1'] }), 'bad #1 team: no card "gone"'],
    ['a choice', row({ team: ['ok', 'Team 9'] }), 'bad #1 team: "ok" has no choice "Team 9"'],
    ['coId', row({ co: 30, coId: 'co99' }), 'bad #1 coId: no category "co99"'],
    ['cat', row({ cat: 'gone' }), 'bad #1 cat: no category "gone"'],
    ['mb', row({ mb: 'away' }), 'bad #1 mb: no group "away"'],
    ['foe', card({ ms: [0], req: [{ t: 'x', foe: 'Tyranid', n: 2 }] }), 'bad #0 foe: 1 operations against "Tyranid", it asks for 2'],
    ['proctor', card({ ms: [0], req: [{ t: 'x', proctor: 'Chaos' }] }), 'bad #0 proctor: 0 operations against "Chaos", it asks for 1'],
    ['n', row({ a: ['ok'], n: 2 }), 'bad #1 n: 2 of 1'],
    ['a row in a row', row({ or: [{ a: ['ok'] }, { or: [{ a: ['gone'] }] }] }), 'bad #1 or.1 or.0 a: no card "gone"'],
    [
      'a Totalum of other parts',
      [part('p1'), part('p2'), { k: 'total', n: 'T', req: [{ t: 'x', a: ['p1'] }] }, ...row({ a: ['p1', 'p2'], n: 2, all: 'total' })],
      'bad #1 all: "total" takes 1 of the listed, the row asks for 2',
    ],
    ['met round itself', row({ met: 'bad' }), 'bad #1 met: goes round: bad → bad'],
    [
      'met round three cards, once through a row in a row',
      ['ab', 'bc', 'ca'].map(([k, to], i) => ({ k, n: k, req: [{ t: 'x', ...(i ? { met: to } : { or: [{ met: to }] }) }] })),
      'a #0 or.0 met: goes round: a → b → c → a',
    ],
    ['over round', ['ab', 'ba'].map(([k, to]) => ({ k, n: k, over: [to] })), 'a over: goes round: a → b → a'],
  ])('finds %s', (_, cards, line) => expect(problems(cards)).toEqual([line]))

  it('lets two cards name each other where only what is earned counts', () => {
    expect(problems(['ab', 'ba'].map(([k, to]) => ({ k, n: k, req: [{ t: 'x', a: [to] }] })))).toEqual([])
  })
})

// user, 2026-12-25: every rank and accolade opens in the new design; the Draconis Medals and the personal deeds keep the old
it('gives every rank and accolade a hero, and none to the Draconis Medals, the personal deeds or a tracker inside its card', () => {
  const group = Object.fromEntries(NAVG.flatMap(([g, tabs]) => tabs.map(([id]) => [id, g])))
  const cards = CATS.flatMap(([id, , secs]) => secs.flatMap(([, , list]) => list.map((a) => [group[id], a])))
  const old = cards.filter(([g, a]) => ['Draconis Medals', 'Personal Deeds'].includes(g) || a.in)
  expect(old.filter(([, a]) => a.hero && !a.in).map(([, a]) => a.k)).toEqual([])
  expect(cards.filter((x) => !old.includes(x) && !x[1].hero).map(([, a]) => a.k)).toEqual([])
  expect(cards.length - old.length).toBeGreaterThan(150)
})

// Codex review 2026-12-25: the Final Vault's companies row named seven trackers and was met by one
it('says how many of its trackers a crew row needs, where it names several', () => {
  const rows = ALL.flatMap((a) => (a.req || []).map((x, i) => [a.k + ' #' + i, x])).filter(([, x]) => x.crew && x.a?.length > 1)
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.filter(([, x]) => !x.n).map(([k]) => k)).toEqual([])
})
