// Dominus Minister: the brothers a Minister helped (record mb: [{ w: '<@id>' or a typed name, home: true when of the
// member's own company, ops: the four operations, each { m: mission index, c: the Dominus class it was run as
// ('Sagittarii'), u: its operation report } }]).
// The guild's rule: twelve missions as three full sets of four, one brother each: one of the own company, two different
// ones outside it. The classes of a set may differ (user, 2026-12-20, after a member's application: "help one brother
// with their classes"); each operation is proven by its own report, as that application does. Room for more brothers
// (4 and 8) is kept; only full sets count. An older entry with one class and the brother's application (c, u) is no set.
// A row "mb: home | other, sets" is met once that many brothers of its group have a full set.
// (Our own earlier reading counted operations instead: 4 for the own company, 8 for others, any split. Not the rule.)
import { CLASSES, FOE, MISSIONS } from './catalogue.js'
import { isLink as https } from './links.js'

export const MINISTER = { home: 4, other: 8 }
/** The operations of a set. */
export const SET_OPS = 4
/** The missions a Dominus operation may be: those of one enemy (Vox Liberatis, Disruption and Purgation are disqualified). */
export const DOM_MISSIONS = MISSIONS.map((m, i) => [m, i]).filter(([[name]]) => FOE[name])

/** An operation of a set: a Dominus mission, the class it was run as, and its report. */
export const isOp = (o) => !!(o && FOE[MISSIONS[o.m]?.[0]] && CLASSES.some(([, latin]) => latin === o.c) && https(o.u))
/** A full set: four such operations. */
export const isSet = (b) => !!(b && Array.isArray(b.ops) && b.ops.filter(isOp).length >= SET_OPS)

/** The brothers of a group with a full set. */
export const fullSets = (list, home) => (list || []).filter((b) => b && !!b.home === home && isSet(b))

export const brothersOk = (list, x) => fullSets(list, x.mb === 'home').length >= (x.sets || 1)
