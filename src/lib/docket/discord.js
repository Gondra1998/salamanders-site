// Discord's message limit: 2,000 characters, 4,000 with Nitro (the member says so in Settings).
export const limitOf = (nitro) => (nitro ? 4000 : 2000)

// Emoji of another Discord server (maps, modes, difficulties, items, enemies, icons): the page shows them, but a post
// names them only where the member says they can send them (Settings, `_me.otherEmoji`), else ours (OURS) or none (engine `em`).
export const FOREIGN = {
  '1Inferno': { id: '1504842205288988773' },
  '2Decapitation': { id: '1504842177698730034' },
  '3VoxLiberatis': { id: '1504842169158992126' },
  '4Reliquary': { id: '1504842154583916584' },
  '5FallOfAtreus': { id: '1504842200121344091' },
  '6BallisticEngine': { id: '1504842173894365184' },
  '7Termination': { id: '1504842159247982665' },
  '8Obelisk': { id: '1504842210926137434' },
  '9Exfiltration': { id: '1504842195469992006' },
  '10Vortex': { id: '1504842164209979594' },
  '11Reclamation': { id: '1504842149446029395' },
  '12Disruption': { id: '1504842190780895334' },
  '13Purgation': { id: '1508220093476110446' },
  SiegeFortress: { id: '1555513699899412541' },
  SiegeHive: { id: '1555513703632347187' },
  Operations: { id: '1465510268921708689' },
  SiegeMode: { id: '1465510381731582052' },
  Stratagems: { id: '1465510428812513499' },
  EternalWar: { id: '1465510330632241204' },
  WeeklyClash: { id: '1575853902841122867' },
  TrueSolo: { id: '1465510223740534987' },
  CrucibleMode: { id: '1555611315148693624' },
  ChaosSiegeMode: { id: '1555621876187791360' },
  EWCathedrum: { id: '1531597629535027200' },
  EWTomb: { id: '1531597610136113152' },
  EWMausoleum: { id: '1531597638854774926' },
  EWBastion: { id: '1531597643950723202' },
  EWBridge: { id: '1531597624573169734' },
  EWSanctum: { id: '1531597606030147654' },
  EWFacility: { id: '1531597633603239956' },
  EWAnnihilation: { id: '1544251873823952896', animated: true },
  EWCaptureControl: { id: '1544251868337807382', animated: true },
  EWSeizeGround: { id: '1544251870891999242', animated: true },
  EWHelbruteOnslaught: { id: '1532665054078570649', animated: true },
  SubstantialDifficulty: { id: '1575850465051156492', animated: true },
  RuthlessDifficulty: { id: '1530234853877092392', animated: true },
  LethalDifficulty: { id: '1530234858075455538', animated: true },
  AbsoluteDifficulty: { id: '1530234856284487751', animated: true },
  NormalDifficulty: { id: '1530234861288423485', animated: true },
  HardDifficulty: { id: '1530235689596358726', animated: true },
  Geneseed: { id: '1530158922671980544', animated: true },
  LostGeneseed: { id: '1530027514678874202', animated: true },
  MedicaeStimm: { id: '1483051453894365336' },
  RestorativeStimm: { id: '1507821624202887291' },
  ArmorBoost: { id: '1552986026715385908' },
  MeltaBomb: { id: '1552986030783598632' },
  FragGrenade: { id: '1552986042364076182' },
  ShockGrenade: { id: '1552986028594438174' },
  KrakGrenade: { id: '1552986040334155866' },
  PyreblasterCanister: { id: '1552986033459822652' },
  AmmoCache: { id: '1552986038299926589' },
  ArmouryMasterCrafted: { id: '1530234841625526372', animated: true },
  ArmouryArtificer: { id: '1530234845207462059', animated: true },
  ArmouryRelic: { id: '1530234848227364936', animated: true },
  ArmouryHeroic: { id: '1530234850382975046', animated: true },
  UltrixProbatus: { id: '1552804207076311090', animated: true },
  DracoPrimusUltrix: { id: '1552806841363337417', animated: true },
  ImmortalisVigili: { id: '1530525801240330271', animated: true },
  ImmortalisSolituus: { id: '1555885873181229126', animated: true },
  CineresVigili: { id: '1530526086155341824', animated: true },
  ArdensVigili: { id: '1530526582081454181', animated: true },
  TomeofNocturne: { id: '1546236704040685668' },
  EventChroniclerofNocturne: { id: '1538728118607544330' },
  EventTheBurningWalk: { id: '1528142657501794354' },
  EventTheFireVigil: { id: '1518549843939688478' },
  EventFortressOfKhorne: { id: '1548111678082781286' },
  EventGardensOfNurgle: { id: '1525154131650678874' },
  EventLabyrinthofTzeentch: { id: '1528142565541417072' },
  EventTemptationsofSlaanesh: { id: '1571674743302787234' },
  CompleturFacta: { id: '1530544864591089714', animated: true },
  Minoris: { id: '1568567429334966293', animated: true },
  Majoris: { id: '1568567421990739988', animated: true },
  Extremis: { id: '1568567410129244260', animated: true },
  Terminus: { id: '1530003364501393498', animated: true },
  Tyranid: { id: '1513481402358960168' },
  Chaos: { id: '1513481373397028975' },
  '18thLegion': { id: '1530996399636877503', animated: true },
  Absolute: { id: '1454964118145728695' },
  BattleSimulator: { id: '1552382555154554900', animated: true },
  Buff: { id: '1530280101151768706', animated: true },
  Debuff: { id: '1530280093044445244', animated: true },
  ClassRank: { id: '1552989483023204443' },
  DraconisMedals: { id: '1516365615257096213' },
  Incapacitations: { id: '1530530320657416192', animated: true },
  LaurelsOfVictory: { id: '1530235871549329418', animated: true },
  Proctor: { id: '1536673923918209125', animated: true },
  Melee: { id: '1496465927636516905' },
  Ranged: { id: '1496465661432692907' },
  SallySkull2: { id: '1519638021698490441' },
  SallySkull1: { id: '1519638030804058122' },
  Wing1: { id: '1544271394450317422', animated: true },
  Wing2: { id: '1544271390176321656', animated: true },
}

// Our own server's emoji in place of one of the other server's, where a post leaves that out (engine `em`)
export const OURS = {
  Geneseed: 'zGeneseed',
  Terminus: 'zTerminus',
  Buff: 'zBuff',
  Debuff: 'zDebuff',
  Absolute: 'zAbsolute',
  AbsoluteDifficulty: 'zAbsolute',
  ArmouryRelic: 'zArmouryData',
  UltrixProbatus: 'AcUltrixProbatus',
  DracoPrimusUltrix: '1stDracoPrimusUltrix',
  ImmortalisVigili: 'AcImmortalisVigili',
  CineresVigili: 'AcCineresVigili',
  ArdensVigili: 'AcArdensVigili',
  CompleturFacta: 'AcCompleturFacta',
}

/**
 * Splits a message into messages of at most max characters, at line ends; a heading line (#) starts a new message
 * when the one before is at least half full, so a section is not cut from its title. A line longer than max breaks at
 * its last space within max (a link stays whole), else it is cut. Too long for one, it splits first before the Gameplay
 * Requirements (a rank's Verification): the head and its Requirements, then the rest, each further as above (user, 2026-12-22).
 */
export function splitMessage(text, max) {
  const at = text.length > max ? text.search(/^## (?:.*\bGameplay Requirements|Verification)\b/m) : -1
  if (at > 0) return [...splitLines(text.slice(0, at), max), ...splitLines(text.slice(at), max)]
  return splitLines(text, max)
}
function splitLines(text, max) {
  const out = ['']
  for (let line of text.split('\n')) {
    while (line.length > max) {
      const at = line.lastIndexOf(' ', max)
      out.push(at > 0 ? line.slice(0, at) : line.slice(0, max))
      line = at > 0 ? line.slice(at + 1) : line.slice(max)
    }
    const cur = out[out.length - 1]
    const joined = cur ? cur + '\n' + line : line
    if (joined.length > max || (line.startsWith('#') && cur.length > max / 2)) out.push(line)
    else out[out.length - 1] = joined
  }
  return out.map((m) => m.trim()).filter(Boolean)
}
