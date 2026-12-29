/**
 * Requirement posts the Docket brings itself, card key → Discord markdown, laid out as on the Discord: the Deathwatch's,
 * the Legion's own accolades, the 1st Company's honours and the Battle Company ranks. A card shows only what it tracks
 * (POSTS, at the end): the whole post stays on the guild, behind the card's Discord link. Emoji are {Name} tokens: the ids come from the server.
 * Italics round bold are _ … _: the site's parser does not read ** inside * … *.
 * The difficulties are named as in the rest of the Docket: Absolute (Hard in the posts), Substantial (Normal).
 */
import { GUILD_ID } from '../archive/registry.js'
import { CATS, CLASSES, DOMX } from './catalogue.js'
import { CO_TITLES, LINKS } from './links.js'

/** A link to another card, by its key: the parser only reads https links, so it has an address of that form. */
export const CARD = 'https://docket/'
// "(see below)" jumps to the post's own modifiers (DocketSourcePost)
export const BELOW = 'https://docket-below/'
const card = (name, k) => `[${name}](${CARD}${k})`
/**
 * A post with the cards it names linked, so a member sees at once where each requirement is explained: each card
 * once, at its first mention, never the post's own card, never inside a link, an emoji, a mention or a heading.
 * A rank only where the member must hold it ("rank of Battle Brother", "Held Sergeant"), not "from a Captain".
 * Longest name first, so "Veteran Sergeant" is not also "Sergeant".
 */
const NAMED = CATS.flatMap(([, , secs]) => secs.flatMap((s) => s[2]))
  .map((a) => [a.n, a.k])
  .sort((p, q) => q[0].length - p[0].length)
  // then a set the posts name as a whole, to its Totalum card that lists every class (after the names: "Promethean
  // Totalum or two class-specific Promethean accolades" links the Totalum by its name)
  .concat(
    ['all Dominus accolades', 'class-specific Dominus accolades', 'Dominus Class accolades'].map((n) => [n, 'domTotalum']),
    ['Promethean', 'Peritus'].flatMap((w) => ['accolades', 'accolade'].map((s) => [`class-specific ${w} ${s}`, w === 'Peritus' ? 'perTotalum' : 'proTotalum'])),
  )
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// left as they are: a "Role & Significance" section (to its next heading), links, Discord emoji and mentions, {Emoji}, headings
const KEEP = /(^#+ [^\n]*Role & Significance[^\n]*(?:\n(?!#)[^\n]*)*|\[[^\]]*\]\([^)]*\)|<[^>]*>|\{\w+\}|^#.*$)/m
export function linkCards(text, self = '') {
  let out = text
  for (const [n, k] of NAMED) {
    if (k === self || out.includes(`${CARD}${k})`)) continue // already linked, as the Dominus posts do
    const rank = k.startsWith('rk'),
      // a rank: only the member's own, after "rank of" or "Hold"/"Held" (bold, "the" or an emoji between), not "an officer ranked Sergeant"
      re = rank
        ? new RegExp(`(?<=(?:rank of|\\bHold|\\bHeld) (?:the )?(?:\\{\\w+\\} |<a?:\\w+:\\d+> )?\\**)${esc(n)}(?![\\w'])`)
        : new RegExp(`(?<![\\w'])${esc(n)}(?![\\w'])(?!\\** (?:does not count|not included))`) // not "(Numquam Amicus does not count)"
    const parts = out.split(new RegExp(KEEP.source, 'gm'))
    const at = parts.findIndex((p, i) => i % 2 === 0 && re.test(p))
    if (at < 0) continue
    parts[at] = parts[at].replace(re, `[${n}](${CARD}${k})`)
    out = parts.join('')
  }
  return /^#+ Modifier/m.test(out) ? out.replace(/\(see below\)/g, `([see below](${BELOW}))`) : out
}

/** Where the card's own ticks (operations, requirements) stand in the post. */
export const CHECKS = '\n<checks>\n'

const ABS = '{AbsoluteDifficulty} **Absolute**'
const SUB = '{SubstantialDifficulty} **Substantial**'
const DW = '{DWDeathwatch} **Deathwatch**'

// Modifiers: what each does, in the game's words.
const BUFFS = {
  'Astra Militarum': 'Imperial Troopers spawn.',
  Avenger: 'Last brother standing temporarily gains a significant increase to attack and defense.',
  Beset: 'Both enemy factions spawn.',
  "Butcher's Gifts": 'Enemy Executions heal Squad Members within a 7 metre radius for 20% health, but do not heal you.',
  'Combat Mastery': 'Melee or Ranged Damage increases, with the bonus switching every 15 seconds.',
  'Deep Pockets': 'Ammo Reserve is doubled.',
  'Doomed Offensive': 'The lower your Health, the more damage you deal.',
  'Enemy Sighted': 'Ranged kills restore Armour based on enemy threat level.',
  'Hallowed Relic': 'A random player carries a Hallowed Relic that heals nearby allies and boosts their damage by 50%.',
  'Harvest of Vitae': 'You have no contested Health, and Executions restore a fixed amount of Health.',
  'Imperial Fervour': '"For the Emperor!" shout increases Damage dealt for a short time.',
  'Larraman Cells': 'Health is passively restored at a slow rate.',
  'Intelligence Lapse': 'The enemy faction that does not usually appear spawns instead.',
  'Point Blank': 'Ranged Damage at less than 10 metres is increased by 75%.',
  Migraine: 'Headshot kills explode the enemy, dealing Damage to other enemies.',
  'Rhythm of Carnage':
    'Melee damage is reduced by 70%, Consecutive melee attacks increase in power to 300%. The bonus resets if no melee damage is dealt for 4 seconds.',
  Sharpshooter: 'Ranged damage at ranges greater than 10 meters is increased by 75%.',
  Surplus: 'You can carry twice as much Equipment. Equipment spawns are doubled.',
  'Technological Revolution': 'Ability Charge restoration is significantly faster.',
  Unshaken: 'You do not lose control upon taking Heavy Hits, and you cannot be knocked back.',
  'Unleashed Fury': 'Executing an enemy boosts your damage dealt by 200% for 8 seconds.',
  'We Stand as One': 'Medicae Stimms also heal Squad Members within a 7-metre radius.',
}
const DEBUFFS = {
  'Buffed Enemies': 'Enemies have increased Health and Damage.',
  'Close In': 'Ranged Damage is greatly reduced, but Melee Damage is increased.',
  'Coordinated Calls': 'Reinforcements are called by several enemies simultaneously.',
  Corrosion: 'Damage received is continuously increased with Mission duration up to a limit.',
  'Depleted Armour': 'No Armour Boosts are available, and Squad Members only have one Armour Segment.',
  'Detonation Risk': 'Exploding objects are more common and much more dangerous in terms of radius and Damage.',
  'Effective Taunt': 'Every wave has enraged Majoris enemies.',
  'Extreme Challenge': 'The number of Extremis enemies spawned is increased, and they are encountered more frequently.',
  'Hardened Skins': 'Enemies are not staggered by the first 3 hits. Damage is still dealt.',
  'Hazardous Environment': 'Enemies spread Toxic or Corruption zones, depending on their faction.',
  'Heavy Caliber': "Secondary Weapon's Damage is greatly reduced, but Primary Weapon's Damage is increased.",
  Hunted: 'An unkillable Lictor constantly pursues you. Dealing enough Damage scares it away for a brief time.',
  'Killer Instinct': 'Ability Charge is restored only by kills.',
  'Major Challenge': 'The number of Majoris enemies spawned is heavily increased. The number of Minoris enemies spawned is heavily reduced.',
  'Meat for the Slaughter': 'The number of Minoris enemies spawned is heavily increased. The number of Majoris enemies spawned is reduced.',
  'On the Clock': 'The Mission has a timer, which can be extended by kills and checkpoints. If the timer runs out, the Mission is aborted.',
  'Posthumous Proliferation': 'Slain enemies spawn Spores or Chaos Skulls (depending on faction).',
  Scavenger: "No Ammo Caches and Ammo Boxes are available, but each melee kill restores 2% of your Primary and Secondary Weapons' Ammo.",
  'Spoils of War': 'There are no pickups on the missions. Kill enemies to acquire pickups.',
  Summoner: 'Every uninterrupted Call for Reinforcements summons an Extremis enemy.',
  'Supremacy of the Strong': 'Terminus-level enemies are stronger.',
  'Suspicious Behavior': 'Firearms and explosives deal friendly fire Damage.',
  Tsunami: 'All enemy waves are massive, but waves are less frequent.',
  'Twice the Foe': 'There are twice as many Terminus-level enemies.',
  'Warp Storm': 'A psychic storm periodically hits.',
  'You Only Live Once': 'You do not respawn after death.',
}
const mod = (n) => {
  const buff = n in BUFFS
  if (!buff && !(n in DEBUFFS)) throw new Error('Unknown modifier: ' + n)
  // the description in *…*: the card sets it smaller (DocketSourcePost, strong + em)
  return `- {${buff ? 'Buff' : 'Debuff'}} **${n}** *— ${buff ? BUFFS[n] : DEBUFFS[n]}*`
}

const quote = (lines) => lines.map((l) => '> ' + l)
const incaps = (max, each = ' for __each__ Operation') => `    - Have ${max} **team** {Incapacitations} incapacitations${each}.`
const SECURE = '  - Secure the {Geneseed} **Geneseed**, extract (at least) **1x {ArmouryRelic} Armoury Data** and achieve {Terminus} **Extermination Rank A**.'
const siege = (difficulty, wave, max, alone) => [
  `- On ${difficulty} difficulty, complete **one (1)** Siege to **Wave ${wave}**${alone ? ', **without** calling Valtus' : ''}.`,
  `  - With a total **team** {Incapacitations} incapacitation count of **no more** than **${max}**.`,
]

/**
 * One post. lore; duty: an accolade, on active duty (an Oath is sworn on it); limits: weapon restrictions; ops and
 * sieges: the gameplay lines; shots: how many screenshots, gear: with the loadout; note; mods: [heading, names] sets.
 */
const shotLines = ({ sieges, shots, gear, note }) => [
  `- Requires a **total of ${shots} Screenshots.** — _(Reports with missing screenshots will **not** be counted.)_`,
  '  - (1) Screenshot of the Victory (Objectives) screen.',
  '  - (3) Screenshot of Individual player statistics — one for each participant.',
  '  - (1) Screenshot of the Rewards screen.',
  `  - (1) Screenshot showing the active modifiers __in-game__, near the end of the operation.${sieges ? ' (for {Stratagems} Custom Stratagems)' : ''}`,
  ...(gear
    ? [
        '  - (3) Screenshot of your loadout in the last available drop pod.',
        '    - **All three loadout slots** must comply with the stated restrictions.',
        '      - For example, if a weapon or skill type is prohibited, it may not appear in any of the three loadout slots.',
      ]
    : []),
  ...(note ? ['- **Note:** ' + note] : []),
]
function post({ lore, duty, limits = [], ops, sieges, shots, gear, note, mods }) {
  return [
    `> — *${lore}*`,
    '## Requirements',
    ...quote([
      `- Must be completed ${duty ? 'while on **active duty** (Tour) and ' : ''}with two (2) other **active** members in the ${DW}.`,
      '  - _Operation Reports must be completed **after the tour has started**._',
    ]),
    ...(limits.length ? ['## Weapon Restrictions', ...quote(limits.map((l) => '- {WeaponRestriction} ' + l))] : []),
    '## Gameplay Requirements',
    ...quote([
      '### *In {Stratagems} Custom Stratagems, complete the following requirements:*',
      ...ops,
      ...(sieges ? ['### *In {SiegeMode} Siege Mode, complete the following requirements:*', ...sieges] : []),
    ]),
    CHECKS.trim(),
    '## Verification',
    ...quote(shotLines({ sieges, shots, gear, note })),
    '## Modifier Requirements',
    ...mods.flatMap(([title, names]) => quote([...(title ? ['### ' + title] : []), ...names.map(mod)])),
  ].join('\n')
}

const SEE = 'with specific stratagem modifiers active (see below).'
const TYRANID = '{Tyranid} **Tyranid**'
const ONE = '**no more** than **one (1)**'

// The Legion's own accolades (Survivalist, Siege, Custom Stratagems) and the 1st Company's.
const lines = (...parts) => parts.flat().join('\n')
const TICKS = CHECKS.trim()
const DATA = '**1x {ArmouryRelic} Armoury Data**'
const CHANGES = '-# ❗ *Subject to change as new patches and updates may reshape the battlefield.*'
const VETERAN = '{Co1stFiredrakes} **Firedrake Veteran** or higher'

const ONE_AT_A_TIME =
  'Survivalist Accolades are mutually exclusive. A member may only hold one accolade from this category at a time. When a higher-difficulty accolade is earned, any lower-difficulty Survivalist Accolade will be removed.'
const survivalist = (difficulty, whose, team, cls) =>
  lines(
    '## Gameplay Requirements',
    quote([
      `- Complete **every mission** on ${difficulty} difficulty while meeting the following requirements:`,
      ...(cls ? [`  - Using the {zclass${cls.toLowerCase()}} **${cls}** for __every__ mission.`] : []),
      `  - **Zero (0) ${whose}** {Incapacitations} incapacitations.`,
      '  - {Geneseed} **Geneseed** secured.',
      `  - At least ${DATA} secured.`,
      '  - {Terminus} **Extermination Rank A**.',
      '- ' + team,
    ]),
    TICKS,
    // a class run stands beside the Survivalist accolade it repeats, so the one-at-a-time rule is not its own
    cls ? [] : '-# ' + ONE_AT_A_TIME,
  )
const ANY_TEAM = 'All team members must belong to the **XVIIIth Legion**, but the same members are not required for every mission.'
const WITH_LEGION = 'Must be completed with at least **one (1)** other member of the **XVIIIth Legion**.'
const ALL_THREE = 'All **three (3)** team members must be **XVIIIth Legion** members.'
// each accolade's own entry in the Hall of Champions
const CHAMPIONS = (msg) =>
  `-# Obtaining this accolade will place you in the {LaurelsOfVictory} [Hall of Champions](https://discord.com/channels/${GUILD_ID}/1529447290509459616/${msg}).`

const wave25 = (title, difficulty, points, clean, team, champions) =>
  lines(
    `> — *${title}*`,
    '## Gameplay Requirements',
    quote([
      `- Complete **Wave 25** in {SiegeMode} Siege Mode on ${difficulty} difficulty.`,
      `- Provide a screenshot of the victory screen showing **Wave 25 Completed**${points ? ` and the **${points} Requisition Points** reward` : ''}.`,
      `- Provide the statistics of all players, showing ${clean}.`,
      '- ' + team,
    ]),
    champions ? CHAMPIONS(champions) : [],
  )
const NO_TEAM = '**no** {Incapacitations} **incapacitations** for the entire squad'
const NO_OWN = '**no personal** {Incapacitations} **incapacitations** for the member pursuing this accolade'

const leader = (title, name, difficulty, rival, extra = []) =>
  lines(
    `> — *${title}*`,
    '## Requirements',
    quote([
      `- The {SiegeMode} Siege Mode ${difficulty} Difficulty Leader Accolade.`,
      `- Awarded to the team that completes the highest wave in ${difficulty} Siege Mode.`,
      '  - If multiple teams reach the same wave, the team with fewer total incapacitations takes the lead.',
      '  - If both the completed wave and total incapacitations are tied, all six members receive the accolade.',
      `- To apply, post the Siege Operation Report in the **operations-reports** channel, then forward it to the Apothecarion **${name}** leaderboard forum post.`,
      '- This event-based accolade **resets with each major patch** and stays open for contest throughout the patch. When a new patch release date is confirmed, it locks to the highest submission, and that becomes the previous patch record.',
      `- Any team that holds the record for ${rival} is ineligible to compete for **${name}** as well.`,
      ...extra,
    ]),
  )

const SUBSTITUTES = [
  '- Teams must begin with **three (3)** original brothers.',
  '  - Up to **two (2)** substitutions may be made if members become unavailable.',
  '    - For any mission to count toward the team’s run, at least **two (2)** of the original **three (3)** must be present; substituted-out brothers may retain progress if they finish their remaining missions with at least **one (1)** original teammate.',
]
const CUSTOM = '### *In {Stratagems} Custom Stratagems, complete the following requirements:*'
const proctor = (members) => [
  '- List the proctor below the **Members** section of the operation report, as an example:',
  `  - **Members:** ${members}`,
  '  - **Proctor:** @Proctor',
  '- The proctor must confirm the correct modifiers and successful completion by reacting to the report with ✅.',
  '- *For NCOs and above, proctoring counts toward operation completion requirements.*',
]
const ultrixPost = (who, team, incapacitations, champions, geneseed = true) =>
  lines(
    '## Requirements',
    quote([`- ${who} must hold the rank of {Co7thSonsOfNocturne} **Scout** or higher within the XVIIIth Legion.`, ...team]),
    '## Gameplay Requirements',
    quote([
      CUSTOM,
      `- On ${ABS} difficulty, complete **all operations** ${SEE}`,
      `  - ${geneseed ? 'Secure the {Geneseed} **Geneseed**, extract' : 'Extract'} (at least) ${DATA} and achieve {Terminus} **Extermination Rank A**.`,
      incaps(incapacitations),
    ]),
    TICKS,
    '## Verification',
    quote([
      '- Standard after-action reports: **one (1)** screenshot of the Victory (Objectives) screen and **three (3)** screenshots of player stats.',
      '- A screenshot or video of the active modifiers __in-game__ (preferably near the end of the operation).',
    ]),
    '## Modifier Requirements',
    quote(['Deep Pockets', 'Extreme Challenge', 'Buffed Enemies', 'Twice the Foe'].map(mod)),
    CHAMPIONS(champions),
  )
// long sets: the posts give only names, the card adds what each does (mod throws on an unknown name)
const named = (_icon, names) => names.map(mod)
const dracoSet = (last) => [
  ...named('Buff', ['Technological Revolution', 'Deep Pockets', 'Unshaken']),
  ...named('Debuff', [
    'Buffed Enemies',
    'Hardened Skins',
    'Supremacy of the Strong',
    'Extreme Challenge',
    'Summoner',
    'Effective Taunt',
    'Coordinated Calls',
    'Twice the Foe',
    'Spoils of War',
    last,
  ]),
]

// Dominus: the same post for every class but its restrictions; the modifiers come from the card itself
const ITEM = Object.fromEntries(CATS.flatMap(([, , secs]) => secs.flatMap((s) => s[2])).map((a) => [a.k, a]))
const BROTHER = `Hold the rank of ${card('Battle Brother', 'rkBattleBrother')} or higher.`
const DOMINUS = {
  Legionarii: [
    '- The team must have a **minimum combined ranged damage of 60,000 for each Tyranid operation** and **minimum combined ranged damage of 50,000 for each Chaos operation**.',
    '- Tactical is the In-Game-Leader (IGL): The Tactical is responsible for putting the squad into the **right formation** — safe positioning, clear sightlines, and **ready to fire** the moment the scan lands. Their role is to **set the pace**, **control the angles**, and make sure the **team is locked in and focused on the marked enemy.**',
  ],
  Oppugnatores: [
    '- Your team Brothers are only allowed to use **Bolt Weapons**.',
    '- The Assault must have at least **500 kills** on the **Tyranid** missions and **300 kills** on the **Chaos** missions.',
  ],
  Speculatores: ['- No Unmatched Zeal or Adrenaline Rush allowed.'],
  Signifer: [
    '- You must act as the front line holder, protect your brothers from harm and slay the enemies of mankind. You are only allowed a maximum of **500 Ranged Damage** on the Operation Reports.',
    '- Your Brothers are restricted to {ArmouryArtificer} Artificer Melee Weapons only.',
  ],
  Sagittarii: [
    '- You must act as the sole fire support. You are only allowed a maximum of **500 Melee Damage** on the Operation Reports.',
    '- Your Brothers are restricted to melee damage only. They are allowed a maximum of **500 Ranged Damage** on the Operation Reports.',
  ],
  Principii: [
    '- Heavy must deploy with an entirely unique primary and secondary weapon loadout for every operation, proving your versatile wrath across the battlefield.',
    '- Each operation requires a loadout photo and a unique loadout, no repeats: an in-game photo of the loadout at the last Drop Pod of the operation.',
  ],
  Technicus: ['- You must use your Sentry Turrets to their full potential. The Techmarine is not allowed to have more than **300 kills**.'],
}
const DOMINUS_HEAD = { Signifer: 'Front Line Support Restrictions', Sagittarii: 'Fire Support Restrictions' }
const dominus = (cls, latin) => {
  const icon = `{zclass${cls.toLowerCase()}}`,
    extra = latin === 'Signifer'
  return lines(
    '## Requirements',
    quote([
      '- ' + BROTHER,
      `- {AcPeritus${latin}} ${card('Peritus ' + latin, 'per' + latin)} achieved.`,
      `- ${card('Reliquii ' + latin, 'reliquii' + latin)}: Every weapon the ${icon} **${cls} Class** can have must be max level {ArmouryRelic} **Relic** Tier (${DOMX[latin].slots.join(', ')}).`,
    ]),
    '## Gameplay Requirements',
    quote([
      `- In {Stratagems} **Custom Stratagems** on ${ABS} difficulty run **two (2) full {Tyranid} Tyranid** Operations and **two (2) full {Chaos} Chaos** Operations playing as the ${icon} **${cls} Class.**`,
      '  - Secure the {Geneseed} Geneseed, extract 1x {ArmouryRelic} Armoury Data, and achieve {Terminus} Extermination Rank A with **zero (0) team** incapacitations for each Operation.',
      '    - **Geneseed Exclusion** (not required): Obelisk',
      '    - **Disqualified Operations:** Vox Liberatis, Disruption, and Purgation',
      '- _Completed **after the posting date** of this accolade._',
    ]),
    // a section of its own: the card, which shows only what it tracks, shows every "… Restrictions" section too
    `## ${DOMINUS_HEAD[latin] || 'Mission Restrictions'}`,
    quote(DOMINUS[latin]),
    TICKS,
    '## Verification',
    quote([
      `- Total of **${extra ? 'eight (8)' : 'six (6)'}** Screenshots.`,
      '  - **One (1)** Victory (Objectives) screen.',
      "  - **Three (3)** Each participant's stats.",
      '  - **One (1)** Armoury Data.',
      '  - **One (1)** Active modifiers __in-game__ (near the end of the operation).',
      ...(extra ? ['  - **Two (2)** Helpers with {ArmouryArtificer} Melee Weapons Loadout **(In-Game Drop Pod)**.'] : []),
    ]),
    '## Modifier Requirements',
    quote(ITEM['dom' + latin].mods.map(([, n]) => mod(n))),
  )
}
const DOMINUS_POSTS = {
  ...Object.fromEntries(CLASSES.map(([cls, latin]) => ['dom' + latin, dominus(cls, latin)])),
  domMinister: lines(
    '## Requirements',
    quote([
      '- ' + BROTHER,
      '- Complete **twelve (12)** Dominus Class Missions (as the Minister).',
      '- You can only help one brother with their classes (the **four (4) required** operations), so you would have to help **three (3)** unique members.',
      '  - One set of Dominus Class Missions must assist a member from your company.',
      '  - All other Dominus Class Missions must assist a different member of the XVIIIth Legion (each time) and must be outside of your company.',
    ]),
    TICKS,
  ),
  domTotalum: lines(
    '## Requirements',
    quote([
      '- ' + BROTHER,
      `- {AcDominusMinister} ${card('Dominus Minister', 'domMinister')} achieved.`,
      '- All class Dominus accolades achieved: ' +
        CLASSES.map(([, latin]) => `{AcDominus${latin}} ${card('Dominus ' + latin, 'dom' + latin)}`).join(' · ') +
        '.',
    ]),
    TICKS,
  ),
}

const LETHAL = '{LethalDifficulty} **Lethal**'
const SURV = {
  irae: [ABS, 'team', ANY_TEAM],
  numquam: [ABS, 'personal', WITH_LEGION],
  aeternum: [LETHAL, 'team', ANY_TEAM],
  punctum: [LETHAL, 'personal', WITH_LEGION],
  // Irae Draconis and Numquam Amicus by class: the same run, one class throughout
  ...Object.fromEntries(CLASSES.map(([cls, latin]) => ['irae' + latin, [ABS, 'team', ANY_TEAM, cls]])),
  ...Object.fromEntries(CLASSES.map(([cls, latin]) => ['numquam' + latin, [ABS, 'personal', WITH_LEGION, cls]])),
}
const LEGION_POSTS = {
  ...DOMINUS_POSTS,
  ...Object.fromEntries(Object.entries(SURV).map(([k, p]) => [k, survivalist(...p)])),
  mors: wave25("The Dragon's Death", SUB, 500, NO_TEAM, ALL_THREE),
  obsidio: wave25('The Solo Siege', SUB, 500, NO_OWN, WITH_LEGION),
  immortalis: wave25('The Immortal Vigil', ABS, 0, NO_TEAM, ALL_THREE, '1567824379381813279'),
  immsolo: wave25('The Immortal Solo Vigil', ABS, 0, NO_OWN, WITH_LEGION),
  ardens: leader('The Burning Vigil', 'Ardens Vigili', SUB, '{CineresVigili} **Cineres Vigili** (Absolute Siege)', [
    '- Members of the {Co1stFiredrakes} **Firedrakes** are ineligible for **Ardens Vigili** and may compete only for {CineresVigili} **Cineres Vigili** (Absolute Siege).',
  ]),
  cineres: leader('The Ash Vigil', 'Cineres Vigili', ABS, '{ArdensVigili} **Ardens Vigili** (Substantial Siege)', [
    '- Any team that applies for a **Loyalist** Siege record cannot also apply for a {Chaos} **Chaos** Siege record, and vice versa.',
  ]),
  probatus: lines(
    '> — The purpose of this accolade is essentially a practice run on {AcUltrixDraconis} **Ultrix Draconis**, for members to challenge themselves with the same modifiers, but the downs now being limited as per the requirements below.',
    ultrixPost('All 3 members', [], '**no more** than **eight (8)**', '1529465631634886797', false),
  ),
  ultrix: ultrixPost('All 3 members', ['### Team composition:', ...SUBSTITUTES], '**zero (0)**', '1529454414438465647'),
  obluctor: lines(
    '## Requirements',
    quote([
      '- Form a team consisting of **only** XVIIIth Legion members.',
      '### Team composition:',
      ...SUBSTITUTES,
      '- True Duo (bots deactivated) is optional.',
    ]),
    '## Gameplay Requirements',
    quote([
      CUSTOM,
      `- On ${ABS} difficulty, survive **any ten (10) unique operations** (5 {Tyranid} Tyranid / 5 {Chaos} Chaos) ${SEE}`,
      '  - Achieve (at minimum) {Terminus} **Extermination Rank B** for __each__ Operation.',
      '  - There are **no (0)** {Incapacitations} incapacitation limits. Current Mission Objective: __Survive__',
      '- **Only one (1) dual faction operation** (i.e. Vox/Disruption/Purgation) can be used towards the 5 Tyranid / 5 Chaos operation count.',
    ]),
    TICKS,
    '## Verification',
    quote([
      '- Standard operation reports: **one (1)** screenshot of the Victory (Objectives) screen and **three (3)** screenshots of player stats.',
      '- **One (1)** screenshot in the battle barge showing all three team members with the selected mission and the **17 modifiers** active.',
      '- A screenshot or video of the **4 shown modifiers** __in-game__ (preferably near the end of the operation).',
      '### Furthermore,',
      '- Verification requires a proctor of **Lieutenant rank**, or specialty equivalent (i.e. Biologis, Reclusiarch, etc.) or higher to witness (live stream or video) **two (2) of the ten (10)** operations: one {Chaos} Chaos and one {Tyranid} Tyranid.',
      ...proctor('@Member 1, @Member 2, @Member 3'),
    ]),
    '## Modifier Requirements',
    quote([
      '### Buffs',
      ...named('Buff', ['Technological Revolution', 'Deep Pockets', 'Avenger', 'Enemy Sighted', 'Surplus', 'Doomed Offensive', "Butcher's Gifts"]),
      '### Debuffs',
      ...named('Debuff', [
        'You Only Live Once',
        'Buffed Enemies',
        'Hardened Skins',
        'Supremacy of the Strong',
        'Extreme Challenge',
        'Hunted',
        'Summoner',
        'Effective Taunt',
        'Coordinated Calls',
        'Twice the Foe',
      ]),
    ]),
    CHAMPIONS('1529457294016909464'),
  ),
  dracoPrimus: lines(
    '## Requirements',
    quote([`- Hold the rank of ${VETERAN}.`]),
    '## Gameplay Requirements',
    quote([
      CUSTOM,
      `- On ${ABS} difficulty, complete **all operations** ${SEE}`,
      `  - Secure the {Geneseed} **Geneseed**, extract (at least) ${DATA} and achieve {Terminus} **Extermination Rank A**.`,
      incaps('**zero (0)**'),
      ...SUBSTITUTES,
    ]),
    TICKS,
    '## Verification',
    quote([
      '- Requires a **total of seven (7) Screenshots.** — _(Reports with missing screenshots will **not** be counted.)_',
      '  - (1) Screenshot of the Victory (Objectives) screen.',
      '  - (3) Screenshots of Individual player statistics — one for each participant.',
      '  - (1) Screenshot of the Rewards screen.',
      '  - (1) Screenshot showing the active modifiers __in-game__, near the end of the operation.',
      '  - (1) Screenshot in the battle barge consisting of all three team members with the selected mission and the 13 modifiers active.',
      '- **Two (2) operations** (one full {Chaos} Chaos and one full {Tyranid} Tyranid) require verification by a proctor of **Lieutenant rank** (or specialty equivalent; i.e. Biologis, Reclusiarch, etc.) or higher to witness (live stream).',
      ...proctor('@Member 1, @Member 2, @Member 3'),
    ]),
    '## Modifier Requirements',
    quote(['### {Chaos} Chaos operations', ...dracoSet('Posthumous Proliferation'), '### {Tyranid} Tyranid operations', ...dracoSet('Hunted')]),
    '*Note: On hybrid missions, the team may choose between the Tyranid or Chaos operation modifiers.*',
    CHANGES,
  ),
  // the rules to keep in the siege, as a Dominus card's: weapons, and the blessings banned (one this file does not describe yet by name)
  // a section of its own, as a Dominus card's Mission Restrictions: the card folds it behind its Restrictions button
  armMech: lines(
    '## Trial Restrictions',
    quote([
      '- **Four (4)** trial operations for each build: **two (2)** {Chaos} Chaos and **two (2)** {Tyranid} Tyranid operations.',
      '- **No** personal {Incapacitations} downs.',
      '- At least **one (1)** different squad member in each operation.',
      '- **Two (2)** of the three builds on {AbsoluteDifficulty} **Absolute**; **one (1)** may be on {AbsoluteDifficulty} **Absolute** or {LethalDifficulty} **Lethal**.',
    ]),
    TICKS,
  ),
  stormProven: lines(
    '> — _Among the Salamanders, honorific titles are far more than mere operational ranks, they are enduring marks of personal trial, mastery and spiritual resilience etched directly into a Battle-Brother’s legacy. The title of **Storm Proven** signifies a warrior who has endured and mastered the brutal, fire-and-ash tempest of a Nocturnian death-world environment or survived the absolute crucible of catastrophic battlefield hazards. Rooted in the Promethean Cult, it marks a Battle-Brother whose spirit and armor has been tested in the fires of extreme adversity, proving they can stand as an unyielding anvil against the absolute worst forces the galaxy can throw at humanity._',
    '## Requirements',
    quote([`- Hold the rank of ${VETERAN}.`, '- Achieved {AcCruxTerminatus} **Crux Terminatus**.']),
    '## Gameplay Requirements',
    quote([
      '### {Operations} Operations',
      '- Achieve {AcIraeDraconis} **Irae Draconis**.',
      `- Complete **two (2) full** {Tyranid} **Tyranid** and **two (2) full** {Chaos} **Chaos** operations on ${ABS} **True Solo** with **zero (0)** {Incapacitations} incapacitations.`,
      `  - Secure the {Geneseed} **Geneseed**, at least ${DATA} and obtain {Terminus} **Extermination Rank A**.`,
      '  - Operation Reports completed within **Reject Reports**.',
      '### {Stratagems} Custom Stratagems',
      '- Achieve {AcUltrixDraconis} **Ultrix Draconis**.',
      '- Achieve {AcUltimiFinisObl} **Ultimi Finis Obluctor**.',
      '### {SiegeMode} Siege',
      '- Achieve {AcMorsDraconis} **Mors Draconis**.',
      '- Achieve {ImmortalisVigili} **Immortalis Vigili**.',
      '### {EternalWar} Eternal War',
      '- Achieve {AcCompanyVeteran} **Veterancy Rank 30**.',
      '- Have **three (3)** Classes Max Level in Eternal War.',
    ]),
    TICKS,
    CHANGES,
  ),
  wiseShield: lines(
    '> — _The Drop Site Massacre of Isstvan V was an early turning point in the Horus Heresy. After the Eisenstein Loyalists warned Malcador and Rogal Dorn of Horus’ betrayal, Dorn deployed seven Legions to strike the rebels. During the assault, the **Iron Hands, Salamanders, and Raven Guard** were suddenly betrayed by the Alpha Legion, Night Lords, Iron Warriors, and Word Bearers._',
    '>',
    '> _As the Loyalists fell back toward what they believed were friendly lines, the hidden traitors opened fire and trapped them between two attacking forces. In the chaos of that betrayal, the Wise Shield stood as a symbol of steadfast loyalty: brothers who held the line even as the Imperium’s trust shattered around them. Though the three Legions were nearly destroyed, their survivors endured as the Shattered Legions, carrying forward the memory of Isstvan V and the unbroken resolve embodied by the **Wise Shield**. This catastrophe destroyed the Imperium’s belief in its numerical advantage and opened the path for Horus’ advance toward Terra._',
    '## Requirements',
    quote([`- Hold the rank of ${VETERAN} for, at least, **three (3)** months.`]),
    '## Gameplay Requirements',
    quote([
      '- Complete an {AcIraeDraconis} **Irae Draconis** with **Every Class**.',
      '- Achieve {AcImmortalisSolituus} **Immortalis Solituus**.',
      '- Complete **two (2)** {Operations} **Absolute Operations** or {Stratagems} **Absolute Stratagems** with a member of the {Ravenguard} **Raven Guard** and {IronHands} **Iron Hands**.',
      '  - You will need a **minimum of two (2) total operations with both Legions** or **four (4) total operations with separate Legions**.',
      '  - They can be done with both Legions together in one run or one Legion per run.',
    ]),
    TICKS,
    CHANGES,
  ),
  masterArms: lines(
    '## Requirements',
    quote([
      '- Achieved {AcSergeantAtArms} **Sergeant at Arms** within {Co1stFiredrakes} 1st Company.',
      '- {EternalWar} Eternal War {AcCompanyVeteran} Veterancy Level has been maxed out.',
    ]),
    '## Gameplay Requirements',
    quote([
      "- Complete **three (3)** {EternalWar} Eternal War matches of **each** Eternal War Game Mode with **two (2)** Officers or NCO's from each company (e.g. 2 from 1st, 2 from 2nd, 2 from 3rd, etc).",
      '### Eternal War Game Modes',
      '- {EWAnnihilation} Annihilation',
      '- {EWCaptureControl} Capture and Control',
      '- {EWSeizeGround} Seize Ground',
      '- {EWHelbruteOnslaught} Helbrute Onslaught',
    ]),
    TICKS,
    '## Example',
    quote([
      '- If Firedrake Veteran Durin is seeking Master of Arms, here would be some example teams:',
      '  - Team 1: Firedrake Veteran Durin, 1st Co., Firedrake Sergeant Nain, 1st Co., Firedrake Apothecary Thrain, 1st Co.',
      '  - Team 2: Firedrake Veteran Durin, 1st Co., Sergeant Thranduil, 2nd Co., Techmarine Haldir',
      '  - Team 3: Firedrake Veteran Durin, 1st Co., Lieutenant Thengel, 7th Co., Chaplain Eomer, 7th Co.',
      '  - Etc until all companies are complete.',
    ]),
    '-# Only one Firedrake may hold this accolade at one time. If a challenger should appear after they meet the qualifications, they may challenge the current holder of this title in a 1-v-1 match in the Battle Barge in a series of matches set forth by the **Master of the Firedrakes**. After the match, the two competitors may not rematch until at least 30 days have passed.',
  ),
}

// The nine Artefacts of Vulkan: lore, the rank they all ask for (and what else comes before play), what to do.
const artefact = (lore, play, { before = [], after = [] } = {}) =>
  lines(
    `> — *${lore}*`,
    '## Requirements',
    quote([`- Hold the rank of ${VETERAN}.`, ...before]),
    '## Gameplay Requirements',
    quote(play),
    TICKS,
    after,
    CHANGES,
  )
const ARTEFACT_POSTS = {
  seeker: lines(
    '> — *The Forgefather’s Seekers are a specialized strike cadre drawn from the Firedrakes, the elite First Company of the Salamanders and the personal guard of Vulkan himself. When Forgefather Vulkan He’stan embarks on his sacred quest to recover the Nine Artefacts of Vulkan, it is the Firedrakes who answer the call.*',
    '>',
    '> *Each Seeker bears a helm adorned with obsidian stones, one for each of the Nine Artefacts. These dark gems are not mere decoration — they are a vow. Every stone represents a relic yet to be reclaimed, a reminder of the burden carried by the Firedrakes and the destiny of their Primarch. Only the Firedrakes possess the discipline, endurance, and drake-forged resilience worthy of guarding the Forgefather on the path of fire. These Seekers are not a standing company but a mission-bound formation of Firedrake veterans chosen for their mastery of close-range warfare, flamecraft, and unwavering loyalty to Vulkan’s legacy.*',
    '>',
    '> *The Firedrake Seekers exist for one purpose: to accompany the Forgefather into the most hostile warzones and secure any clue, site, or relic tied to Vulkan’s legacy. Every deployment is a holy undertaking. Every battle is a trial by fire. Every recovered artefact brings the Chapter one step closer to the prophecy of Vulkan’s return.*',
    '## Requirements',
    quote([`- Hold the rank of ${VETERAN}.`, '- Retrieve all **nine (9) Artifacts of Vulkan**.']),
    TICKS,
  ),
  art1: artefact(
    'A forgeship said to be "the maker of the sublime and enduring". One of the first two artifacts recovered, done so by Vulkan Dir’san, it is now based at Prometheus. Its vast manufactoria provides the Salamanders with their weapons of war.',
    [
      '- Help **five (5)** members of the Salamanders (including Firedrakes) earn any of the following accolades:',
      '  - _At least **two (2)** of the five must be completed after Patch 14._',
      '  - {UltrixProbatus} **Ultrix Probatus**',
      '  - {AcUltimiFinisObl} **Ultimi Finis Obluctor**',
      '  - {AcUltrixDraconis} **Ultrix Draconis**',
      '  - {DracoPrimusUltrix} **Draco Primus Ultrix**',
    ],
  ),
  art2: artefact(
    'A laser whose “gaze is as death”, discovered to be mounted upon the Chalice of Fire and hence recovered simultaneously by Vulkan Dir’san. It is now employed as an orbital defence laser above Prometheus.',
    [
      '- Achieve {AcDominusMinister} **Dominus Minister** and **five (5) Dominus Class** accolades.',
      ...['Legionarii', 'Oppugnatores', 'Speculatores', 'Signifer', 'Sagittarii', 'Principii', 'Technicus'].map((c) => `  - {AcDominus${c}} **Dominus ${c}**`),
    ],
  ),
  art3: artefact(
    'A spear which burns with such heat that it can set fire to and melt even ceramite. It is said that only a Primarch can harness its true power.',
    [
      CUSTOM,
      `- On ${ABS} difficulty, complete in **True Solo** **three (3) full** {Tyranid} **Tyranid** Operations, **three (3) full** {Chaos} **Chaos** Operations and **one (1) Hybrid** Operation ${SEE}`,
      '  - *Hybrid Operations: Vox Liberatis, Disruption or Purgation.*',
      `  - Secure the {Geneseed} **Geneseed**, extract (at least) ${DATA} and achieve {Terminus} **Extermination Rank A**.`,
      '    - Have **zero (0)** {Incapacitations} incapacitations.',
    ],
    {
      after: [
        '## Verification',
        ...quote([
          '- Requires a **total of four (4) Screenshots.** — _(Reports with missing screenshots will **not** be counted.)_',
          '  - (1) Screenshot of the Victory (Objectives) screen.',
          '  - (1) Screenshot of Individual player statistics.',
          '  - (1) Screenshot of the Rewards screen.',
          '  - (1) Screenshot showing the active modifiers __in-game__, near the end of the operation.',
          '- **Two (2) operations** (one full {Chaos} Chaos and one full {Tyranid} Tyranid) require verification by a proctor from **1st Company Command** to witness (live stream).',
          ...proctor('@Member 1'),
        ]),
        '## Modifier Requirements',
        ...quote(['Deep Pockets', 'Technological Revolution', 'Summoner', 'Warp Storm'].map(mod)),
      ],
    },
  ),
  art4: artefact(
    'A legendary drakescale cloak worn by Vulkan during the Dropsite Massacre. Its scales are said to be tougher than adamantium and capable of turning aside blows that would fell even an Astartes. It remains one of the most iconic relics tied directly to the Primarch’s survival and endurance.',
    [
      '- Play **two (2)** matches of **each** {EternalWar} Eternal War game mode with **two (2) or more** members from each company.',
      '  - _The **two (2) or more** dedicated members from each company must be actual members of that company and not matrixed (i.e., Firedrakes SGTs, Biologis, Epistolary, etc.)._',
      '  - {Co2ndDefendersofNocturne} Defenders of Nocturne, 2nd Co.',
      '  - {Co3rdPyroclasts} Pyroclasts, 3rd Co.',
      '  - {Co4thBranded} The Branded, 4th Co.',
      '  - {Co5thDarkKrakens} Dark Krakens, 5th Co.',
      '  - {Co6thCovenantOfFire} Covenant of Fire, 6th Co.',
      '  - {Co7thSonsOfNocturne} Sons of Nocturne, 7th Co.',
      '- Gained Victory in **five (5)** matches in {EternalWar} Eternal War with **two (2)** other members within {Co1stFiredrakes} 1st Company.',
      '- Participate in at least **one (1)** {1stCombatMaster} Combat Master Event.',
    ],
  ),
  art5: artefact(
    'An armored gauntlet incorporating a heavy flamer, once part of Vulkan’s Draken Scale armor. Vulkan He’stan recovered it in 722.M41 after tearing it from the grasp of the Eldar Pirate Lord Iath Bloodweaver. It symbolizes the Salamanders’ creed: fire as both weapon and purifier.',
    [
      `- Complete **one (1) The Rites of Clear Thought** review with required verification of **two (2)** ${ABS} **Operations** with **no personal** {Incapacitations} incapacitations using the reviewed build of a member of the {ArTechmarinePauldron} **Mechanicus**.`,
      '- Achieve {LiLibrariumPauldron} **Divine Ward**.',
    ],
    { before: ['- Submitted **one (1) Forge or Anvil build** to {ArTechmarinePauldron} The Armoury.'] },
  ),
  art6: artefact(
    'One of Vulkan’s most mysterious creations, its form and function remain completely unknown. Hidden within encrypted passages of the Tome of Fire, it has never been seen and its wrath has never been unleashed.',
    [
      '- Complete **ten (10)** {Co7thSonsOfNocturne} Forging Trials.',
      '  - *The introductory missions required for recruits as they progress toward becoming full Scouts. These trials are designed to teach core fundamentals, evaluate reliability, and ensure each recruit is ready for the responsibilities of the Scout rank.*',
      '- Complete **one (1)** {AcIraeDraconis} **Irae Draconis**, using only **one (1)** class for all operations.',
    ],
  ),
  art7: artefact(
    'A legendary relic of nearly impenetrable armor, its exact appearance and size remain a complete mystery. It is one of the four unrecovered artefacts still lost in the galaxy, with only scattered clues hinting at its nature. Some believe it may be a specialized armored transport or a drake-forged attack vehicle of terrifying resilience.',
    [
      '- Complete at least **two (2)** {CoDeathwatch} Deathwatch tours hosted by either the {18thLegionSalamanders} Salamanders or the {DWDeathwatchGold} AA:L.',
      '- Achieve {DWVigiliaMortisInAeternum} **Vigilia Mortis**.',
    ],
  ),
  art8: artefact(
    'A drake-headed staff that fires a crimson entropic beam capable of aging targets hundreds of years in seconds. Its shrieking discharge is said to sound like a mourning beast, and no known armor can withstand its reality-breaking energy. Lost since the Heresy, its location is locked within the secret pages of the Tome of Fire.',
    [
      '- Achieve {ImmortalisVigili} **Immortalis Vigili**.',
      `  - In {SiegeMode} **Siege** on ${ABS} difficulty, achieve victory with **twenty-five (25)** waves completed and **zero (0) team** {Incapacitations} incapacitations.`,
    ],
  ),
  art9: artefact(
    'A stasis-casket crafted by Roboute Guilliman and used to contain Vulkan after his apparent death during the Horus Heresy. It later served as the vessel through which Artellus Numeon sacrificed himself to resurrect the Primarch in the fires of Mount Deathfire. Now counted among the Nine Artefacts, it symbolizes both Vulkan’s death and rebirth — the eternal flame unbound.',
    [
      '- Participate in **eight (8)** legion-wide events to demonstrate sustained engagement across the Legion. Eligible events include:',
      '  - {ApApothecarionPauldron} **Time of Trials**',
      '  - Apothecarion-hosted challenge events that appear on a flexible, unscheduled cadence. Each Trial tests consistency, endurance, and personal growth, offering members a chance to push their limits whenever the Apothecarion calls for it.',
      '- Must **fully participate** in the event (give 100%), not just a single mission or objective.',
    ],
  ),
}

// The Battle Company ranks. Channels and other posts are named, not linked: their ids stay on the server.
const REPORTS = 'the **operation reports** channel'
const ACTIVITY = `> - **Activity:** You are requested to log **at least six Operation Reports every 90 days** in ${REPORTS}.

-# This activity request applies to all NCOs, WOs, Officers and Legion Hierarchy.`
const recommendations = (inside, outside, intro = '') => `### Recommendations${intro}
> - **Number:** **Three recommendations**.
> - **Eligible Ranks:** **NCOs, WOs or Officers**.
> - **Membership:** **Two** from **${inside}** and **one** from **${outside}**.
> - **Restrictions:** **Captains may not provide recommendations.**`
const sergeantAspiration = (name) => `### Application & Evidence
Submit a **${name} Aspiration** in the Aspirations channel, including **screenshots of the qualifying classes** showing the required progression.

**Awarding Authority:** The rank is awarded by a **Captain**. If the Captain is unavailable, a **Lieutenant** may award it **with the agreement of another High Command Officer**.`
// each specialty by its first rank
const APOTHECARION = card('Apothecarion', 'rkHelixAdept')
const ARMOURY = card('Mechanicus', 'rkTechAdept')
const RECLUSIAM = card('Reclusiam', 'rkJudiciarChaplain')
const LIBRARIUM = card('Librarium', 'rkLexicanium')
const SPECIALTIES = `**Alternative Specialty Paths:** ${APOTHECARION} · ${ARMOURY} · ${RECLUSIAM} · ${LIBRARIUM}`
const TITLES = `**Company Titles:** ${card('Company Ancient', 'rkCompanyAncient')} · ${card('Company Champion', 'rkCompanyChampion')}`

const veteranSergeant = (path) => `## Role & Significance
Veteran Sergeants are seasoned leaders whose experience strengthens the Chapter in battle and within the community. They oversee initiations, guide their brothers and support the continued development of new members.

**There are two routes to this rank: the Rank & File Path and the Firedrake Path.**
## Requirements
### Both Paths
> - **Promethean:** Earn **five** class-specific Promethean accolades.
> - **Peritus:** Earn **two** class-specific Peritus accolades.
${path.requirements}
${recommendations('within the company', 'outside the company', '\nThese requirements apply to **both paths**.')}
${TICKS}
### Application & Evidence
${path.evidence}
## Expectations
> - **Induction & Mentorship:** Oversee initiations and help new members succeed within their company.
> - **Tactical Leadership:** Use your experience to guide your brothers and support effective operations.
${ACTIVITY}
## Advancement
**Next Rank:** ${card('Lieutenant', 'rkLieutenant')}

${TITLES}`

// Company Ancient and Company Champion: the same contest, with other targets and weapons.
const companyTitle = (t) => `## Role & Significance
${t.role}
## Requirements
> - **Eligible Ranks:** **Company Veteran, Sergeant, Veteran Sergeant or Lieutenant only**.
> - **Tenure:** Hold your **current position** for at least **30 days**.
> - **Operation Record:** Submit **at least 15** ${ABS} **Operations completed at your current rank**, each with an **A ranking**.
> - **Peritus:** Hold **at least three** class-specific Peritus accolades.
> - **Promethean:** Hold **at least three** class-specific Promethean accolades.

Submit your qualifying **Operation Reports** and coordinate the contest with your **Captain**.
${TICKS}
## Contest Rules
### Stage 1 — Company Operations
> - **Proctor:** Your **Captain**.
> - **Squad:** A team from your **own company**.
> - **Time Limit:** **2 hours**. Teams exceeding it are eliminated.
> - **Candidate Weapons:** **${t.weapons} and flame-based weaponry only**.
> - **Objectives:** ${t.objectives}
> - **Time Bonus:** Gain **1 point for every 15 minutes under 2 hours**, up to **4 points** for finishing within **1 hour**.
### Stage 2 — ${t.weapons} Combat
Contestants face each other in **three rounds**, each **best of five bouts**.
${t.loadouts}
> - **Class Abilities:** Prohibited.
> - **${t.banned} Weapons:** Prohibited. Use results in a **warning**; repeated use results in **disqualification**.
### Stage 2 — Scoring
> - **Carry-over:** Keep your points from Stage 1.
> - **Round Victory:** Winning **three bouts** wins the round and awards **+1 point**, up to **3 points**.
> - **Round Defeat:** Losing a round deducts **1 point**. Losing an individual bout costs **no points**.
> - **Elimination:** Contestants left with **0 points** at the end of Stage 2 are eliminated.
### Sudden Death
If contestants are tied, complete an ${ABS} **Siege run** with a squad from your **own company**, proctored by your **Captain**. The first contestant to **go down with the 300-second timer** is eliminated.
## Expectations
> - **Company Example:** ${t.example}
> - **Contest Conduct:** Follow the weapon, class and ability restrictions specified for each stage.
## Advancement
> - **Lieutenants:** Relinquish your **Lieutenant position** when accepting the ${t.name} role.
> - **Title Defence:** Once awarded, the title may be challenged by **any member who meets the requirements**.
> - **Rematches:** The **same two contestants** may not face each other for **45 days after the title is awarded**.
> - **Defeat:** If defeated as ${t.name}, return to your **previous position**.
> - **Unavailable Position:** If the position is unavailable, inform your **Captain, Specialty Head or High Command**.`

const RANK_POSTS = {
  rkRecruit: `## Role & Significance
The Recruit role identifies server members who **may be interested in joining the Salamanders Chapter**. It provides a starting point for getting to know the community and exploring the possibility of Chapter service.
## Requirements
> - **Role Selection:** Any member of the Discord server may **assign themselves the Recruit role** to signal their interest.
## Expectations
You are encouraged to:
> - **Explore the Chapter:** Get to know the community, its traditions and its lore.
> - **Read the Rules:** Familiarize yourself with the server rules.
> - **Ask Questions:** Speak with experienced members when you need guidance.
> - **Get Involved:** Get to know fellow members through discussions and Operations at your own pace.
## Advancement
If you decide to **apply to the Chapter**:
1. Introduce yourself in the **salamander-recruitment** channel and state your intention to become a **Scout**.
2. Select a **Forging Trial** from the Forging Trials channel.
3. Arrange a time with an officer ranked **Sergeant or higher** in the **salamander-recruitment** channel.
4. Complete your chosen rite according to its listed **difficulty, level requirements and objectives**.

During the trial, your officer will explain the Chapter and its expectations.

After a successful **Forging Trial**, your trial officer submits and forwards the **Operation Report**. A **Lieutenant or higher** then promotes you to **Scout** and assigns you to the {Co7thSonsOfNocturne} **7th Scout Company — The Sons of Nocturne**.

**Next Rank:** ${card('Scout', 'rkScout')}`,
  rkScout: `## Role & Significance
Scouts have completed their Forging Trial and entered the {Co7thSonsOfNocturne} **7th Scout Company — The Sons of Nocturne**. Here, they develop their combat skills, learn the ways of the community and prepare to become Battle Brothers.
## Requirements
> - **Recruit Role:** Hold the **self-assigned Recruit role**.
> - **Introduction:** Introduce yourself in the **salamander-recruitment** channel and state your intention to join the Chapter as a **Scout**.
> - **Forging Trial:** Complete one of the Forging Trials alongside an officer ranked **Sergeant or higher**, meeting the selected rite's **difficulty, level requirements and objectives**.

After a successful **Forging Trial**, your trial officer submits and forwards the **Operation Report**. A **Lieutenant or higher** then promotes you to **Scout** and assigns you to the **7th Scout Company — The Sons of Nocturne**.
## Expectations
> - **Uniform:** Follow the uniform standards set by your Company Command when posting **Operation Reports** or participating in **server events**. Refer to your company uniforms channel and **Law 2 — Uniform Law** in the server rules.
> - **Team Contribution:** Support your squad and contribute to the success of each operation. Explore the roles and advancement paths available within the Chapter.
> - **Skill Development:** Continue improving your combat skills, learning new tactics and gaining experience with different classes and weapons.
> - **Chapter Values:** Uphold the Salamanders' values through resilience, determination and loyalty to your brothers and the Chapter.
## Advancement
After **21 days as a Scout** or **15 completed Operations**, **whichever comes first**, you are expected to submit a **Battle Brother Aspiration** to join another company, unless specifically requested to remain in **7th Company**.

**Next Rank:** ${card('Battle Brother', 'rkBattleBrother')}

**Alternative Path — 7th Company Only:** ${card('Scout Sergeant', 'rkScoutSergeant')}`,
  rkBattleBrother: `## Role & Significance
Battle Brothers form the core of the Salamanders. Having completed their Scout service and company trial, they join their chosen company, ready to fight for the Emperor and their Primarch, Vulkan.

**This rank unlocks all further rank and role progression paths listed in the Chain of Command.**
## Requirements
> - **Scout Service:** Serve in the {Co7thSonsOfNocturne} **7th Scout Company** for **21 days**, or complete **15 Operations** recorded in ${REPORTS}.
> - **Primary Class:** Have **at least one class at Level 25**, with **all prestige perks unlocked for that class**.
> - **Additional Classes:** Have **two other classes**, each with **at least one prestige perk unlocked**.
> - **Lethal Experience:** Complete **at least 8 Operations** on {LethalDifficulty} **Lethal** difficulty and acquire the **Survivor's Helm**.
> - **Company Trial:** Successfully complete your chosen company's **Battle Brother Trial**.
${TICKS}
### Application & Evidence
1. Review the companies and their **Battle Brother Trials**, then select the company you wish to join.
2. Submit an **Aspiration** and **tag that company's command**.
3. Include **screenshots of all three qualifying classes**, showing the required level and prestige perks.
4. **If applying through the 15-Operation route:** Include links to your **15 Scout Operation Reports**. These links are **not required when applying through the 21-day route**.
5. Coordinate with Company Command to schedule and complete your **company-specific Battle Brother Trial**.

For application guidance, see the **First Timer's Guide** in the Aspirations channel.
## Expectations
> - **Service Before Advancement:** Once accepted into your new company, hold the rank of **Battle Brother in that company for at least 14 days** before applying for your next rank.
## Advancement
**Next Ranks:** ${card('Company Veteran', 'rkCompanyVeteran')} · ${card('Sergeant', 'rkSergeant')} · ${card('Lexicanium', 'rkLexicanium')} · ${card('Helix Adept', 'rkHelixAdept')} · ${card('Tech Adept', 'rkTechAdept')} · ${card('Judiciar', 'rkJudiciarChaplain')}`,
  rkCompanyVeteran: `## Role & Significance
Company Veterans are experienced Salamanders whose resilience, knowledge and battlefield conduct set an example for their brothers. They guide newer members, support tactical planning and preserve the Chapter's history and traditions.

**Company Veteran is a company-specific rank and does not form part of Company Command.**
## Requirements
> - **Company Service:** Serve in your current company for at least **30 days**.
> - **Peritus:** Earn **Peritus Totalum** or **one class-specific Peritus accolade**.
> - **Promethean:** Earn **Promethean Totalum** or **two class-specific Promethean accolades**.
> - **Company Operations:** Complete **20 Operations as a Battle Brother within the company you are applying to**.
> - **Squad Requirement:** Each qualifying run must include **at least one other member of the company**. Full company squads are preferred.
> - **Veteran Trial:** Complete a **Company Veteran Trial** on ${ABS} difficulty, using your **selected main class**, alongside an officer ranked **Veteran Sergeant or higher**.
> - **Recruit Induction:** Assist Sergeants and higher ranks with new recruits' initiation trials, contributing your experience and guidance.
${TICKS}
**Company Transfers:** After transferring companies, you must meet the **30-day service** and **20 qualifying Operations** requirements again within your new company.
### Application & Evidence
1. Earn the required **Peritus and Promethean accolades before applying**.
2. Submit a **Company Veteran Aspiration** with links to your **20 qualifying Operation Reports**.
3. Arrange your **Veteran Trial** with an officer ranked **Veteran Sergeant or higher**.

-# Trials may take time to arrange so officers can dedicate the necessary time and resources to each aspirant.
## Expectations
> - **Mentorship:** Guide less experienced brothers and share your knowledge.
> - **Tactical Support:** Help develop strategies and lead by example during operations.
> - **Chapter Traditions:** Uphold the Chapter's history, traditions and values within the community.
## Advancement
**Next Role:** ${card('Terminator', 'rkTerminator')}

**Next Rank:** ${card('Sergeant', 'rkSergeant')}

${TITLES}`,
  rkTerminator: lines(
    `## Role & Significance
Terminators are battle-hardened Salamanders who have earned the Chapter's highest martial honour: the right to bear Terminator Armour and the Crux Terminatus. Clad in sacred relics of an earlier age, they stand as walking fortresses of plasteel and ceramite, proven upon the anvil of war.

**A non-command role, exclusive to rank-and-file members.**
## Requirements
> - **Tenure:** Hold **Company Veteran or higher** for at least **30 days**.
> - **Crux Terminatus:** Earn the Terminator honour {AcCruxTerminatus} ${card('Crux Terminatus', 'crux')}.
> - **Dominus:** Earn **all Dominus accolades**.
> - **Operation Reports:** Complete **75 additional Operations**, recorded in ${REPORTS}.
> - **Eternal War Reports:** Complete **25 additional reports** in the **Eternal War reports** channel.

Both quotas count only completions **after the Terminator role was originally published** and **after you earned Crux Terminatus**.
## Gameplay Requirements`,
    quote([
      CUSTOM,
      `- On ${ABS} difficulty, complete **all operations** ${SEE}`,
      '  - Secure and extract the {Geneseed} **Geneseed**.',
      `  - Extract ${DATA}.`,
      '  - Achieve {Terminus} **Extermination Rank A**.',
      '  - Finish with **zero (0) team** {Incapacitations} incapacitations.',
      '- All participants must be **XVIIIth Legion members**.',
      '- These trials must be completed **after the Terminator role was originally published**.',
    ]),
    TICKS,
    `## Verification
Submit **5 screenshots for each trial Operation**:
> - **Victory (Objectives) Screen:** 1 screenshot.
> - **Participant Statistics:** 3 screenshots — one for each participant.
> - **Active Modifiers:** 1 screenshot, taken **in-game near the end of the Operation**.

**Reports with screenshots "Lost in the Warp" will not count.**
## Expectations
> - **Leadership by Example:** Offer leadership through your experience and battlefield conduct while serving in a **non-command role**.
> - **Community Example:** Set a standard worthy of the respect placed in you by your brothers, officers and the Chapter.
## Advancement
**Terminator is currently the highest non-command, non-specialty role available to rank-and-file members.**

**Next Rank:** ${card('Sergeant', 'rkSergeant')}

${TITLES}

Alternative service paths include apprenticeships within:
- **${APOTHECARION}** — Community management.
- **${ARMOURY}** — In-game technical expertise and analysis.
- **${RECLUSIAM}** — Community moderation.
- **${LIBRARIUM}** — Lore, artwork and documentation.
## Modifier Requirements`,
    quote([
      '### All full {Tyranid} Tyranid operations',
      ...['Migraine', 'Major Challenge', 'Effective Taunt', 'Hazardous Environment'].map(mod),
      '### All full {Chaos} Chaos operations',
      ...['Doomed Offensive', 'Major Challenge', 'Suspicious Behavior', 'Warp Storm'].map(mod),
      '### Vox Liberatis, Disruption & Purgation',
      ...['Deep Pockets', 'Depleted Armour', 'Spoils of War', 'Twice the Foe'].map(mod),
    ]),
  ),
  rkScoutSergeant: `## Role & Significance
**Scout Sergeant is a leadership role exclusive to the 7th Scout Company — The Sons of Nocturne.**

Scout Sergeants lead and mentor the company's Scouts, support recruitment and guide prospective Chapter members through their **Forging Trials**.
## Requirements
> - **Tenure:** Hold **Scout** for at least **30 days**.
> - **Company Accolades:** Earn **Scout's Honor** and **Shepherd's Final Tempering**.
> - **Promethean:** Earn at least **three** class-specific Promethean accolades.
> - **Peritus:** Earn **Peritus Legionarii**, **Peritus Speculatores** or **Peritus Sagittarii**.
> - **Other Classes:** Have **at least one prestige perk unlocked on every other class**.
> - **Company Victories:** Log **30 victories** in ${REPORTS}.
> - **Squad Requirement:** Each qualifying run must include **at least one other member of 7th Company**. Full company squads are preferred.
${recommendations('7th Company', 'another company')}
${TICKS}
${sergeantAspiration('Scout Sergeant')}
## Expectations
> - **Recruitment:** Take an active role in the Salamanders Recruitment channel and guide prospective Chapter members.
> - **Forging Trials:** Run trials and help Recruits understand the Chapter's expectations and prepare for their advancement to **Scout**.
> - **Field Leadership:** Lead and mentor **7th Company Scouts** during operations.
${ACTIVITY}
## Advancement
**Next Rank:** ${card('Veteran Sergeant', 'rkVeteranSergeant')}

${SPECIALTIES}`,
  rkSergeant: `## Role & Significance
Sergeants form the backbone of company leadership within the Salamanders. They guide their brothers, support effective operations and induct new Battle Brothers through their company's trials.
## Requirements
> - **Tenure:** Hold **Battle Brother** for at least **14 days**.
> - **Company Accolades:** Earn **at least one accolade belonging to the company you are applying to**.
> - **Promethean:** Earn at least **three** class-specific Promethean accolades.
> - **Peritus:** Earn **at least one** class-specific Peritus accolade.
> - **Other Classes:** Have **at least one prestige perk unlocked on every other class**.
> - **Company Victories:** Log **30 victories during your service as a Battle Brother in the company** in ${REPORTS}.
> - **Squad Requirement:** Each qualifying run must include **at least one other member of the company**. Full company squads are preferred.
${recommendations('within the company', 'another company')}
${TICKS}
${sergeantAspiration('Sergeant')}
## Expectations
> - **Company Leadership:** Guide and support your company members during operations and within the community.
> - **Company Trials:** Induct new Battle Brothers through the company-specific trials.
> - **Awareness:** Stay up to date with **Space Marine 2** and changes within the community.
${ACTIVITY}
## Advancement
**Next Rank:** ${card('Veteran Sergeant', 'rkVeteranSergeant')}

${TITLES}`,
  rkVeteranSergeant: veteranSergeant({
    requirements: `### Rank & File Path
> - **Tenure:** Hold **Sergeant** for at least **30 days**.
> - **Company Accolades:** Have earned **each of your company's accolades at least once**.
> - **Induction Trials:** Personally oversee the trials through which **three Scouts become Battle Brothers of your own company**.`,
    evidence:
      "In your Aspiration, list the **qualifying classes** and the **Operations in which you personally oversaw the three Scouts' Battle Brother Trials**.",
  }),
  rkVeteranSergeantFiredrakePath: veteranSergeant({
    requirements: `### Firedrake Path
> - **Invitation:** Be invited by a **Captain from another company** to submit an Aspiration. Firedrake Veterans **may not initiate this application themselves**.
> - **Company Service:** Be a {Co1stFiredrakes} **Firedrake Veteran** with **at least 30 days of service in 1st Company**.
> - **Current Accolade:** Be **current on Irae Draconis or Numquam Amicus**.
> - **Company Limit:** A company may have **no more than two Firedrake Veteran Sergeants** at a time. **WO/specialty roles are exempt from this limit**.`,
    evidence: "Submit your Aspiration **only after receiving the Captain's invitation**.",
  }),
  rkCompanyAncient: companyTitle({
    name: 'Company Ancient',
    role: "Company Ancients embody the Salamanders' resolve, renewal and devotion to the Emperor's flame. Like the phoenix rising from ash, they represent a company that endures through fire.",
    weapons: 'Ranged',
    banned: 'Melee',
    objectives: 'Slay the **Heldrake**, the **Bio-titan** and the **Tyranid Prime**, and destroy the **Hive City upon Aavarax — Ballistic Engine**.',
    loadouts: `Choose a listed class according to familiarity and preference:
> - **Sniper:** Las Fusil; Inferno Pistol.
> - **Tactical:** Pyreblaster; Melta Rifle.
> - **Heavy:** Multi-Melta; Pyreblaster; Inferno Pistol.`,
    example: "Embody the resilience and determination expected of the company's Ancient.",
  }),
  rkCompanyChampion: companyTitle({
    name: 'Company Champion',
    role: "Company Champions exemplify the Salamanders' martial skill and indomitable will. They face adversity with unbroken resolve, carrying the company's honour into the fires of battle.",
    weapons: 'Melee',
    banned: 'Ranged',
    objectives: 'Slay the **Hive Tyrant**, the **Trygon** and the **Mutalith Assault Beast**, and destroy the **Chaos Sorcerer upon Demerium — Obelisk**.',
    loadouts: `> - **Round 1:** **Artificer Chainsword** — Assault or Tactical.
> - **Round 2:** **Artificer Power Sword** — Assault or Tactical.
> - **Round 3:** **Artificer Thunderhammer** — Assault or Bulwark.
> - **Weapon Defence:** Choose **Block, Fencing or Balanced** as preferred.`,
    example: "Demonstrate the martial skill and resolve expected of the company's Champion.",
  }),
  rkLieutenant: `## Role & Significance
Lieutenants serve as the Captain's second-in-command and lead the company in the Captain's absence. They combine tactical leadership, mentorship and strategic judgement to support the company's operations and future development.
## Requirements
> - **Server Activity:** Be active within the server for at least **30 days**.
> - **Classes:** Have **at least five classes at Level 25**, with **all prestige perks unlocked for each class**.
> - **Remaining Class:** Have **at least one prestige perk unlocked on the remaining class**.
> - **Accolades:** Earn **Aeternum Scutum Hominis or Irae Draconis**.
> - **Company Challenge:** Complete the challenge determined by your **company Captain**, at the Captain's discretion.
${TICKS}
### Selection & Appointment
The **company Captain selects the Lieutenant** after confirming the selection with **a member of Chapter High Command or other Captains**.
## Expectations
> - **Operational Leadership:** Plan, execute and lead missions when needed. Monitor and participate in your company's **text and voice channels**.
> - **Mentorship:** Guide Sergeants in their leadership and mentoring duties, support induction and provide feedback to the brothers under your command.
> - **Induction & Promotion:** Promote eligible **Recruits to Scout after Forging Trials**, and eligible **Scouts to Battle Brother after their company trials**.
> - **Strategic Guidance:** Help the Captain prepare major operations, advise on company development and monitor company and squad communications.
> - **Chapter Values:** Set an example through your conduct, uphold Chapter values and support brotherhood within the company.
${ACTIVITY}
### Preferred Responsibilities
> - **Vox Guidance:** Share advice and strategies for class development in your company's vox channels.
> - **Guides & Resources:** Create useful videos or documents on tactics and gameplay mechanics, collaborate with **Techmarines**, or share existing resources.
> - **Recruitment Operations:** Team up with brothers to recruit random players through **in-game voice chat**.
> - **Recruitment Coordination:** Coordinate recruitment efforts, engage new players and help the community grow.
## Advancement
**Next Rank:** ${card('Captain', 'rkCaptain')}

${TITLES}

${SPECIALTIES}`,
  rkCaptain: `## Role & Significance
Captains lead their companies in battle and within the community. They oversee operations, guide their officers and shape their company's strategy and development while representing the ideals of the Salamanders and the XVIII Legion.

**This appointment includes Company Command and membership of the Pantheon Council.**
## Requirements
> - **Tenure:** Have held a qualifying rank — **Chaplain, Techmarine, Librarian, Veteran Sergeant or higher** — for at least **21 days**.
> - **Classes:** Have **all classes at Level 25**, with **all prestige perks unlocked for each class**.
> - **Command Challenge:** Complete the challenge determined by the **Chapter Master and Chapter Command**.
> - **Company Vacancy:** There may be **only one active Captain per company**.
${TICKS}
### Selection & Appointment
The **Chapter Master and Chapter Command** may appoint any brother they deem suitable, **subject to an available position and fulfilment of the requirements**.
## Expectations
> - **Operational Leadership:** Lead demanding operations and direct daily activity within your company's **voice and text channels**.
> - **Officer Development:** Mentor Lieutenants, Sergeants and other officers, ensuring they have the knowledge and preparation needed for greater responsibilities.
> - **Strategic Leadership:** Work with other officers and High Command to support successful campaigns and strengthen the Chapter on and off the battlefield.
> - **Company Conduct:** Monitor company and squad communications, uphold Chapter values and support brotherhood.
> - **Chapter Values:** Represent the Chapter through **honour, resilience and loyalty**.
${ACTIVITY}
### Preferred Responsibilities
> - **Vox Guidance:** Offer strategic advice, feedback and practical assistance in the relevant Chapter vox channels.
> - **Guides & Resources:** Create useful videos or documents on tactics and gameplay mechanics, collaborate with **Techmarines**, or share existing resources.
> - **Recruitment Coordination:** Encourage and coordinate officers' recruitment Operations with random players, individually or in squads, using **in-game voice chat**.
> - **Community Development:** Engage regularly with members, maintain morale and help every Battle Brother find a progression path, working with specialist roles where needed.
## Advancement
${SPECIALTIES}`,
}

// The specialty ranks, from the Specialty Standards. Open rule questions in that file are left out, as in the ranks above.
const UNIFORM = '> - **Uniform:** Follow the uniform standards set by your command when posting **Operation Reports** or participating in **server events**.'
const ENTRY_ROUTES = `Meet **one** entry route:
> - **Battle Brother Route:** Hold **Battle Brother** for at least **14 days**.
> - **7th Company Route:** Hold **Scout** for at least **30 days** and submit **20 Operations** in ${REPORTS}.

Both routes require:`
const PRIMARY_CLASS = '> - **Primary Class:** Have **at least one class at Level 25**, with **all prestige perks unlocked for that class**.'
const TWO_CLASSES = '> - **Additional Classes:** Have **two other classes**, each with **at least one prestige perk unlocked**.'
const OTHER_CLASSES = '> - **Other Classes:** Have **at least one prestige perk unlocked on every other class**.'
const PAULDRON = '> - **Armour Milestone:** Obtain the **Battle Worn Pauldron (Absolute Pauldron)**.'
const FORM = (n, ranks) => `### Recommendations
> - **Number:** ${n}.
> - **Eligible Ranks:** ${ranks}.
> - **Submission:** Each recommending member submits their recommendation using the **Recommendation Form**.`
const PER_GROUP = FORM('**Two recommendations per group**', '**Group A — Lieutenant or higher; Group B — Captain or higher**')
const RECLUSIAM_INVITE = `### Selection & Appointment
**All Chaplaincy appointments are hand-picked.** Submit an Aspiration **only when specifically requested** by a **Reclusiarch**, the **Master of Sanctity**, the **Chapter Master**, a **Pyre Guard** or the **Lord of Drakes**.`
const next = (name, k) => `## Advancement
**Next Role:** ${card(name, k)}`

const SPECIALTY_POSTS = {
  rkJudiciarChaplain: `## Role & Significance
Judiciars train within the Reclusiam, supporting moderation and carrying out the will of the Chaplaincy and Chapter Command. They assist experienced Chaplains while developing their judgement and conflict-resolution skills.
## Requirements
${ENTRY_ROUTES}
> - **Peritus:** Earn ${card('Peritus Principii', 'perPrincipii')} and ${card('Peritus Signifer', 'perSignifer')}.
${TWO_CLASSES}
> - **Operational Ability:** Be able to complete **all Operations** on {RuthlessDifficulty} **Ruthless** difficulty.
${TICKS}
${RECLUSIAM_INVITE}

Judiciars are selected by a **Company Chaplain, Reclusiarch or Master of Sanctity**.
## Expectations
> - **Training & Support:** Assist your Company Chaplain and Reclusiarch in monitoring company activity.
> - **Moderation:** Demonstrate an understanding of moderation and an interest in the role.
> - **Conflict Resolution:** Understand conflict resolution, server rules and community guidelines.
${UNIFORM}
${next('Company Chaplain', 'rkCompanyChaplain')}`,
  rkCompanyChaplain: `## Role & Significance
Company Chaplains are their company's moderators and spiritual leaders. They fight alongside their brothers, inspire courage and uphold the Chapter's creeds and community standards.
## Requirements
> - **Tenure:** Hold **Judiciar** for at least **1 month**.
${PAULDRON}
> - **Additional Class:** Have **at least one class other than Bulwark or Heavy at Level 25**, with **all prestige perks unlocked for that class**.
${OTHER_CLASSES}
> - **PvP:** Reach **player rank 10**.
> - **Combat Squad Ordeal:** Reach **maximum level in one Heavy or Bulwark ordeal** from the **Combat Squad** category.
${FORM('**At least three positive recommendations**', '**Veteran Sergeant or higher**')}
${TICKS}
${RECLUSIAM_INVITE}
## Expectations
> - **Inherited Duties:** Continue all expectations of **Judiciar Chaplain**.
> - **Community Standards:** Uphold the standards set by the Primarch, Master of Sanctity and Chapter Master.
> - **Moderation:** Monitor company **voice and text chats**, including bullying, spam and other breaches of community standards.
> - **Judgement:** Know the rules and apply them with an understanding of **time, place and appropriate intervention**.
> - **Incident Reports:** Complete **Chaplain and Officer incident reports** when incidents occur.
> - **Personnel & Awareness:** Assist company NCOs and Officers with personnel duties and stay informed about company events.
> - **Forging Trials:** Run **Forging Trials** for Recruits seeking to become **Scouts**.
${UNIFORM}
${ACTIVITY}
${next('Reclusiarch Chaplain', 'rkReclusiarchChaplain')}`,
  rkReclusiarchChaplain: `## Role & Significance
Reclusiarchs are senior Chaplains who oversee moderation and Chaplaincy activity within their companies. They train junior members and work with company leadership to uphold the community's rules and standards.
## Requirements
> - **Tenure:** Hold **Company Chaplain** for at least **1 month**.
> - **Classes:** Have **at least five classes at Level 25**, with **all prestige perks unlocked for each class**.
> - **Remaining Class:** Have **at least one prestige perk unlocked on the remaining class**.
> - **Accolades:** Earn ${card('Aeternum Scutum Hominis', 'aeternum')} or ${card('Irae Draconis', 'irae')}.
${PER_GROUP}
${TICKS}
${RECLUSIAM_INVITE}

Reclusiarchs are **selected by the Master of Sanctity**.
## Expectations
> - **Inherited Duties:** Continue all expectations of **Judiciar Chaplain and Company Chaplain**.
> - **Assignments & Training:** Assign Judiciars to Chaplains and help train them within their assigned companies.
> - **Moderation Oversight:** Monitor company chats and the Chapter as a whole.
> - **Problem Solving:** Resolve problems and judge how and when to enforce moderation standards.
> - **Command Cooperation:** Work with company Captains and Lieutenants to uphold community rules and guidelines.
${UNIFORM}
${ACTIVITY}`,
  rkTechAdept: `## Role & Significance
Tech Adepts train within the Mechanicus, developing technical knowledge and supporting their brothers. They research the game and work towards becoming trusted experts in their chosen classes.
## Requirements
${ENTRY_ROUTES}
${PRIMARY_CLASS}
${TWO_CLASSES}
> - **Research Commitment:** Agree to research **possible Armoury Data locations** and **upcoming balance changes**.
> - **Cult Mechanicus:** Show an interest in the **Cult Mechanicus**.
> - **Supportive Attitude:** Be helpful and caring, reflecting the role's focus on support.
> - **Class Development:** Show an interest in becoming a **go-to expert for your selected main class or classes**.
${TICKS}
## Expectations
> - **Learning & Research:** Develop your knowledge through research and verification.
> - **Community Support:** Help brothers understand their classes and equipment.
${UNIFORM}
${next('Techmarine', 'rkTechmarine')}`,
  rkTechmarine: `## Role & Significance
Techmarines turn technical expertise into practical support. They teach their chosen classes, develop effective builds and help the community understand the strategies and mechanics behind successful Operations.
## Requirements
> - **Tenure:** Hold **Tech Adept** for at least **14 days**.
${PAULDRON}
> - **Classes:** Have **at least three classes at Level 25**, with **all prestige perks unlocked for each class**.
${OTHER_CLASSES}
> - **Combat Squad Ordeals:** Max out **at least six ordeals** in the **Combat Squad** category.
> - **Server Missions:** Complete **10 missions in the Salamanders server as a Tech Adept**, on {LethalDifficulty} **Lethal** difficulty or higher, obtaining **at least 1 Armoury Data per mission**.
> - **Armoury Data Exceptions:** **Vortex, Decapitation and Exfiltration require 2 Armoury Data**.
### Recommendations
> - **Number:** **Three recommendations**.
> - **Eligible Ranks:** **Sergeant or higher**.
> - **Membership:** Members of **your Chapter**.
${TICKS}
### Techmarine Trial
Once eligible:
> - **Assessor:** Run the trial with a **qualified Techmarine**.
> - **Scope:** Complete **up to three missions** on {LethalDifficulty} **Lethal** difficulty.
> - **Mission Selection:** The qualified Techmarine chooses missions **at random**, including **at least one Tyranid mission and one Chaos mission**.
> - **Knowledge Assessment:** Answer questions on **game knowledge and Techmarine lore**.
> - **Research Resource:** Use **your own custom Armoury Data Location Reference Sheet** to demonstrate your research and verification processes.
## Expectations
> - **Game Knowledge:** Understand successful strategies, mechanics and effective builds.
> - **Class Expertise:** Know **at least one selected class** in depth, including its build configurations, and guide others in improving with it.
> - **Build Resources:** Help create and post **builds with screenshots** for specific goals, such as Tactical against Chaos on Absolute or Vanguard Grapnel Finisher builds.
> - **Discussion & Support:** Participate in and monitor build discussions and Mechanicus-related channels.
${UNIFORM}
${ACTIVITY}
${next('Master of the Forge', 'rkMasteroftheForge')}`,
  rkMasteroftheForge: `## Role & Significance
The Master of the Forge leads **all Techmarines and the Mechanicus throughout the Chapter**. Guided by the Omnissiah and the Promethean Creed, they safeguard the Chapter's wargear and develop its technical expertise.

**This appointment includes membership of the Pantheon Council.**
## Requirements
> - **Tenure:** Hold **Techmarine** for at least **30 days**.
${TICKS}
### Selection & Appointment
Be **specifically selected by Chapter High Command (Primarch, Pyre Guards, Chapter Master)** to lead the Mechanicus.
## Expectations
> - **Mechanicus Leadership:** Oversee, train and mentor all Techmarines, ensuring they are equipped for their duties.
> - **Recruitment & Development:** Lead recruitment and cultivate new Techmarines.
> - **Wargear & Relics:** Maintain the Chapter's wargear, vehicles and ancient relics, ensuring battle readiness.
> - **Innovation:** Lead the development and refinement of technologies, balancing innovation with tradition.
> - **Guides & Resources:** Facilitate **documents and video guides** on class strategies, weapon optimisation, combat tactics and effective equipment use.
> - **Command Advice:** Advise the **Chapter Master and Captains** on wargear and deployment. Coordinate with officers to align strategy with available resources and equipment.
${UNIFORM}
${ACTIVITY}
## Advancement
**Master of the Forge is the head appointment of the Mechanicus.**`,
  rkLexicanium: `## Role & Significance
Lexicaniums begin their service as lore keepers and storytellers of the Librarius. They develop their knowledge of the Salamanders and their experience against Chaos while helping brothers explore the Chapter's lore.
## Requirements
> - **Tenure:** Hold **Battle Brother** for at least **14 days**.
> - **Chaos Operations:** Complete **10 Chaos Operations in the server** on {RuthlessDifficulty} **Ruthless** difficulty or higher, recorded in ${REPORTS}, **since becoming a Battle Brother**.
> - **Promethean:** Earn **at least one class-specific Promethean accolade**.
> - **Knowledge Quiz:** Pass the **Lexicanium-level Salamanders knowledge quiz**.
> - **Trial:** Complete **The Burning**.
${TICKS}
-# The trials are set out in the **Librarium Hall of Relics**.
## Expectations
> - **Community Activity:** Be willing to remain **moderately active in the community's text or voice channels throughout the week**.
> - **Lore & Questions:** Be generally knowledgeable about Salamanders lore, keep learning and welcome questions from Battle Brothers and Recruits.
> - **Training:** Work with other Librarians to improve your knowledge and performance in **Chaos missions**.
${next('Codicier', 'rkCodicier')}`,
  rkCodicier: `## Role & Significance
Codiciers combine lore expertise with practical support, record keeping and server administration. They guide their brothers, help organise information and contribute to the Chapter's stories.
## Requirements
> - **Tenure:** Hold **Lexicanium** for at least **1 month**.
> - **Chaos Operations:** Complete **20 Chaos Operations** on {LethalDifficulty} **Lethal** difficulty or higher **as a Lexicanium**.
${PAULDRON}
> - **Promethean:** Earn **at least two class-specific Promethean accolades**.
> - **Ordeals:** Obtain **Tier 4 Rubicae Eliminator** and **Tier 4 The Thousand Dead Sons**.
> - **Trial:** Complete **The Tempering Flame**.
### Recommendations
> - **Number:** **Three positive Sergeant recommendations** and **one positive Captain recommendation**.
> - **Eligible Ranks:** **Three different Sergeants** and **your Captain**.
> - **Submission:** Your **Captain** submits their recommendation using the **Recommendation Form**.
${TICKS}
## Expectations
> - **Battlefield Guidance:** Explain enemy strategies, weaknesses and **data-slate locations**.
> - **Forging Trials:** Run trials for **Recruits seeking to become Scouts**.
> - **Administration:** Help organise and maintain server documentation.
> - **Server Knowledge:** Understand current roles, ranks, processes and where information is located.
> - **Lore & Questions:** Develop knowledge of **Warhammer 40,000, the Salamanders and your assigned company**, keep learning and welcome questions from Recruits and Battle Brothers.
> - **Channel Support:** Help oversee Librarian and Lore channels.
${ACTIVITY}
${next('Epistolary', 'rkEpistolary')}`,
  rkEpistolary: `## Role & Significance
Epistolaries provide senior leadership within the Librarius, supporting its organisation and guiding brothers in their chosen disciplines of art and knowledge.
## Requirements
> - **Class Progression:** Have **three classes at maximum level** and **two classes that have reached prestige**.
> - **Chaos Operations:** Complete **120 Chaos Operations** on {AbsoluteDifficulty} **Absolute** difficulty **since becoming a Codicier**.
> - **Trial:** Complete **The Crucible of Ash**.
${TICKS}
### Trial Restrictions — The Crucible of Ash
> - **Perks:** Perks that enable **instant death or incapacitation of enemy targets** are prohibited.
> - **Ordnance:** Ordnance that would **instantly incapacitate enemy targets** is prohibited.
### Selection & Appointment
Be **selected by the Chief Librarian**, alongside the assigned trials.
## Expectations
> - **Inherited Duties:** Continue all expectations of the previous **Librarius** roles.
> - **Librarius Participation:** Engage regularly with the Librarius, **as consistently as reasonably possible**.
> - **Organisation:** Assist the Chief Librarian with planning and activity within the server.
> - **Operational Leadership:** Lead brothers in Operations and other mission variants, demonstrating leadership, strategy and character building.
> - **Arts & Knowledge:** Guide brothers in their chosen disciplines of **art and knowledge**.
> - **Council Service:** Fulfil council duties alongside the **Chief Librarian**.
${ACTIVITY}`,
  rkHelixAdept: `## Role & Significance
Helix Adepts train in **community support, event planning and Apothecarion duties**.
## Requirements
${ENTRY_ROUTES}
${PRIMARY_CLASS}
${TWO_CLASSES}
> - **Gene-Seed:** Complete **all Operations** on {LethalDifficulty} **Lethal** difficulty or higher, securing the **Gene-Seed**. **You do not have to carry it yourself**.
> - **Melee Weapons:** Reach **Relic tier on all melee weapons**.
${TICKS}
## Expectations
> - **Community Participation:** Participate in community conversations and events.
> - **Community Activity:** Be willing to remain **moderately active in the community's text or voice channels throughout the week**.
> - **Event Support:** Help other Apothecaries run events, show interest in **planning company events** and **participate in community-wide events**.
> - **Scout Support:** Check in with new **7th Company Scouts** and ask about their interest in joining your company.
> - **Rules:** Review the **server rules and guidelines**.
> - **Information:** Know where to find resources in the **Server Directory**.
${UNIFORM}
${next('Apothecary', 'rkApothecary')}`,
  rkApothecary: `## Role & Significance
Apothecaries support community engagement, organise events and guide their brothers towards suitable roles and promotions.
## Requirements
> - **Tenure:** Hold **Helix Adept** for at least **14 days**.
> - **Sublata Causa:** Earn ${card('Sublata Causa', 'apoSublata')}.
> - **Irae Draconis:** Earn ${card('Irae Draconis', 'irae')} with **members of the company you served as a Helix Adept**.
> - **Promethean:** Earn ${card('Promethean Totalum', 'proTotalum')} or **two class-specific Promethean accolades**.
${OTHER_CLASSES}
> - **Operation Reports:** Report **at least 75 Operations** in ${REPORTS}.
> - **Event Participation:** Participate in **at least one company or server event**. **Deathwatch Tours do not count as company or server events**.
### Personal Gene-Seed Record
As a **Helix Adept**, personally **find and carry the Gene-Seed on all Operations** on {AbsoluteDifficulty} **Absolute** difficulty or higher.
### Verification
Complete these Operations with **another Apothecary**, **an Officer of your company**, or **a member of Legion Command**.
### Recommendations
> - **Number:** **Three positive recommendations from three different members**.
> - **Eligible Ranks:** **Sergeant or higher**.
> - **Membership:** **Preferably** from within your company.
> - **Submission:** Each recommending member submits their recommendation using the **Recommendation Form**.
${TICKS}
## Expectations
> - **Inherited Duties:** Continue all expectations of **Helix Adept**.
> - **Company Events:** Work with the **Chief Apothecary and Apothecary Biologis** to create, facilitate and participate in company events.
> - **Chapter Events:** Participate in and help facilitate community-wide events.
> - **Participation:** Encourage your company to take part in events.
> - **Guidance & Progression:** Support brothers and suggest promotion paths based on their skills and interests.
> - **Chapter Relationships:** Build relationships across companies, recognise members' passions and abilities and recommend suitable roles.
${UNIFORM}
${ACTIVITY}
${next('Apothecary Biologis', 'rkApothecaryBiologis')}`,
  rkApothecaryBiologis: `## Role & Significance
**The Apothecary Biologis are the three most senior Apothecarion members in each company.** They oversee community engagement and standards, report directly to the **Chief Apothecary** and help coordinate the Apothecarion and its events.
## Requirements
> - **Tenure:** Hold **Apothecary** for at least **60 days**.
> - **Defender of the Final Vault:** Earn ${card('Defender of the Final Vault', 'apoVault')}.
> - **Xenosbane Sigil:** Earn ${card('Xenosbane Sigil', 'xenosbane')}.
> - **Promethean:** Earn ${card('Promethean Totalum', 'proTotalum')}.
> - **Operation Reports:** Report **at least 150 Operations** in ${REPORTS}.
### Event Experience
Meet **one** planning route:
> - **Delivered Event:** **Plan and host at least one event** in your company or the server.
> - **Approved Plan:** **Fully plan an event** and have it **approved by the Chief Apothecary**.

Both routes also require **participation in at least two events** in your company or the server.
${PER_GROUP}
${TICKS}
### Selection & Appointment
Be **selected by the Chief Apothecary**. **Meeting every requirement does not guarantee appointment.**
## Expectations
> - **Inherited Duties:** Continue all expectations of the previous **Apothecarion** roles.
> - **Applicants & Training:** Review Apothecarion applicants, promote **Helix Adepts to Apothecaries** and train members within their companies and duties.
> - **Events:** **Create, plan, announce and facilitate** company and Legion-wide events.
> - **Community Oversight:** Monitor activity within your company and throughout the Chapter.
> - **Problem Solving:** Think critically about ideas, events and suggestions.
> - **Command Cooperation:** Work with company Captains and Lieutenants to uphold rules and encourage event participation.
${UNIFORM}
${ACTIVITY}
${next('Chief Apothecary', 'rkChiefApothecary')}`,
  rkChiefApothecary: `## Role & Significance
The Chief Apothecary leads **all Apothecaries and the Apothecarion**, overseeing community engagement and Chapter relations. As guardian of the Chapter's genetic legacy, the office also embodies the preservation of its sacred Gene-Seed and the wellbeing of its brothers.
## Expectations
> - **Apothecarion Leadership:** Oversee all Apothecaries, including their battlefield triage and Gene-Seed extraction duties.
> - **Community Leadership:** Oversee community engagement events and community relations.
> - **Guides & Walkthroughs:** Organise and share Operation guides on finding and extracting Gene-Seed and keeping brothers alive.
> - **Knowledge:** Share deeper insights into Gene-Seed preservation and battlefield medicine.
> - **Recruitment & Mentorship:** Cultivate, recruit and mentor Apothecaries, preparing them for their duties.
> - **Command Advice:** Advise the **Chapter Master** on matters affecting the community.
${UNIFORM}
${ACTIVITY}
## Advancement
**Chief Apothecary is the head appointment of the Apothecarion.**`,
}

// High Command and the other roles, from their Standards. The overview posts have no card; the open
// [CLASSIFICATION TO VERIFY] marker is left out, the placeholder name stays.
const NO_ASPIRATION = (group) => `## Selection & Appointment
${group} roles are offered **only by High Command**, in **rare circumstances**. They **cannot be applied for or requested**, and members **must not submit an Aspiration** for them.`
const HIGH_COMMAND = `${NO_ASPIRATION('High Command')}
## Expectations
${ACTIVITY}`
const advisor = (whom) => `${NO_ASPIRATION('Dreadnought')}
## Expectations
> - **Experience:** Draw on your **in-game and in-server leadership experience**.
> - **Advisory Assignment:** Serve as an advisor to your **assigned member of ${whom}**.
> - **Guidance & Problem Solving:** Offer guidance, insight and resolutions to issues faced by the groups assigned to that member.`

const COMMAND_POSTS = {
  rkChapterMaster: `## Role & Significance
The Chapter Master is the **ultimate authority within the Chapter**, leading its **rank-and-file members, Captains and Pantheon Council members**.

As the embodiment of the Chapter's honor and strength, the Chapter Master ensures its **success in battle** and **adherence to the Promethean Creed**.
${HIGH_COMMAND}`,
  rkPyreGuard: `## Role & Significance
The Pyre Guard are the **Primarch's honour guard** and elite leaders of the **Salamanders Chapter**.

They ensure **coordination** and **adherence to the Promethean Creed** among the **Pantheon Council**. Their authority extends across the wider **XVIII Legion**, maintaining its **unity and honor**.
${HIGH_COMMAND}`,
  rkPrimarchtheLordofDrakes: `## Role & Significance
The Lord of Drakes is the **Primarch** and **final authority within the XVIII Legion**.

As the founder of the Legion's ranks, he leads all who trace their lineage back to **Vulkan**.
${HIGH_COMMAND}`,
  rkVenerableDreadnought: `## Role & Significance
Venerable Dreadnoughts have shown significant devotion to the **XVIII Legion** and have held a **command position in the past**. They bring their experience to the Chapter as members of the **Pantheon Council**.
${advisor('High Command')}`,
  rkOtherClassificationDreadnought: `## Role & Significance
These Dreadnoughts hold various roles throughout the server and have shown significant devotion to the **Specialty Group or Battle Company** to which they are assigned.
${advisor('the Pantheon Council')}`,
  rkDreadnought: `## Role & Significance
Dreadnoughts are long-serving members of the **XVIII Legion** with stories and experience to share. They have shown faithful devotion to the Chapter and have historically been active within the server.

They retain this rank within their **Battle Company** while their current activity is **intermittent** for various reasons. When they awaken, they are ready to join their brothers in battle.
${NO_ASPIRATION('Dreadnought')}`,
  rkArchivistLibrarian: `## Role & Significance
Librarium Archivists participate in the **XVIII Legion** through **lore discussions, tabletop gaming, miniature painting and other forms of artistic expression**. Tabletop participation may include **discussion or virtual tabletop**.
## Requirements
> - **Eligibility:** For members who **do not own Space Marine 2** but wish to participate in the community through these activities.
### Selection & Appointment
> - **Availability:** This role is **not available at sign-up**.
> - **Request:** **Tag an Epistolary or the Chief Librarian** to request assignment.
## Access
> - **The Librarium Forum:** Participate in **painting events and lore discussions**.
> - **Chalice of Fire:** Join **community discussions**.
> - **The Librarium Chat:** Spend time with fellow members in a smaller, **company-style group**.

**Other Specialty Groups:** ${APOTHECARION} · ${ARMOURY} · ${RECLUSIAM} · ${LIBRARIUM}`,
}

// The parts of the Deathwatch posts built by post(), by card: their words go into the card too (below)
const DWP = {}
// Every post as written, the guild's and the Docket's own. A card shows POSTS (below), not these.
const FULL_POSTS = {
  ...LEGION_POSTS,
  ...ARTEFACT_POSTS,
  ...RANK_POSTS,
  ...SPECIALTY_POSTS,
  ...COMMAND_POSTS,
  // the Docket's own: no Discord post stands behind them
  reliquii: lines(
    '## Requirements',
    quote([
      '- Every weapon of every class at max level {ArmouryRelic} **Relic** Tier:',
      ...CLASSES.map(
        ([cls, latin]) => `  - {zclass${cls.toLowerCase()}} ${card('Reliquii ' + latin, 'reliquii' + latin)}: ${cls} (${DOMX[latin].slots.join(', ')})`,
      ),
    ]),
    TICKS,
    '## Verification',
    quote([
      '- One screenshot per weapon slot of every class in the {ArmouryRelic} **Armoury**, showing every weapon of that slot at max **Relic** Tier, attached to your post.',
    ]),
  ),
  ...Object.fromEntries(
    CLASSES.map(([cls, latin]) => {
      const slots = DOMX[latin].slots.join(', ')
      return [
        'reliquii' + latin,
        lines(
          '## Requirements',
          quote([
            `- Every weapon the {zclass${cls.toLowerCase()}} **${cls} Class** can have at max level {ArmouryRelic} **Relic** Tier (${slots}).`,
            `- Asked for by ${card('Dominus ' + latin, 'dom' + latin)}; all seven make ${card('Reliquii Totalum', 'reliquii')}.`,
          ]),
          TICKS,
          '## Verification',
          quote([
            `- One screenshot per weapon slot (${slots}) in the {ArmouryRelic} **Armoury**, showing every ${cls} weapon of that slot at max **Relic** Tier, attached to your post.`,
          ]),
        ),
      ]
    }),
  ),
  ewClasses: lines(
    '## Requirements',
    quote(['- Reach **Level 8 (First Captain)** with **every class** in {EternalWar} **Eternal War**.']),
    TICKS,
    '## Verification',
    quote(['- One screenshot of each class, attached to your post.']),
  ),
  ewVeterancy: lines(
    '## Requirements',
    quote(['- Reach **Veterancy Level 50** in {EternalWar} **Eternal War**.']),
    TICKS,
    '## Verification',
    quote(['- One screenshot of your Veterancy Level, attached to your post.']),
  ),
  soloOps: lines(
    '## Gameplay Requirements',
    quote([
      `- Complete **every Operation** in **True Solo** on ${ABS} difficulty while meeting the following requirements:`,
      '  - {Geneseed} **Geneseed** secured.',
      '  - {Terminus} **Extermination Rank A**.',
      '  - **Zero (0)** {Incapacitations} incapacitations.',
    ]),
    TICKS,
  ),
  purgatus: post(
    (DWP.purgatus = {
      lore: "There are times when the Ordo Xenos determines that standard engagement protocols are insufficient, and overwhelming, experimental force is the only answer. The Purgatus Tacticus is a highly specialized accolade awarded to a Kill-Team trusted to deploy the Deathwatch's most volatile and sacred wargear in the field.",
      duty: true,
      ops: [`- On ${ABS} difficulty, complete **four (4) different** ${TYRANID} Operations ${SEE}`, SECURE, incaps(ONE)],
      shots: 'six (6)',
      mods: [
        ['Play two (2) operations with:', ['Technological Revolution', 'Surplus', 'Hallowed Relic', 'Depleted Armour']],
        ['Play two (2) operations with:', ['Harvest of Vitae', 'Imperial Fervour', 'Enemy Sighted', 'Buffed Enemies']],
      ],
    }),
  ),
  tresVictoriae: post(
    (DWP.tresVictoriae = {
      lore: 'There are victories born of overwhelming firepower, and then there are victories carved from sheer, bloody-minded endurance. The Tres Victoriae is an accolade that honors the latter. It is awarded to a Kill-Team that has survived a trinity of relentless, grueling campaigns—striking the head from the enemy, exfiltrating through hostile lines, and reclaiming lost ground—while wading through a literal ocean of alien flesh.',
      duty: true,
      limits: [
        'In {SiegeMode} **Siege Mode** the **Heavy Bolter Rifle** is **not allowed** to be used.',
        'In {Stratagems} **Custom Stratagems**, the use of flame- or heat-based weaponry is **prohibited**. This restriction applies to both **primary and secondary weapons**.',
      ],
      ops: [
        `- On ${ABS} difficulty, complete {2Decapitation} **Decapitation**, {9Exfiltration} **Exfiltration** & {11Reclamation} **Reclamation** ${SEE}`,
        SECURE,
        incaps('**no more** than **three (3)**'),
      ],
      sieges: [...siege(SUB, 25, 'two (2)', true), ...siege(ABS, 15, 'two (2)', true), ...siege(ABS, 20, 'three (3)')],
      shots: 'eight (8) to nine (9)',
      gear: true,
      mods: [
        ['{2Decapitation} Decapitation', ['Imperial Fervour', 'Astra Militarum', 'Supremacy of the Strong', 'Detonation Risk']],
        ['{9Exfiltration} Exfiltration', ['Deep Pockets', 'We Stand as One', 'Major Challenge', 'Twice the Foe']],
        ['{11Reclamation} Reclamation', ['Unleashed Fury', 'Doomed Offensive', 'Meat for the Slaughter', 'On the Clock']],
      ],
    }),
  ),
  castellan: post(
    (DWP.castellan = {
      lore: "Deep within the adamantium heart of every Watch Fortress lie the Black Vaults. These heavily shielded reliquaries house the Inquisition’s most dangerous secrets, forbidden xenotech, and the sacred, master-crafted weapons wielded by heroes long dead. To be named a Castellan of the Black Vaults is to be trusted as the ultimate warden of the Deathwatch's armory—a title earned only by proving that your faith is a stronger weapon than any gun.",
      duty: true,
      limits: ['You are **only** allowed to use {ArmouryMasterCrafted} **Master-Crafted Weapons**.'],
      ops: [
        `- On ${SUB} difficulty, complete **four (4) different** ${TYRANID} Operations and **two (2)** {Chaos} **Chaos** Operations ({4Reliquary} Reliquary & {8Obelisk} Obelisk) ${SEE}`,
        '  - Secure the {Geneseed} **Geneseed**, extract (at least) **1x {ArmouryRelic} Armoury Data**, extract (at least) **1x {GuardianRelic} Guardian Relic** and achieve {Terminus} **Extermination Rank A**.',
        incaps('**zero (0)**'),
      ],
      sieges: siege(SUB, 20, 'three (3)'),
      shots: 'eight (8) to nine (9)',
      gear: true,
      note: 'Screenshot of Guardian Relic can be taken with the active modifiers __in-game__, near the end of the operation.',
      mods: [
        ['Play the four (4) {Tyranid} Tyranid operations with:', ['Doomed Offensive', 'Buffed Enemies', 'Hardened Skins', 'Major Challenge']],
        ['Play the two (2) {Chaos} Chaos operations with:', ['Intelligence Lapse', 'Buffed Enemies', 'Major Challenge', 'Twice the Foe']],
      ],
    }),
  ),
  xenopurge: post(
    (DWP.xenopurge = {
      lore: 'The galaxy is vast, and the alien menace is endless. To be recognized as a Xenopurge Expert by the Watch Commanders is to be acknowledged as a true artisan of total xenos eradication. This title is not won in a single skirmish; it is forged in the crucible of apocalyptic, sustained warfare.',
      duty: true,
      ops: [`- On ${ABS} difficulty, complete **all (6)** ${TYRANID} Operations ${SEE}`, SECURE, incaps('**no more** than **two (2)**')],
      sieges: siege(ABS, 20, 'two (2)'),
      shots: 'five (5) to six (6)',
      mods: [
        ['Play three (3) operations with:', ['Deep Pockets', 'Extreme Challenge', 'Effective Taunt', 'Twice the Foe']],
        ['Play three (3) operations with:', ['Doomed Offensive', 'Corrosion', 'Hardened Skins', 'Supremacy of the Strong']],
      ],
    }),
  ),
  xenosbane: `> — *Forged from the tempered ceramite of fallen brethren and solemnly blessed by the Chaplains of the Watch Fortress, the Xenosbane Sigil is a mark of rare and ultimate distinction among the Adeptus Astartes. To bear the Xenosbane Sigil is to carry the silent respect of Chapter Masters and Inquisitors alike. It marks the wearer not merely as a veteran of a hundred campaigns, but as a master purger of the alien—a relentless watcher who stood at the absolute precipice of the galactic abyss and held the line so that Mankind might endure another millennium.*
## Requirements
> - It is awarded **exclusively** to those battle-brothers who have survived and **successfully concluded** a grueling Tour of Service—**a Long Vigil**—within the elite and secretive ranks of the ${DW}.
> -# _This accolade is officially used to track which members have completed their tours and have earned the **right to wear** the Deathwatch Pauldron._`,
  vigilia: `> — *Awarded to those who stand as unwavering guardians against the xenos threat, this accolade honors relentless vigilance, discipline, and service in the Emperor’s name. Bearing the mark of the Deathwatch, it represents a warrior’s commitment to endure the long vigil, purge the alien, and protect humanity from the darkness beyond the stars.*
## Requirements
<checks>
_Oaths can be found in the **Lectern of Oaths** within the Deathwatch while on **active duty**._
-# Oaths are not ranks, roles, or honours bestowed upon a Battle-Brother, but commitments willingly sworn and fulfilled through service, discipline, and deeds in the Emperor’s name.`,
  killMarine: `> — The title of **Deathwatch Kill-Marine** is a prestigious and temporary accolade bestowed upon those battle-brothers who emerge victorious from a **Deathwatch Tour**. It serves as a mark of distinction within the Watch, recognizing those whose efforts, martial prowess, and dedication have placed them above their peers during the campaign.
>
> To bear the title of **Kill-Marine** is to stand among the current champions of the Deathwatch, carrying the recognition of the Watch until a future Tour determines those worthy to succeed them.
## Requirements
> - Those who emerge victorious at the conclusion of a **Deathwatch Tour** will officially be awarded the ***Deathwatch Kill-Marine*** Accolade.
> - **Accolade Duration**
>   - The ***Deathwatch Kill-Marine*** title is a **temporary event accolade**.
>   - Those awarded the title will retain it until the conclusion of a future Deathwatch Tour in which new victors are determined.
>   - Once new Kill-Marines are recognized, the previous holders will relinquish the active accolade.
> - **Legacy**
>   - Although the ***Deathwatch Kill-Marine*** Accolade itself is temporary, the achievement of earning it is permanent.
>   - Every victorious Kill-Marine and their deeds during the Tour will be permanently recorded in this hall.
>   - Former holders therefore remain recognized as past Kill-Marines of the Deathwatch, even after the active accolade has passed to the victors of a later Tour.`,
  ictus: post(
    (DWP.ictus = {
      lore: "There are xenos leviathans so deeply entrenched within the swarm that standard engagements end only in a protracted slaughter. To break them requires a strike of singular, devastating purpose. Flush with overcharged wargear and localized munition reserves, your Kill Team must act as the Emperor's Scythe. Plunge directly into the heart of the infestation, endure the unyielding fury of their most monstrous champions, and sever the head of the beasts in flawless strokes. Strike true, leave no brother behind, and let the horde crumble in the wake of your fury.",
      ops: [`- On ${ABS} difficulty, complete {2Decapitation} **Decapitation** & {11Reclamation} **Reclamation** ${SEE}`, SECURE, incaps(ONE)],
      shots: 'six (6)',
      mods: [['', ['Technological Revolution', 'Deep Pockets', 'Buffed Enemies', 'Supremacy of the Strong']]],
    }),
  ),
  decretum: post(
    (DWP.decretum = {
      lore: 'By sealed writ of the Watch Fortress, this decree is bestowed upon those kill-teams who pursue the alien with unwavering resolve and leave no trace of its corruption behind. Against overwhelming xenos resistance, the brothers of the Deathwatch must endure, secure that which is sacred, recover what is owed to the armoury, and return only when the foe has been judged, broken, and erased from the Emperor’s realm.',
      ops: [`- On ${ABS} difficulty, complete **two (2) different** (non-boss) ${TYRANID} Operations ${SEE}`, SECURE, incaps(ONE)],
      shots: 'six (6)',
      mods: [['', ['Deep Pockets', 'Extreme Challenge', 'Buffed Enemies', 'Twice the Foe']]],
    }),
  ),
  ruptura: post(
    (DWP.ruptura = {
      lore: 'To fight the Tyranid swarm is to drown in a living, screaming ocean of claws and teeth. This honor is not awarded simply for surviving the tide, but for actively shattering the alien hive mind that directs it. It recognizes a Kill-Team that plunged into the densest concentrations of a fleet and methodically hunted down its Synapse creature.',
      limits: ['You are **not allowed** to use either **Pyreblaster** or **Pyrecannon**.'],
      ops: [`- On ${ABS} difficulty, complete {2Decapitation} **Decapitation three (3) times** ${SEE}`, SECURE, incaps(ONE)],
      shots: 'nine (9)',
      gear: true,
      mods: [
        ['{2Decapitation} Decapitation - Run 1', ['Astra Militarum', 'Surplus', 'Supremacy of the Strong', 'Meat for the Slaughter']],
        ['{2Decapitation} Decapitation - Run 2', ['Deep Pockets', 'Migraine', 'Supremacy of the Strong', 'Major Challenge']],
        ['{2Decapitation} Decapitation - Run 3', ['Deep Pockets', 'We Stand as One', 'Supremacy of the Strong', 'Extreme Challenge']],
      ],
    }),
  ),
  provocatio: post(
    (DWP.provocatio = {
      lore: "A mark of true veterancy awarded to kill-teams who actively invite the enemy's worst. This badge signifies a hunter who does not merely survive the swarm's Extremis threat, but waits for the call to bring them forth—and eradicates them all.",
      ops: [
        `- On ${ABS} difficulty, complete **one (1)** ${TYRANID} Operation ${SEE}`,
        SECURE,
        incaps(ONE, ''),
        '    - Kill a total of **fifty (50)** {Extremis} **Extremis** opponents.',
      ],
      shots: 'six (6)',
      mods: [['', ['Deep Pockets', 'Extreme Challenge', 'Summoner', 'Coordinated Calls']]],
    }),
  ),
  venatio: post(
    (DWP.venatio = {
      lore: "This honor is not awarded simply for killing xenos—it is awarded for absolute, uncompromising perfection under the most harrowing conditions. It recognizes a Kill-Team that stepped into an apex predator's hunting ground, stripped of standard supply lines, and not only survived, but dominated.",
      ops: [`- On ${ABS} difficulty, complete **four (4) different** ${TYRANID} Operations ${SEE}`, SECURE, incaps(ONE)],
      shots: 'six (6)',
      mods: [['', ['Imperial Fervour', 'Buffed Enemies', 'Hunted', 'Spoils of War']]],
    }),
  ),
}

// The Deathwatch in the new design (user, 2026-12-25): its posts' words stand in the card as the specialists' do (hero: reqLines
// in Requirements, lead and notes in Gameplay Requirements) and the lore behind Read lore, never behind a button in the banner. The
// nine built by post() from the same parts as their posts, so both say the same; the other three from their posts by hand.
// a line for the card: no list mark, no underscores (DocketText draws only bold), an emoji before the bold it stood in (one inside
// is not drawn: "**1x {ArmouryRelic} Armoury Data**")
const bare = (l) =>
  l
    .replace(/^\s*- /, '')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|[\s(])_(.+?)_(?=$|[\s.,)])/g, '$1$2')
    .replace(/\*\*(.+?)\*\*/g, (m, inner) => {
      const em = inner.match(/\{\w+\}/g)
      return em ? `${em.join(' ')} **${inner.replace(/\{\w+\}\s*/g, '').trim()}**` : m
    })
const heroOfPost = ({ duty, limits = [], ops, sieges, shots, gear, note }) => ({
  reqLines: [
    [
      `Must be completed ${duty ? 'while on **active duty** (Tour) and ' : ''}with two (2) other **active** members in the ${DW}.`,
      'Operation Reports must be completed **after the tour has started**.',
    ],
    ...limits.map((l) => ['{WeaponRestriction} ' + l]),
  ],
  lead: 'In {Stratagems} **Custom Stratagems**, ' + bare(ops[0]).replace(/^On /, 'on '),
  // what every operation asks, under the lead and so right over the operations (user, 2026-12-27: one flow, as the Apothecarion)
  leadLines: ops.slice(1).map(bare),
  // the Siege rows under the post's heading, on the card only: the application has its own (Siege Report)
  ...(sieges ? { hds: [[0, 'In {SiegeMode} **Siege Mode**, complete the following requirements:']] } : {}),
  notes: [['Verification', shotLines({ sieges, shots, gear, note }).map(bare)]],
})
const OATHS = [
  'Oaths can be found in the **Lectern of Oaths** within the Deathwatch while on **active duty**.',
  'Oaths are not ranks, roles, or honours bestowed upon a Battle-Brother, but commitments willingly sworn and fulfilled through service, discipline, and deeds in the Emperor’s name.',
]
const DW_OWN = {
  xenosbane: {
    lead: `Awarded **exclusively** to those battle-brothers who have survived and **successfully concluded** a grueling Tour of Service (**a Long Vigil**) within the elite and secretive ranks of the ${DW}.`,
    notes: [
      [
        'Deathwatch Pauldron',
        ['This accolade is officially used to track which members have completed their tours and have earned the **right to wear** the Deathwatch Pauldron.'],
      ],
    ],
  },
  vigilia: { notes: [['Lectern of Oaths', OATHS]] },
  killMarine: {
    lead: 'Those who emerge victorious at the conclusion of a **Deathwatch Tour** will officially be awarded the **Deathwatch Kill-Marine** Accolade.',
    notes: [
      [
        'Accolade Duration',
        [
          'The **Deathwatch Kill-Marine** title is a **temporary event accolade**.',
          'Those awarded the title will retain it until the conclusion of a future Deathwatch Tour in which new victors are determined.',
          'Once new Kill-Marines are recognized, the previous holders will relinquish the active accolade.',
        ],
      ],
      [
        'Legacy',
        [
          'Although the **Deathwatch Kill-Marine** Accolade itself is temporary, the achievement of earning it is permanent.',
          'Every victorious Kill-Marine and their deeds during the Tour will be permanently recorded in this hall.',
          'Former holders therefore remain recognized as past Kill-Marines of the Deathwatch, even after the active accolade has passed to the victors of a later Tour.',
        ],
      ],
    ],
  },
}
// the lore: the post's opening quote, without its marks
const loreOf = (text) =>
  /^> — \*?([\s\S]*?)\*?\n## /
    .exec(text)?.[1]
    .replace(/\n>\s?/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
for (const [k, hero] of [...Object.entries(DWP).map(([k, p]) => [k, heroOfPost(p)]), ...Object.entries(DW_OWN)]) {
  const a = ITEM[k]
  a.hero = { ...a.hero, ...hero }
  a.lore ||= DWP[k]?.lore || loreOf(FULL_POSTS[k])
}
// Survivalist and Reliquii in the card's words (user, 2026-12-27), from the same parts as their posts
const survivalistHero = (difficulty, whose, team, cls) => ({
  reqLines: [[team], ...(cls ? [[`Use the {zclass${cls.toLowerCase()}} **${cls}** for every mission.`]] : [])],
  lead: `Complete **every mission** on ${difficulty} difficulty while meeting the following requirements:`,
  leadLines: [
    `**Zero (0) ${whose}** {Incapacitations} incapacitations.`,
    '{Geneseed} **Geneseed** secured.',
    'At least {ArmouryRelic} **1x Armoury Data** secured.',
    '{Terminus} **Extermination Rank A**.',
  ],
  ...(cls ? {} : { notes: [['One at a time', [ONE_AT_A_TIME]]] }),
})
const RELIC = '{ArmouryRelic} **Relic** Tier'
const OWN_HERO = {
  ...Object.fromEntries(Object.entries(SURV).map(([k, p]) => [k, survivalistHero(...p)])),
  reliquii: {
    lead: `Every weapon of every class at max level ${RELIC}:`,
    leadLines: CLASSES.map(([cls, latin]) => `{zclass${cls.toLowerCase()}} **Reliquii ${latin}**: ${cls} (${DOMX[latin].slots.join(', ')})`),
    notes: [
      [
        'Verification',
        [
          'One screenshot per weapon slot of every class in the {ArmouryRelic} **Armoury**, showing every weapon of that slot at max **Relic** Tier, attached to your post.',
        ],
      ],
    ],
  },
  ...Object.fromEntries(
    CLASSES.map(([cls, latin]) => {
      const slots = DOMX[latin].slots.join(', ')
      return [
        'reliquii' + latin,
        {
          lead: `Every weapon the {zclass${cls.toLowerCase()}} **${cls} Class** can have at max level ${RELIC} (${slots}).`,
          notes: [
            ['Part of', [`Asked for by **Dominus ${latin}**; all seven make **Reliquii Totalum**.`]],
            [
              'Verification',
              [
                `One screenshot per weapon slot (${slots}) in the {ArmouryRelic} **Armoury**, showing every ${cls} weapon of that slot at max **Relic** Tier, attached to your post.`,
              ],
            ],
          ],
        },
      ]
    }),
  ),
}
// Dominus from the same parts as its posts: the restrictions stand in the Requirements (user, 2026-12-24)
const RANKED = 'Hold the rank of **Battle Brother** or higher.'
const dominusHero = (cls, latin) => {
  const icon = `{zclass${cls.toLowerCase()}}`,
    extra = latin === 'Signifer'
  return {
    reqs: [
      [RANKED],
      [`{AcPeritus${latin}} **Peritus ${latin}** achieved.`],
      [
        `**Reliquii ${latin}**: Every weapon the ${icon} **${cls} Class** can have must be max level {ArmouryRelic} **Relic** Tier (${DOMX[latin].slots.join(', ')}).`,
      ],
    ],
    reqLines: DOMINUS[latin].map((l) => [l.replace(/^- /, '')]),
    lead: `In {Stratagems} **Custom Stratagems** on ${ABS} difficulty run **two (2) full** {Tyranid} **Tyranid** Operations and **two (2) full** {Chaos} **Chaos** Operations playing as the ${icon} **${cls} Class**.`,
    leadLines: [
      'Secure the {Geneseed} **Geneseed**, extract {ArmouryRelic} **1x Armoury Data**, and achieve {Terminus} **Extermination Rank A** with **zero (0) team** {Incapacitations} incapacitations for each Operation.',
      '**Geneseed Exclusion** (not required): Obelisk',
      '**Disqualified Operations:** Vox Liberatis, Disruption, and Purgation',
      'Completed **after the posting date** of this accolade.',
    ],
    notes: [
      [
        'Verification',
        [
          `Requires a **total of ${extra ? 'eight (8)' : 'six (6)'} Screenshots.**`,
          '(1) Screenshot of the Victory (Objectives) screen.',
          "(3) Screenshots of each participant's stats.",
          '(1) Screenshot of the Armoury Data.',
          '(1) Screenshot of the active modifiers in-game, near the end of the operation.',
          ...(extra ? ['(2) Screenshots of the helpers with Artificer Melee Weapons loadout (in-game Drop Pod).'] : []),
        ],
      ],
    ],
  }
}
Object.assign(OWN_HERO, {
  ...Object.fromEntries(CLASSES.map(([cls, latin]) => ['dom' + latin, dominusHero(cls, latin)])),
  domMinister: {
    reqs: [[RANKED]],
    lead: 'Complete **twelve (12)** Dominus Class Missions (as the Minister).',
    leadLines: [
      'You can only help one brother with their classes (the **four (4) required** operations), so you would have to help **three (3)** unique members.',
      'One set of Dominus Class Missions must assist a member from your company.',
      'All other Dominus Class Missions must assist a different member of the XVIIIth Legion (each time) and must be outside of your company.',
    ],
  },
  domTotalum: {
    reqs: [
      [RANKED],
      ['{AcDominusMinister} **Dominus Minister** achieved.'],
      ['All class Dominus accolades achieved: ' + CLASSES.map(([, latin]) => `{AcDominus${latin}} **Dominus ${latin}**`).join(' · ') + '.'],
    ],
  },
  // the apprenticeships: the Docket's own words, no Discord post behind them
  appDisciple: {
    lead: 'Win **nine (9)** operations within 60 days with either of the 18th Legion members who ran your Forging Trial, in any combination.',
    notes: [['Company Veteran', ['Bypasses the 20-operation requirement for Company Veteran.']]],
  },
  app0: {
    lead: 'Win **nine (9)** operations on {LethalDifficulty} **Lethal** or {AbsoluteDifficulty} **Absolute** with six parties made up of members of the Specialty Role groups, each in a separate specialty role.',
    leadLines: ['The same member may be in at most two teams.'],
    notes: [
      [
        'Specialty Roles',
        [
          '**Apothecarion:** Initiate, Apothecary, Apothecary Biologis, Chief Apothecary.',
          '**Reclusiam:** Judiciar, Chaplain, Reclusiarch, Master of Sanctity.',
          '**Librarium:** Lexicanium, Librarian, Epistolary, Chief Librarian.',
          '**Mechanicus:** Tech Adept, Techmarine, Master of the Forge.',
        ],
      ],
    ],
  },
})
for (const [k, hero] of Object.entries(OWN_HERO)) ITEM[k].hero = { ...ITEM[k].hero, ...hero }
// a card whose post's words stand in it (curated: the 1st Company; user, 2026-12-27) keeps the post's quote behind Read lore
for (const a of Object.values(ITEM)) if (a.hero && ['reqs', 'lead', 'reqLines', 'notes'].some((x) => a.hero[x])) a.lore ||= loreOf(FULL_POSTS[a.k] || '')

/**
 * Every other card, laid out as the posts above from what the Docket knows of it: its notes (`d`), its ticks and its
 * modifiers. Our summary, not the guild's wording: a card shows its original post from the Legion Archive when the
 * archive holds it, and this only when it does not. A pasted original goes into POSTS and replaces it.
 */
const LABEL = /^([A-Z][\w &'-]{0,24}): (.+)$/
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const bullet = (l) => {
  const m = LABEL.exec(l)
  return m ? `- **${m[1]}:** ${m[2]}` : `- ${cap(l)}`
}
const modLine = ([b, n]) => (n in BUFFS || n in DEBUFFS ? mod(n) : `- {${b === 'b' ? 'Buff' : 'Debuff'}} **${n}**`)
// "Obelisk: Migraine": each mission's modifiers under its own heading, as the posts set them
const modBlock = (mods) => {
  let at = ''
  return mods.flatMap(([b, n]) => {
    const [, where, name] = /^(.+?): (.+)$/.exec(n) || [null, '', n]
    const head = where && where !== at ? ['### ' + (at = where)] : []
    return [...head, modLine([b, name])]
  })
}
function summaryPost(a) {
  // a proof named inside a line goes with the verification
  const notes = (a.d || '')
    .split('\n')
    .flatMap((l) => l.split(/(?<=\.) (?=Proof: )/))
    .filter(Boolean)
  const parts = { role: [], req: [], Expectations: [], Verification: [], Advancement: [] }
  const SECTION = { Expected: 'Expectations', Verification: 'Verification', Proof: 'Verification', 'Next rank': 'Advancement' }
  notes.forEach((l, i) => {
    const m = LABEL.exec(l)
    const into = m && SECTION[m[1]]
    if (into === 'Expectations') parts[into].push(...m[2].split(/; /).map((x) => '- ' + cap(x.replace(/\.$/, '')) + '.'))
    else if (into) parts[into].push(into === 'Advancement' ? `**Next Rank:** ${m[2]}` : bullet(m[2]))
    else if (/^NCOs, WOs/.test(l)) parts.Expectations.push('- ' + l)
    else if (a.track === 3 && i === 0 && !m) parts.role.push(l)
    else parts.req.push(bullet(l))
  })
  const ticks = !!(a.req?.length || a.ms)
  // ticks alone say nothing the card does not show: no text, no Requirements button
  if (!parts.role.length && !parts.req.length && !a.mods && !['Verification', 'Expectations', 'Advancement'].some((h) => parts[h].length)) return ''
  return lines(
    parts.role.length ? ['## Role & Significance', ...parts.role] : [],
    parts.req.length ? ['## Requirements', ...quote(parts.req)] : ticks ? [''] : [], // ticks alone need no heading
    ticks ? TICKS : [],
    ['Verification', 'Expectations', 'Advancement'].flatMap((h) => (parts[h].length ? [`## ${h}`, ...(h === 'Advancement' ? parts[h] : quote(parts[h]))] : [])),
    a.mods ? ['## Modifier Requirements', ...quote(modBlock(a.mods))] : [],
  )
}
/**
 * The Docket is a tracker: a card whose post lives on the guild (it has a LINK) shows only its ticks, its modifiers
 * and, for a rank, its Advancement; the whole post is one click away on Discord. Only the Docket's own posts (no guild
 * post: the class Reliquii, Eternal War, Solo Ops, Kill-Marine) stay whole.
 */
const sectionOf = (text, h) => {
  // a section ends at the next heading, or at the ticks' mark (a post may set it right under one)
  const m = new RegExp(`^## ${h}\\n([\\s\\S]*?)(?=^## |^${TICKS}$|(?![\\s\\S]))`, 'm').exec(text)
  return m ? m[1].trimEnd() : ''
}
function tracker(k, text = '') {
  const a = ITEM[k]
  const mods = text
    ? sectionOf(text, 'Modifier Requirements')
        .split('\n')
        .filter((l) => l.startsWith('>'))
    : a.mods
      ? quote(modBlock(a.mods))
      : []
  const next = k.startsWith('rk') && sectionOf(text, 'Advancement')
  // rules to keep while playing (Dominus loadouts, Deathwatch weapons): above the ticks, whatever else is left out
  const rules = [...text.matchAll(/^## (.*Restrictions)$/gm)].flatMap(([, h]) => [`## ${h}`, sectionOf(text, h)])
  if (a.restrict) rules.push('## Restrictions', ...quote(a.restrict)) // a card without a kept post (Custis Antiqui: Vanguard on Disruption)
  return [
    ...rules,
    // no heading: the bar and the ticks' own title already say Requirements; the blank first line lets CHECKS be found
    ...(a.req?.length || a.ms ? ['', TICKS] : []),
    ...(mods.length ? ['## Modifier Requirements', ...mods] : []),
    ...(next ? ['## Advancement', next] : []),
  ].join('\n')
}
export const POSTS = Object.fromEntries(
  [
    ...Object.entries(FULL_POSTS).map(([k, t]) => [k, LINKS[k] && ITEM[k] ? tracker(k, t) : t]),
    ...Object.keys(LINKS)
      .filter((k) => ITEM[k] && !FULL_POSTS[k])
      .map((k) => [k, tracker(k)]),
  ].filter(([, t]) => t),
)
/** Every post as written: behind the bar's Requirements where the card's own text leaves nothing beside its ticks. */
export const WHOLE = FULL_POSTS

export const SUMMARY = Object.fromEntries(
  CATS.flatMap(([, , secs]) => secs.flatMap((s) => s[2]))
    .filter((a) => !POSTS[a.k] && !a.hero?.lead) // a card with a lead says it in the guild post's words (Master of the Warp)
    .map((a) => [a.k, summaryPost(a)])
    .filter(([, t]) => t),
)

// A rank's way on (user, 2026-12-27): its post's Advancement read into groups of cards and drawn as a path (DetailPath), its
// Role & Significance behind Read lore; neither stays in the text panel (rankText)
const RANK_PARTS = /(^|\n)## (Advancement|Role & Significance)\n[\s\S]*?(?=\n## |$)/g
const CARD_LINK = /\[([^\]]+)\]\(https:\/\/docket\/(\w+)\)/g
const textOfCard = (k) => (POSTS[k]?.split(CHECKS.trim()).join('').trim() ? POSTS[k] : WHOLE[k] || SUMMARY[k] || '')
/** By rank: groups ([label, [[name, key]]]: Next Rank, Company Titles …), the rest of its Advancement as lines, the ranks before it. */
export const RANK_PATH = {}
for (const a of Object.values(ITEM)) {
  if (a.track !== 3) continue
  const text = textOfCard(a.k)
  const groups = [],
    rest = []
  for (const para of sectionOf(text, 'Advancement')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)) {
    const m = /^\*\*(.+?):\*\* (.+)$/.exec(para)
    const named = m ? [...m[2].matchAll(CARD_LINK)].filter((x) => ITEM[x[2]]).map((x) => [x[1], x[2]]) : []
    // a line of nothing but cards is a group; any other paragraph stays as words, its cards named bold (DocketText links them)
    if (named.length && !m[2].replace(CARD_LINK, '').replace(/[\s·]/g, '')) groups.push([m[1], named])
    else
      rest.push(
        ...para
          .replace(/\*\*(\[[^\]]+\]\([^)]+\))\*\*/g, '$1')
          .replace(CARD_LINK, '**$1**')
          .split('\n'),
      )
  }
  RANK_PATH[a.k] = { groups, text: rest, prev: [] }
  const role = sectionOf(WHOLE[a.k] || text, 'Role & Significance')
  if (role) a.lore ||= role.replace(/\*\*/g, '').replace(/\s+/g, ' ')
}
// Firedrake Veteran's post has no Advancement: its way on is Veteran Sergeant (Firedrake Path) (user, 2026-12-27)
RANK_PATH.rkFiredrakesstCompany?.groups.unshift(['Next Rank', [['Veteran Sergeant (Firedrake Path)', 'rkVeteranSergeantFiredrakePath']]])
// it may hold a company title too (user, 2026-12-28)
RANK_PATH.rkFiredrakesstCompany?.groups.push([
  'Company Titles',
  [
    ['Company Ancient', 'rkCompanyAncient'],
    ['Company Champion', 'rkCompanyChampion'],
  ],
])
// and a Company Veteran may go on to Firedrake Veteran (user, 2026-12-28)
RANK_PATH.rkCompanyVeteran?.groups.find(([l]) => l === 'Next Rank')?.[1].push(['Firedrake Veteran', 'rkFiredrakesstCompany'])
// from Battle Brother up, every Battle Company rank may move into a specialist line, as Captain's post says (user, 2026-12-28);
// not a "Next" group, so the specialists' first ranks keep Battle Brother alone as the rank before them
const SPECIALTY = RANK_PATH.rkCaptain?.groups.find(([l]) => l === 'Alternative Specialty Paths')
const BATTLE = CATS.find(([id]) => id === 'ranks')?.[2].flatMap((s) => s[2]) || []
for (const a of BATTLE.slice(BATTLE.findIndex((a) => a.k === 'rkBattleBrother') + 1))
  if (SPECIALTY && RANK_PATH[a.k] && !RANK_PATH[a.k].groups.some(([l]) => l === SPECIALTY[0])) RANK_PATH[a.k].groups.push(SPECIALTY)
for (const [k, p] of Object.entries(RANK_PATH))
  for (const [label, named] of p.groups) if (/^Next/.test(label)) for (const [, n] of named) RANK_PATH[n]?.prev.includes(k) || RANK_PATH[n]?.prev.push(k)
/** A rank's post for the text panel: without what the path and Read lore show. */
export const rankText = (t) => t.replace(RANK_PARTS, '').trim()

// Company Champion and Ancient: the Legion's contest rules under the Stage 1 and Stage 2 headings of Gameplay Requirements, as the 1st Company's
// trials carry theirs (user, 2026-12-28; was a folded panel of their own). Left out: what the rows say already (the objectives, a round's weapon
// its row names); the scoring and Sudden Death stand under Stage 2, where the contest ends.
for (const k of ['rkCompanyChampion', 'rkCompanyAncient']) {
  const rules = /(?:^|\n)## Contest Rules\n([\s\S]*?)(?=\n## |$)/.exec(WHOLE[k] || '')?.[1] || ''
  const part = () => /(?:^|\n)### ([^\n]+)\n([\s\S]*?)(?=\n### |$)/g
  const parts = Object.fromEntries(
    [...rules.matchAll(part())].map(([, h, body]) => [
      h,
      body
        .trim()
        .split('\n')
        .map((l) => l.replace(/^> - /, '').trim())
        .filter(Boolean),
    ]),
  )
  const rows = ITEM[k].req.map((x) => (typeof x === 'string' ? { t: x } : x))
  const said = (l) => {
    const w = /^\*\*Round \d:\*\* \*\*([^*]+)\*\*/.exec(l)?.[1]
    return /^\*\*Objectives:\*\*/.test(l) || (!!w && rows.some((x) => !x.only && x.t.includes(w.replace(/^Artificer /, ''))))
  }
  const head = (n) => rows.findIndex((x) => !x.only && x.hd?.startsWith('Stage ' + n))
  // a bold name links to its card (DocketText): "your Captain" is the company's, no rank to open (user, 2026-12-28)
  const lines = (keys) =>
    keys
      .flatMap((h) => (h === 'Sudden Death' ? (parts[h] || []).map((l) => '**Sudden Death:** ' + l) : parts[h] || []))
      .filter((l) => !said(l))
      .map((l) => l.replace(/\*\*Captain\*\*/g, 'Captain'))
  const keys = Object.keys(parts)
  const one = head(1),
    two = head(2)
  if (one < 0 || two < 0 || !keys.length) continue
  ITEM[k].req[one] = { ...rows[one], hdLines: lines(keys.filter((h) => h.startsWith('Stage 1'))) }
  ITEM[k].req[two] = { ...rows[two], hdLines: lines(keys.filter((h) => !h.startsWith('Stage 1'))) }
}

// Company Champion and Ancient: the companies with requirements of their own (tabs on the card), between banner and checks (CO_TITLES in links.js; user, 2026-12-28)
const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th']
const titled = Object.keys(CO_TITLES).sort((x, y) => x - y)
const andJoin = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0])
if (titled.length)
  for (const k of ['rkCompanyChampion', 'rkCompanyAncient'])
    ITEM[k].hero = {
      ...ITEM[k].hero,
      intro: `Currently, the ${andJoin(titled.map((n) => NTH[n - 1]))} Company ${titled.length > 1 ? 'set' : 'sets'} requirements of ${titled.length > 1 ? 'their' : 'its'} own in place of the Legion-wide ones: ${titled.map((n) => `[${NTH[n - 1]} Company](_coTitles${n})`).join(', ')}. Your company's tab is the one that counts.`,
    }
