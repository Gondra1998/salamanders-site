// What a detail view shows under its missions (`verify` in the catalogue: Warp Harvester, Custis Antiqui, Litany, Sublata Causa; user
// 2026-12-23): the rules and the modifiers, by map. Shown, never ticked: the operation report proves them (user, 2026-12-23), so a mission
// counts by its kills (Warp) or its tick (ops) alone. Each condition stands once on the card, in the lead or these rules, never under each
// mission (user, 2026-12-24). Pure: no store, no Vue.

// the map a modifier belongs to ("Reliquary: Sharpshooter"), or '' where it holds on every mission
const mapOfMod = (n) => n.match(/^(.+?): /)?.[1] || ''

/** The modifiers' keys and names, with the kind (b: boon, d: bane), what each does and the map it belongs to ('' every one). */
export const modsOf = (a, text = '') =>
  a.mods?.length ? a.mods.map(([kind, n], j) => ({ key: 'mod' + j, n, kind, why: a.verify?.modWhy?.[j] || '', at: mapOfMod(n) })) : modsInText(text)

// a card without mods of its own: those its post text lists under Modifier Requirements ("### heading", then
// "- {Buff} **Name** *— what it does*"), so that they stand in their panel too, never in the banner (user, 2026-12-25)
export const MOD_SECTION = /^## Modifier Requirements\n([\s\S]*?)(?=^## |^<checks>$|(?![\s\S]))/m
export function modsInText(text) {
  let at = ''
  let g = 0 // each heading its own group, even where two say the same (Purgatus: two sets "Play two (2) operations with")
  const out = []
  for (const l of (MOD_SECTION.exec(text)?.[1] || '').split('\n').map((x) => x.replace(/^>\s?/, '').trim())) {
    const head = /^###\s+\*?(.+?)\*?$/.exec(l)
    if (head) ((at = head[1].replace(/:$/, '')), g++)
    const m = /^- \{(Buff|Debuff)\} \*\*(.+?)\*\*(?: \*— (.+)\*)?$/.exec(l)
    if (m) out.push({ key: 'mod' + out.length, n: m[2], kind: m[1] === 'Buff' ? 'b' : 'd', why: m[3] || '', at, g })
  }
  return out
}

// notes only to read fold away in a panel of their own, as the modifiers do (DetailVerify; user, 2026-12-27): by their title.
// A title added here folds on every card whose post has it.
export const FOLDS = ['Verification']
/** A card's notes ([[title, [lines]]]) that stand open, and the lines of those that fold. */
export const openNotes = (notes = []) => notes.filter(([t]) => !FOLDS.includes(t))
export const foldedLines = (notes = []) => notes.filter(([t]) => FOLDS.includes(t)).flatMap(([, lines]) => lines)

// a Verification's screenshots as a small table (user, 2026-12-27): "(3) Screenshot of …" a row each, "Requires a total of …"
// its total and note; the lines before stand over the table (Warp's Terminus corpse), those after under it (the loadout rule)
const SHOT = /^\((\d+)\) Screenshots?( or video)? (?:of|showing|in) (?:the )?(.+?)\.?((?: \(for .+\))?)$/
const TOTAL = /^Requires a \*\*total of (.+?) Screenshots\.\*\*\s*(?:—\s*)?(.*)$/
/**
 * { before, rows: [{ n, what, sub }], total ('6', '8–9' or '': never summed, a line before may ask one more, as Warp's corpse), note, after }; no rows: every line in before. what is
 * the screenshot, sub what the post adds after a dash, the first comma or in "(for …)", "or a video" where it may be one.
 */
export function shotsOf(lines = []) {
  const out = { before: [], rows: [], total: '', note: '', after: [] }
  for (const t of lines) {
    const s = TOTAL.exec(t)
    const m = !s && SHOT.exec(t)
    if (s) ((out.total = [...s[1].matchAll(/\((\d+)\)/g)].map((x) => x[1]).join('–')), (out.note = s[2].replace(/^\((.*)\)$/, '$1')))
    else if (m) {
      // the screenshot in bold, what qualifies it (after a dash or the first comma) quieter under it
      const [what, ...rest] = (m[3][0].toUpperCase() + m[3].slice(1)).split(/ — |, /)
      const sub = [...rest, m[4].trim().replace(/^\((.*)\)$/, '$1'), m[2] ? 'or a video' : ''].filter(Boolean).join(' · ')
      out.rows.push({ n: +m[1], what, sub })
    } else (out.rows.length || out.total ? out.after : out.before).push(t)
  }
  return out
}

/** The rule sentences under the missions: { t }. */
export const rulesOf = (a) => (a.verify?.rules || []).map(([t]) => ({ t }))
