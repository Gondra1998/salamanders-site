// Where each card's requirement post lives on the guild: card key → "channel" or "channel/message".
// The site owner OK'd these links in the public repo (2026-12-09). DOCKET_LINKS in server/.env may still override any of them.
import { GUILD_ID } from '../archive/registry'

const PATHS = {
  crux: '1531697905260429503',
  wiseShield: '1433848218545950780/1523430399370596383',
  reliquii: '1433854037387776204/1467705771981668486',
  completur: '1433854037387776204/1467705771981668486',
  defender: '1433854037387776204/1467705771981668486',
  sgtArms: '1433854037387776204/1480660091655946243',
  irae: '1433850967144530081/1580139960693170257',
  numquam: '1433850967144530081/1580139960693170257',
  aeternum: '1433850967144530081/1580139960693170257',
  punctum: '1433850967144530081/1580139960693170257',
  appDisciple: '1482055886494109776',
  app0: '1482055886494109776',
  app1: '1482055886494109776',
  app2: '1482055886494109776',
  app3: '1482055886494109776',
  app4: '1482055886494109776',
  app5: '1482055886494109776',
  app6: '1482055886494109776',
  app7: '1482055886494109776',
  domLegionarii: '1531716598384169070',
  domOppugnatores: '1531716598384169070',
  domSpeculatores: '1531716598384169070',
  domSignifer: '1531716598384169070',
  domSagittarii: '1531716598384169070',
  domPrincipii: '1531716598384169070',
  domTechnicus: '1531716598384169070',
  domMinister: '1531716598384169070',
  domTotalum: '1531716598384169070',
  mors: '1433850967144530081/1467671576039133274',
  obsidio: '1433850967144530081/1467671576039133274',
  ardens: '1433850967144530081/1467671613737533687',
  apoVault: '1516166692492021900',
  apoMedica: '1516166692492021900',
  apoWarp: '1516166692492021900',
  apoCustis: '1516166692492021900',
  apoLitany: '1516166692492021900',
  apoSublata: '1516166692492021900',
  armMech: '1433525232265859264',
  armOmni: '1433525232265859264',
  armPraeceptor: '1433525232265859264',
  divineWard: '1479539044919545907',
  libHammer: '1479539044919545907',
  libTempestas: '1479539044919545907',
  libPyriel: '1479539044919545907',
  libWarp: '1479539044919545907',
  libPericula: '1479539044919545907',
  blackHelm: '1456009856925437993',
  recDevourer: '1456009856925437993',
  recFlame: '1456009856925437993',
  recAsh: '1456009856925437993',
  recShield: '1456009856925437993',
  rkRecruit: '1411097378554904627',
  rkScout: '1430747166707552347',
  rkBattleBrother: '1411098216903999558',
  rkCompanyVeteran: '1411101258881826866',
  rkTerminator: '1531691326108602518',
  rkScoutSergeant: '1436361289688416327',
  rkSergeant: '1411104575280250911',
  rkVeteranSergeant: '1411107367248068760',
  rkVeteranSergeantFiredrakePath: '1411107367248068760',
  rkLieutenant: '1411107968438763520',
  rkCaptain: '1411109409781846179',
  rkJudiciarChaplain: '1411113014609838200',
  rkCompanyChaplain: '1411113014609838200',
  rkReclusiarchChaplain: '1411113014609838200',
  rkHelixAdept: '1411113687351300206',
  rkApothecary: '1411113687351300206',
  rkApothecaryBiologis: '1411113687351300206',
  rkTechAdept: '1411114201744805889',
  rkTechmarine: '1411114201744805889',
  rkCompanyChampion: '1411121988432429160/1411124958645452810',
  rkCompanyAncient: '1411121988432429160/1411124958645452810',
  rkDreadnought: '1411121988432429160/1411124958645452810',
  rkOtherClassificationDreadnought: '1411121988432429160/1411124958645452810',
  rkArchivistLibrarian: '1411121988432429160/1411124958645452810',
  rkMasteroftheForge: '1411114201744805889/1411121112380735630',
  rkMasterofSanctity: '1411113014609838200/1411121287706972332',
  rkChiefApothecary: '1411113687351300206/1411121471123755109',
  rkChiefLibrarian: '1411114633250472020/1411125507432513710',
  rkVenerableDreadnought: '1411121988432429160/1411124958645452810',
  rkChapterMaster: '1411120797434511563',
  rkPyreGuard: '1411120797434511563',
  rkPrimarchtheLordofDrakes: '1411120797434511563',
  rkFiredrakesstCompany: '1337819692445728768',
  _dmApp: '1482055397102715061',
  _dmTable: '1373057475091107981/1456854094949122208',
  _libAccess: '1322056088865996907/1564766537540173835', // the announcement that opened the Librarium accolades to all (their Requirements)
  rkLexicanium: '1411114633250472020',
  rkCodicier: '1411114633250472020',
  rkEpistolary: '1411114633250472020',
  evHelbrutes: '1578809259766845631',
  iraeLegionarii: '1433850967144530081/1580139960693170257',
  iraeOppugnatores: '1433850967144530081/1580139960693170257',
  iraeSpeculatores: '1433850967144530081/1580139960693170257',
  iraeSignifer: '1433850967144530081/1580139960693170257',
  iraeSagittarii: '1433850967144530081/1580139960693170257',
  iraePrincipii: '1433850967144530081/1580139960693170257',
  iraeTechnicus: '1433850967144530081/1580139960693170257',
  numquamLegionarii: '1433850967144530081/1580139960693170257',
  numquamOppugnatores: '1433850967144530081/1580139960693170257',
  numquamSpeculatores: '1433850967144530081/1580139960693170257',
  numquamSignifer: '1433850967144530081/1580139960693170257',
  numquamSagittarii: '1433850967144530081/1580139960693170257',
  numquamPrincipii: '1433850967144530081/1580139960693170257',
  numquamTechnicus: '1433850967144530081/1580139960693170257',
  immortalis: '1433850967144530081',
  immsolo: '1433850967144530081',
  cineres: '1433850967144530081',
  ultrix: '1433850967144530081',
  probatus: '1433850967144530081',
  obluctor: '1433850967144530081',
  proLegionarii: '1433526397783117926',
  proOppugnatores: '1433526397783117926',
  proSpeculatores: '1433526397783117926',
  proSignifer: '1433526397783117926',
  proSagittarii: '1433526397783117926',
  proPrincipii: '1433526397783117926',
  proTechnicus: '1433526397783117926',
  proTotalum: '1433526397783117926',
  perLegionarii: '1433849445182869726',
  perOppugnatores: '1433849445182869726',
  perSpeculatores: '1433849445182869726',
  perSignifer: '1433849445182869726',
  perSagittarii: '1433849445182869726',
  perPrincipii: '1433849445182869726',
  perTechnicus: '1433849445182869726',
  perTotalum: '1433849445182869726',
  perComperio: '1433849445182869726',
  dragonguard: '1467707616074666205',
  stormProven: '1433848218545950780',
  dracoPrimus: '1433848218545950780',
  masterArms: '1433848218545950780',
  seeker: '1433848218545950780',
  art1: '1433848218545950780',
  art2: '1433848218545950780',
  art3: '1433848218545950780',
  art4: '1433848218545950780',
  art5: '1433848218545950780',
  art6: '1433848218545950780',
  art7: '1433848218545950780',
  art8: '1433848218545950780',
  art9: '1433848218545950780',
  combatMaster: '1433848218545950780',
  resilient: '1433848319393927220',
  filius: '1433848319393927220',
  shieldNocturne: '1433848319393927220',
  themis: '1433848319393927220', // the 2nd Company's accolades channel, as its others: its own post's link not known yet
  zulra: '1433848423240568892',
  furnace: '1433848423240568892',
  myze: '1433848423240568892',
  flameborne: '1433848423240568892',
  cicatrix: '1433848533571600395',
  branded: '1433848533571600395',
  ashmantle: '1433848533571600395',
  litany: '1433848533571600395',
  luceior: '1433848644590764113',
  drakeHunter: '1433848644590764113',
  gloomWalkers: '1433848644590764113',
  pyreSentinel: '1433848850652598332',
  ashenVanguard: '1433848850652598332',
  infernus: '1433848850652598332',
  flameforged: '1433848850652598332',
  deliverance: '1433848850652598332',
  finalTempering: '1433848952616124578',
  shepMastery: '1433848952616124578',
  incursion: '1433848952616124578',
  observance: '1433848952616124578',
  shadowFlame: '1433848952616124578',
  purgatus: '1433849139883540522/1542259209473757237',
  tresVictoriae: '1433849139883540522/1542261650327863326',
  castellan: '1433849139883540522/1542264295436320858',
  xenopurge: '1433849139883540522/1542266698390831164',
  xenosbane: '1433849139883540522/1542269446922702879',
  vigilia: '1433849139883540522/1542271840951730227',
  ruptura: '1433849139883540522',
  provocatio: '1433849139883540522',
  evSlaanesh: '1572087306733756478',
  evTzeentch: '1567116462290903133',
  evNurgle: '1558452714336288768',
  evTome: '1546263589269147658',
  evChronicles: '1525414804716781588',
  evBurningWalk: '1525443168164642866',
  evFireVigil: '1517294049365725284',
  drakeTempered: '1360836138385801297/1466819536706601014',
  dmCuprum: '1482055397102715061',
  dmAes: '1482055397102715061',
  dmArgentum: '1482055397102715061',
  dmAureum: '1482055397102715061',
  dmInfinitus: '1482055397102715061',
  ictus: '1433849139883540522',
  decretum: '1433849139883540522',
  venatio: '1433849139883540522',
}
/** A company's own requirements for Company Champion and Ancient, by company (user, 2026-12-28): a line here, and both cards name it. */
export const CO_TITLES = { 1: '1470658916915482708', 5: '1471673319635030026' }
for (const [n, path] of Object.entries(CO_TITLES)) PATHS['_coTitles' + n] = path

export const LINKS = Object.fromEntries(Object.entries(PATHS).map(([k, path]) => [k, `https://discord.com/channels/${GUILD_ID}/${path}`]))

/**
 * Whether a typed text is a whole https link, with a host: only such a one counts as a report, on the card, in the Overview
 * and in a post. Any site will do, and none is asked.
 */
/**
 * The channels reports are posted in (user, 2026-12-22): [name, channel id, link]. Operations in Operations Reports, True Solo
 * runs in Reject Reports, Eternal War matches in Eternal War Reports; applications, aspirations and posts in the member's own thread
 * in Rank Aspirations & Accolades, to be linked into their tracker later.
 */
export const REPORTS = Object.fromEntries(
  Object.entries({
    ops: ['Operations Reports', '1322056090468356099'],
    reject: ['Reject Reports', '1399525795608793208'],
    ew: ['Eternal War Reports', '1373068609311735920'],
    own: ['Rank Aspirations & Accolades', '1360660338210766970'],
    armoury: ['The Armoury', '1360757551008059554'], // the builds' own posts (armoury on a row: its link is a build, not a report)
    rites: ['The Rites of Clear Thought', '1368000348643655871'], // written reviews of a Techmarine's build (a counter's 5th entry)
  }).map(([k, [n, ch]]) => [k, [n, ch, `https://discord.com/channels/${GUILD_ID}/${ch}`]]),
)
/** The channel a Discord message link points into, or '' for any other text. */
export const channelOf = (u) => /^https:\/\/(?:(?:www|ptb|canary)\.)?discord(?:app)?\.com\/channels\/\d+\/(\d+)\/\d+\/?$/.exec((u || '').trim())?.[1] || ''
/** Where a report is posted, for a card whose report goes to a channel of its own (the Siege leaderboards, user 2026-12-22). */
export const CHANNELS = Object.fromEntries(
  Object.entries({ ardens: '1510039656182317116', cineres: '1510039761266671747' }).map(([k, ch]) => [k, `https://discord.com/channels/${GUILD_ID}/${ch}`]),
)
export function isLink(u) {
  if (typeof u !== 'string' || !/^https:\/\/[^\s/?#]\S*$/.test(u.trim())) return false
  try {
    return !!new URL(u.trim()).hostname
  } catch {
    return false
  }
}

/** A row's reports as operations (opsWith, Warp Harvester: a field per kill, one run's report twice where it brought two):
 * each whole link once, trimmed, with the place it first stands in and how many places hold it: [[url, place, kills], …]. */
export const opsOfRow = (list) =>
  list
    .map((u, j) => [isLink(u) ? u.trim() : '', j])
    .filter(([u], j, all) => u && all.findIndex(([v]) => v === u) === j)
    .map(([u, j]) => [u, j, list.filter((v) => isLink(v) && v.trim() === u).length])
