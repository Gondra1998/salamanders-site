import { defineStore } from 'pinia'
import { getDocketEarned, getDocketRecord, getDocketReference, putDocketRecord } from '../lib/buildsApi'
import { CATS } from '../lib/docket/catalogue'
import {
  ALL,
  bindApplicant,
  bindCompany,
  bindDeathwatch,
  bindLinkTicks,
  bindMedals,
  bindNitro,
  bindRoleRanks,
  createRules,
  provenBy,
  roleRanks,
} from '../lib/docket/rules'
import { createEngine } from '../lib/docket/engine'
import { LINKS } from '../lib/docket/links'
import { FOREIGN } from '../lib/docket/discord'
import { MAX_SAVE_BYTES, saveBytes } from '../lib/docket/backup'
import { asPut, isScored, oneSave, putChanges, same, saysSame, settle, withUndone } from '../lib/docket/draft'
import { memberFinder } from '../lib/docket/team'
import { useAuth } from './auth'
import { useRoster } from './roster'

// The Personal Docket: the signed-in member's own service record, as the server keeps it (server/src/docketHandler.js),
// and the emoji, links and role mentions the page needs. The page only shows; the server checks every read and write.
//
// status: idle, loading, ready, signin (no or a refused token), denied (not a Legion member), unavailable.
// save:   saved, pending (a change waits SAVE_DELAY_MS), saving, error (the last save failed; the next change or visit
//         retries), large (the server refuses a record of this size: only a change can help).
// A save sends the version it was based on. If another device saved first the server answers with its record, which
// replaces this one; what was changed here waits as a draft until the member puts it back or leaves it out: nothing is
// merged in silence, and nothing is lost in silence. Several drafts wait in a row, the oldest first (`draft`). One put
// back (`putBack`) keeps its place before the others until the server has it: if that fails it is offered again there.
// What was changed besides comes after them (`unsaved`). All of it is in the tab from the change on, not only once a save
// failed: signing out, or a reload, may come before any save.
// Everything belongs to `owner`, the account it was loaded for: another account starts over, and no save goes out
// under it.
export const SAVE_DELAY_MS = 800
const UNDO_DEPTH = 50
const SENT_KEPT = 5 // of more failed saves in a row the oldest become one (oneSave, `merged`): what they changed is still known

let seq = 0 // a load's answer lands only if no later load() or reset() started since
let session = 0 // one account's stay: a save's answer lands only in the stay that sent it
let timer = null
let inFlight = null // the running save; it also sends what is changed while it runs
let asked = 0 // the last time the roles were read again after a conflict: only that answer counts
let reading = 0 // that time, while its answer is still to come

// A text field gives its value only when it is left (change). What is typed in the one in focus goes in as leaving it would,
// and the focus stays. Only where something was typed since it last gave its value (input fires on typing, not when the page
// sets a value): a field only clicked into would put its old value over another device's. Not a tick or a select: their
// change is no typing, and a handler may take it as a press.
// The team field (DocketTeam) keeps its typed name apart and adds it when left (blur): gone, for a page hidden, closed or about to take
// its fields away. Whether its value was given before says nothing of that name (Codex 10, 2026-12-30). After a conflict the page
// stays, and the name waits in the field.
// In a list whose entries are known by their place alone (data-by-place) another entry may stand under the cursor after a conflict, or
// once one is emptied, and take what is typed on (Codex, 2026-12-31): there the field is left, by blur() as by hand; the events it did not
// bring, as in a window behind another, are sent after it.
const typedIn = new WeakSet()
globalThis.document?.addEventListener('input', (e) => typedIn.add(e.target), true)
globalThis.document?.addEventListener('change', (e) => typedIn.delete(e.target), true)
function commitTyped(gone = false) {
  const el = globalThis.document?.activeElement
  const placed = !!el?.closest('[data-by-place]') && (!gone || typedIn.has(el))
  if (placed) {
    el.blur()
    globalThis.getSelection?.()?.removeAllRanges() // Edge keeps it in the field, and text put in without a key (dictation) goes there
  }
  if (!el?.matches('textarea, input:not([type=checkbox], [type=radio], [type=file], [type=button], [type=submit])')) return
  if (typedIn.has(el)) el.dispatchEvent(new Event('change', { bubbles: true }))
  if (gone || placed) el.dispatchEvent(new Event('blur'))
}

// The drafts also live in the tab's storage, by account, until they are saved or left out: the page may be read again, and
// signing in leaves it. With them the saves without an answer (sent): { version, record, n: how many of the drafts, from
// the first, it holds, later: what was changed after it, merged: several in one, which never went out like that and so are
// no proof that the server has any of them }.
const draftKey = (owner) => `salamanders-docket-draft:${owner}`
function storeDrafts(owner, drafts, unsaved, sent) {
  try {
    // an Undo may leave nothing unsaved, and still be a change if one of those saves arrived
    if (!drafts.length && !unsaved && !sent.some((x) => x.later)) return sessionStorage.removeItem(draftKey(owner))
    const keep = (x) => sessionStorage.setItem(draftKey(owner), JSON.stringify({ drafts, unsaved, sent: x }))
    try {
      keep(sent)
    } catch {
      keep([]) // too much for the tab: the drafts matter more
    }
  } catch {
    // no storage, or full: they last as long as the page
  }
}
/** The drafts kept for this account, without those the server has (saved: its answer) from a save that got none. */
function storedDrafts(owner, saved) {
  try {
    const { drafts, unsaved, sent = [] } = JSON.parse(sessionStorage.getItem(draftKey(owner)))
    const landed = sent.find((x) => !x.merged && x.version + 1 === saved?.version && same(x.record, saved.record))
    const rest = landed ? landed.later : orNull(allChanges(unsaved, sent, saved?.record))
    return [...drafts.slice(landed?.n ?? 0), ...(rest ? [{ conflict: false, changes: rest }] : [])]
  } catch {
    return []
  }
}
// Any rank may have a Discord role: which do is only known once the roles are read.
const ANY_RANK = roleRanks(ALL.map((a) => a.k))
const orNull = (changes) => (Object.keys(changes).length ? changes : null)
// with what was undone since the saves without an answer, where the server's record shows that one arrived
const allChanges = (unsaved, sent, record) => sent.reduce((all, x) => withUndone(all, x.later, record), unsaved ?? {})

const initial = () => ({
  status: 'idle',
  owner: null, // the Discord id of the account this record belongs to
  record: {},
  version: 0,
  base: '{}', // the record as the server last had it, as JSON: what differs from it is not saved yet
  // [{ version, record as JSON, putBack: the drafts put back that it holds, merged }]: saves since the last answer. One that failed
  // may have been stored all the same, so each is kept until the server says which record it has.
  sent: [],
  emoji: {},
  links: LINKS,
  roles: {},
  held: [], // item keys the member's Discord roles hold, as the server read them
  tracked: [], // item keys that have a Discord role at all (none while the server could not read the roles)
  me: null, // { name, avatar, company } as the guild has them, or null while the server could not read them
  // The server did not say who the member is (me: no member list, or not on it), or the roles above are older than the
  // record: until they are read they correct nothing, no rank changes and no whole record comes in.
  stale: false,
  save: 'saved',
  drafts: [], // [{ conflict, changes (lib/docket/draft.js) }] that could not be saved and wait for the member's word
  unsaved: null, // the other changes the server does not have
  putBack: [], // [{ draft, before: the record it went into, as JSON }] not saved yet: Undo lets that draft wait again
  undo: [], // earlier records, as JSON, newest last
  holders: { status: 'idle', entries: [], checkedAt: null }, // who holds each Discord role of a card (Earned by), read once
})

const failure = (err) => (err?.status === 401 ? 'signin' : err?.status === 403 ? 'denied' : 'unavailable')
const copy = (v) => JSON.parse(JSON.stringify(v))
// A record coming in, without its null fields: the page never writes one, an import may (backup.js), and to a draft null is a value it
// is unsure of (oneSave), so that what another device put there was gone (Codex 15, 2026-12-30)
const withoutNulls = (v) =>
  JSON.parse(JSON.stringify(v), function (_, x) {
    return x === null && !Array.isArray(this) ? undefined : x
  })
const accountId = () => useAuth().member?.id ?? null

export const useDocket = defineStore('docket', {
  state: initial,
  getters: {
    // find: the roster, so that your own server name is never your team mate once it has come (Codex, 2026-12-26)
    rules(s) {
      return createRules(s.record, { find: this.find })
    },
    /** Item keys the member's Discord roles prove: the role itself, or a held Totalum's parts; never a lower rung. */
    verified: (s) => provenBy(s.held, { ladders: false }),
    // Earned by: card key → the members whose roles prove it, a Totalum or higher rung covering what it covers (once for all cards)
    holdersBy: (s) => {
      const by = {}
      for (const e of s.holders.entries) for (const k of provenBy(e.held)) (by[k] ||= []).push(e)
      return by
    },
    /** Ranks held only by their Discord role: never ticked by hand, set from the roles on every load and change. */
    roleRanks: (s) => roleRanks(s.tracked),
    // The artifact's text code (engine.js) on a copy of the record: reading never changes the record.
    engine(s) {
      return createEngine({ record: copy(s.record), emoji: s.emoji, links: s.links, roles: s.roles, disputed: this.disputed, find: this.find })
    },
    /** The draft to decide on now. */
    draft: (s) => s.drafts[0] ?? null,
    /** Where putting it back would replace what the record shown says by now: [item key, field, …]. */
    clashes() {
      return this.draft ? this.withChanges(this.draft.changes).clashes : []
    },
    /** Contest rows on which a waiting draft and the record differ, as 'item key:row': their result is not final. */
    disputed(s) {
      const clashes = s.drafts.flatMap((d) => this.withChanges(d.changes).clashes)
      return new Set(clashes.filter(([k, f, i]) => f === 'rs' && isScored(k, i)).map(([k, , i]) => k + ':' + i))
    },
    /** (item, row) → whether a contest row counts as confirmed: ticked, and no draft disputes it. */
    confirmed() {
      return (a, i) => this.rules.rOn(a, i) && !this.disputed.has(a.k + ':' + i)
    },
    /** A name typed → the member it means, once the roster is here (lib/docket/team.js): one index for every card. */
    find: () => memberFinder(useRoster().roster),
    /** The roster is on its way: the names typed before a comma are not counted yet (next.js). */
    rosterLoading: () => useRoster().status === 'loading',
    /** { rank, honours } for the bar: the highest earned rank's name, and the honours earned. */
    summary() {
      if (this.status !== 'ready') return null
      const r = this.rules
      return { rank: r.topRank()?.n ?? '', honours: ALL.filter((a) => !a.track && !a.act && r.done(a)).length }
    },
  },
  actions: {
    async load() {
      const { token } = useAuth()
      const owner = accountId()
      if (owner !== this.owner) this.reset()
      this.owner = owner
      const mine = ++seq
      if (!token) {
        this.reset() // what is not saved is in the tab, and a save on its way may not write to it any more
        this.status = 'signin'
        return
      }
      this.status = 'loading' // no changes until the record is here
      // What this page still has to save goes first, so that the answer holds it.
      if (inFlight || this.save !== 'saved') {
        if (this.save === 'error') this.save = 'pending'
        await this.flush()
        if (mine !== seq || this.status !== 'loading') return
        if (this.save !== 'saved') {
          this.status = 'ready' // still not saved: the member's own record stays, to try again
          return
        }
      }
      try {
        const [saved, ref] = await Promise.all([getDocketRecord(token), getDocketReference(token)])
        if (mine !== seq) return
        const drafts = this.drafts.length ? this.drafts : storedDrafts(owner, saved)
        const { held, tracked, me } = this
        Object.assign(this, {
          ...initial(),
          status: 'ready',
          owner,
          emoji: { ...FOREIGN, ...(ref?.emoji ?? {}) }, // the other server's for the page's pictures; the guild's own win
          links: { ...LINKS, ...(ref?.links ?? {}) },
          roles: ref?.roles ?? {},
        })
        if (saved?.me) this.takeRoles(saved)
        else Object.assign(this, { stale: true, held, tracked, me }) // what this account's last answer said, if any
        this.adopt(saved?.record, saved?.version)
        this.correct()
        this.offer(drafts)
      } catch (err) {
        if (mine === seq) this.status = failure(err)
      }
    },

    takeRoles(saved) {
      this.held = Array.isArray(saved.held) ? saved.held : []
      this.tracked = Array.isArray(saved.tracked) ? saved.tracked : []
      this.me = saved.me
      this.stale = false
    },

    /** Reads the roles again, as after a conflict: they may have changed with the record. Without the member they stay stale. */
    async readRoles() {
      const [mine, at] = [seq, (reading = ++asked)]
      const saved = await getDocketRecord(useAuth().token).catch(() => null)
      if (reading === at) reading = 0
      if (!saved?.me || mine !== seq || at !== asked || accountId() !== this.owner) return
      this.takeRoles(saved)
      this.correct()
    },

    /** Ranks and company follow the Discord roles, the signature the sign-in: a record that says otherwise is corrected and saved. */
    correct() {
      const before = JSON.stringify(this.record)
      this.bindRoles()
      if (JSON.stringify(this.record) !== before) this.touched()
    },

    /**
     * Takes a record as the server has it; right after a conflict nothing is corrected, and nothing saved by itself. Only its medal cards
     * are shown as its history counts them, and go out so with the next save (Codex 14).
     */
    adopt(record, version) {
      this.record = record && typeof record === 'object' ? withoutNulls(record) : {}
      this.version = Number.isSafeInteger(version) ? version : 0
      this.base = JSON.stringify(this.record)
      bindMedals(this.record)
      this.sent = []
      this.unsaved = null
      this.putBack = []
      this.save = 'saved'
      this.undo = []
    },

    /**
     * What the member changed and the server does not have: { back: the drafts put back, as changed by hand since, rest: what
     * else, changes: all but those drafts } (settle); not what the roles correct by themselves. The drafts stay whole in
     * `putBack`, for Undo. From another record than the server's last: what was changed after that one.
     */
    pending(from = this.base, putBack = this.putBack) {
      const base = JSON.parse(from)
      this.bindRoles(base)
      let brought = base
      for (const { draft } of putBack) brought = this.withChanges(draft.changes, brought).record
      const [own, others] = [putBack.map((x) => x.draft), this.drafts].map((list) => list.map((d) => d.changes))
      const { back, ...now } = settle(base, brought, this.record, own, others)
      return copy({ back: putBack.map((x, i) => ({ ...x.draft, changes: back[i] })), ...now })
    },

    /** A record, the one shown unless given, with such changes put in, and the clashes. */
    withChanges(changes, record = this.record) {
      const byRole = CATS.some(([id]) => id === 'co' + this.me?.company)
      return putChanges(record, changes, { byRole })
    },

    /** Every draft the server does not have, in the order they were made: those put back are the oldest. */
    waiting() {
      return this.putBack.length ? [...this.pending().back, ...this.drafts] : this.drafts
    },

    /** Keeps what the server does not have in the tab, until it does. */
    keepUnsaved() {
      this.unsaved = orNull(this.pending().rest)
      this.store()
    },

    /** The saves without an answer as the tab keeps them (storeDrafts). */
    unanswered() {
      return this.sent.map(({ version, record, putBack, merged }) => {
        const after = this.putBack.filter((x) => !putBack.includes(x))
        const later = orNull(this.pending(record, after).changes)
        return { version, record: JSON.parse(record), n: this.putBack.length - after.length, later, merged }
      })
    },

    store() {
      storeDrafts(this.owner, this.waiting(), this.unsaved, this.unanswered())
    },

    /**
     * Lets these drafts wait, but for what the record says already (server: as it is there), unless a draft before it says
     * otherwise: the last word is the one that counts.
     */
    offer(drafts, server = this.record) {
      let ahead = this.record // with the drafts so far
      const met = drafts.map((d) => ({ ...d, changes: asPut(this.record, d.changes, true) }))
      this.drafts = met.filter(({ changes }) => {
        const tells = [this.record, server, ahead].some((from) => {
          const { record, clashes } = this.withChanges(changes, from)
          return clashes.length || !saysSame(record, from)
        })
        if (tells) ahead = this.withChanges(changes, ahead).record
        return tells
      })
      this.store()
    },

    /** Puts the draft's changes into the record, as one change that Undo takes back. */
    restoreDraft() {
      if (!this.draft || this.status !== 'ready') return
      const [waiting, ...rest] = this.drafts
      const draft = { ...waiting, changes: asPut(this.record, waiting.changes) }
      const { undo } = this
      this.change(() => (this.record = copy(this.withChanges(draft.changes).record)))
      if (this.undo !== undo) this.putBack.push({ draft, before: this.undo.at(-1) })
      this.drafts = rest
      this.keepUnsaved()
    },

    /** Leaves the draft out, for good; and one after it that only took it back. */
    dropDraft() {
      const server = JSON.parse(this.base)
      this.bindRoles(server)
      this.offer(this.drafts.slice(1), server)
    },

    bindRoles(record = this.record) {
      bindMedals(record)
      bindApplicant(record, useAuth().member?.id)
      bindNitro(record, useAuth().member?.premiumType)
      if (this.stale) return // the sign-in above is known all the same
      bindRoleRanks(record, this.verified, this.roleRanks)
      bindCompany(record, this.me?.company)
      bindDeathwatch(record, this.me?.deathwatch)
    },

    // Every change goes through here: it keeps the record before it for Undo and saves a moment later.
    change(apply) {
      if (this.status !== 'ready') return
      const before = JSON.stringify(this.record)
      apply()
      this.bindRoles() // no edit or backup can hand out a rank or company the roles do not
      if (this.stale) {
        // nor while they are unread: until then each rank stays as the record had it
        const had = JSON.parse(before)
        bindRoleRanks(this.record, new Set([...ANY_RANK].filter((k) => had[k]?.on)), ANY_RANK)
      }
      // the cards changed: a report there without its tick gets it (a draft put back, a quota with room again)
      const had = JSON.parse(before)
      bindLinkTicks(
        this.record,
        Object.keys(this.record).filter((k) => JSON.stringify(this.record[k]) !== JSON.stringify(had[k])),
      )
      if (JSON.stringify(this.record) === before) return
      this.undo = [...this.undo.slice(-(UNDO_DEPTH - 1)), before]
      this.touched()
    },

    /** Changes the record's entry for `key` (made if missing). */
    edit(key, fn) {
      this.change(() => {
        if (!this.record[key]) this.record[key] = {}
        fn(this.record[key])
      })
    },

    /** Runs fn(engine) on a copy of the record and keeps what it changed (a run, the Draconis history). */
    mutate(fn) {
      let out
      this.change(() => {
        const record = copy(this.record)
        out = fn(createEngine({ record, emoji: this.emoji, links: this.links, roles: this.roles, find: this.find }))
        bindMedals(record, this.record._dm?.h) // the last medal taken out of the history counts there too
        this.record = record
      })
      return out
    },

    /**
     * Replaces the whole record (restoring a backup). → false, and nothing changes, when it is too large to be saved, or
     * while the member and their roles are not known: they could not correct the ranks and company it brings. Then they are
     * asked for again.
     */
    replace(record) {
      if (this.stale) {
        if (!reading) this.readRoles()
        return false
      }
      const next = withoutNulls(record)
      this.bindRoles(next) // as it would be saved
      bindLinkTicks(next, Object.keys(next)) // as change() then makes it: its ticks count in the size (Codex, 2026-12-25)
      // a save without an answer yet may make the version one more, and a digit longer, before this one goes out
      if (saveBytes(next, this.version + (this.sent.length ? 1 : 0)) > MAX_SAVE_BYTES) return false
      this.change(() => (this.record = next))
      return true
    },

    undoLast() {
      const last = this.undo.at(-1)
      if (last === undefined || this.status !== 'ready') return false
      this.undo = this.undo.slice(0, -1)
      this.record = JSON.parse(last)
      this.bindRoles()
      if (this.putBack.at(-1)?.before === last) this.drafts = [this.putBack.pop().draft, ...this.drafts]
      this.touched()
      return true
    },

    touched() {
      this.save = 'pending'
      this.keepUnsaved()
      clearTimeout(timer)
      timer = setTimeout(() => this.flush(), SAVE_DELAY_MS)
    },

    /**
     * Saves now: when the page is hidden, and when the wait is over. One save at a time; a change made meanwhile follows it.
     * leaving: the page is hidden or closed, so what is typed in the focused field and not yet given goes too (Codex 02,
     * 2026-12-29: it was lost, and the page said Saved). Never on the timer, which would take a field while it is typed in.
     */
    flush(leaving = false) {
      if (leaving) commitTyped(true)
      clearTimeout(timer)
      timer = null
      if (inFlight) return inFlight // it goes on until nothing is pending
      if (this.save !== 'pending') return Promise.resolve()
      const run = this.send().finally(() => {
        if (inFlight === run) inFlight = null
      })
      inFlight = run
      return run
    },

    async send() {
      const mine = session
      while (this.save === 'pending') {
        if (accountId() !== this.owner) return this.reset() // never under another account
        clearTimeout(timer)
        timer = null
        this.save = 'saving'
        const record = copy(this.record)
        const putBack = [...this.putBack]
        this.sent = [...this.sent, { version: this.version, record: JSON.stringify(record), putBack }]
        if (this.sent.length > SENT_KEPT) {
          const [older, newer, ...rest] = this.sent
          const [base, a, b] = [this.base, older.record, newer.record].map((x) => JSON.parse(x))
          const both = oneSave(base, a, b)
          // one that says it all by itself stays as it went out
          const one = same(both, b) ? newer : same(both, a) ? older : { ...newer, record: JSON.stringify(both), merged: true }
          this.sent = [one, ...rest]
        }
        this.keepUnsaved() // the page may be gone before the answer
        try {
          const { version } = await putDocketRecord(useAuth().token, record, this.version)
          if (mine !== session) return
          this.version = version
          this.base = JSON.stringify(record)
          this.sent = []
          this.putBack = this.putBack.filter((x) => !putBack.includes(x))
          this.keepUnsaved() // what was changed while it ran is still to be saved
          if (this.save === 'saving') this.save = 'saved'
        } catch (err) {
          if (mine !== session) return
          if (err?.status === 409 && err.body) {
            // the last one is the save just refused; a version further on is another device's, though it may say the same
            const landed = this.sent.slice(0, -1).find((x) => !x.merged && x.version + 1 === err.body.version && same(JSON.parse(x.record), err.body.record))
            if (landed) {
              // no other device: the server has an earlier save of this page, only its answer was lost on the way
              Object.assign(this, { version: err.body.version, base: landed.record, sent: [], save: 'pending' })
              this.putBack = this.putBack.filter((x) => !landed.putBack.includes(x))
              this.keepUnsaved()
              continue
            }
            commitTyped() // else the record coming in takes it, and the draft never had it
            // an Undo counts after the refused save too: the browser may have sent that one twice, and the first is stored
            const changes = allChanges(this.pending().rest, this.unanswered(), err.body.record)
            const drafts = [...this.waiting(), { conflict: true, changes }]
            this.stale = true // the answer names no roles, and those read before may have changed with the record
            this.adopt(err.body.record, err.body.version)
            this.offer(drafts)
            if (this.status === 'ready') this.readRoles() // else load() is about to read all of it
            return
          }
          const barred = err?.status === 401 || err?.status === 403
          if (barred) {
            commitTyped(true) // the page takes its fields away now, and what is typed went with them (Codex, 2026-12-30)
            clearTimeout(timer) // no retry: signing in again sends it (load)
          }
          const changed = this.save === 'pending' // meanwhile: that change retries
          this.save = err?.status === 413 ? 'large' : 'error'
          if (this.save === 'large') {
            this.sent = this.sent.slice(0, -1) // refused as it came: the server cannot have it
            this.keepUnsaved()
          }
          if (barred) this.status = failure(err)
          else if (changed) this.touched()
          return
        }
      }
    },

    /** The Legion members who hold a card's Discord role, for its Earned by: once per visit, from the roster's cache. */
    async loadHolders() {
      if (this.holders.status !== 'idle') return
      const mine = seq
      this.holders = { ...this.holders, status: 'loading' }
      try {
        const got = await getDocketEarned(useAuth().token)
        if (mine !== seq) return
        this.holders = {
          status: 'ready',
          entries: Array.isArray(got?.entries) ? got.entries.filter((e) => Array.isArray(e?.held)) : [],
          checkedAt: got?.checkedAt ?? null,
        }
      } catch (err) {
        if (mine === seq) this.holders = { ...this.holders, status: failure(err) }
      }
    },

    /** Forgets the account and its record; what it was still saving ends without a trace. */
    reset() {
      seq++
      session++
      clearTimeout(timer)
      timer = null
      inFlight = null
      reading = 0
      Object.assign(this, initial())
    },
  },
})
