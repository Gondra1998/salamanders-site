// The Company Champion and Ancient contest's arithmetic, from what the member types on the card.
// Stage 1: one time per target; the stage's total under its 2 hour limit gives 1 point per full 15 minutes (at most 4),
// and over the limit is out. Stage 2: a round won (its score, as "3–2") gains 1 point, a round lost costs 1; the points
// carry over from Stage 1, and 0 or less at the end is out.

export const LIMIT_S = 2 * 3600
const STEP_S = 15 * 60
const MAX_POINTS = 4

/** "25" (minutes), "25:30" (minutes:seconds) or "1:02:00" (hours:minutes:seconds) → seconds; null if unreadable. */
export function parseTime(text) {
  const t = String(text || '').trim()
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null
  const p = t.split(':').map(Number)
  if (p.slice(1).some((n) => n > 59)) return null
  return p.length === 1 ? p[0] * 60 : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2]
}

/** Seconds → "1:05:09" or "25:30". */
export function fmtTime(sec) {
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = sec % 60
  const two = (n) => String(n).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

/** Stage 1 from its targets' times: { total, points, out }, or null while no time can be read. */
export function stageOne(times) {
  const secs = times.map(parseTime).filter((s) => s !== null)
  if (!secs.length) return null
  const total = secs.reduce((a, b) => a + b, 0)
  if (total > LIMIT_S) return { total, points: 0, out: true }
  return { total, points: Math.min(MAX_POINTS, Math.floor((LIMIT_S - total) / STEP_S)), out: false }
}

/** A round's score, whole ("3–2", "3-2", "3:2") → +1 won, -1 lost, 0 unread or level. */
export function roundResult(score) {
  const m = /^\s*(\d+)\s*[-–—:]\s*(\d+)\s*$/.exec(String(score || ''))
  return m ? Math.sign(Number(m[1]) - Number(m[2])) : 0
}

/** Stage 2 from its rounds' scores, on top of Stage 1's points: { rounds, total, out, played }. */
export function stageTwo(scores, carried = 0) {
  const results = scores.map(roundResult)
  const rounds = results.reduce((a, b) => a + b, 0)
  const played = results.filter(Boolean).length
  const total = carried + rounds
  return { rounds, total, played, out: played === scores.length && total <= 0 }
}

/**
 * One reading of a contest card, for the card, the Overview and the post: req its rows (sc: 'Time' or 'Score'), rs what is
 * typed on them, on(i) whether row i is ticked. null for a card without a contest. provisional: not every row of it is typed
 * and ticked. Stage 1 hands its points over only when every time is there and within the limit; until then points, and the
 * total after Stage 2, are null. Over the limit is out at once: a later time only adds to it.
 */
export function contestOf(req, rs, on) {
  const rows = (sc) => (req || []).flatMap((x, i) => (x.sc === sc ? [{ text: rs?.[i] || '', on: on(i) }] : []))
  const times = rows('Time')
  const scores = rows('Score')
  if (!times.length) return null
  const sum = stageOne(times.map((x) => x.text)) || { total: 0, points: 0, out: false }
  const entered = times.filter((x) => parseTime(x.text) !== null).length
  const complete = entered === times.length
  const one = {
    entered,
    of: times.length,
    total: sum.total,
    complete,
    out: sum.out,
    points: complete && !sum.out ? sum.points : null,
    provisional: !complete || !times.every((x) => x.on),
  }
  const { rounds, total, played, out } = stageTwo(
    scores.map((x) => x.text),
    one.points ?? 0,
  )
  const two = {
    played,
    of: scores.length,
    rounds,
    total: one.points === null ? null : total,
    out: one.points !== null && out,
    provisional: one.provisional || played < scores.length || !scores.every((x) => x.on),
  }
  return { one, two }
}

const pts = (n) => `${n} point${Math.abs(n) === 1 ? '' : 's'}`
const signed = (n) => (n > 0 ? '+' : '') + n
const soFar = (one) => `${one.entered} of ${one.of} times${one.entered ? ` · ${fmtTime(one.total)} so far` : ''}`

/** The two sums as the card shows them: { time, rounds }, by the calc of the row that opens the stage. */
export function contestText({ one, two }) {
  const open = (x) => (x.provisional ? ' · provisional' : '')
  return {
    time: one.out
      ? `${fmtTime(one.total)} · over 2 h: out`
      : one.complete
        ? `${fmtTime(one.total)} · ${pts(one.points)}${open(one)}`
        : one.entered
          ? soFar(one)
          : 'Enter each time',
    rounds: one.out
      ? 'Out after Stage 1'
      : !two.played
        ? 'Enter each score'
        : two.total === null
          ? `Rounds ${signed(two.rounds)} · Stage 1 still open`
          : `Rounds ${signed(two.rounds)} · total ${pts(two.total)}${two.out ? ': out' : ''}${open(two)}`,
  }
}

/** The same two as a post writes them. */
export function contestPost({ one, two }) {
  const open = (x) => (x.provisional ? ' (provisional)' : '')
  return {
    time:
      (one.out
        ? `Total time: ${fmtTime(one.total)} · over the 2 hour limit: eliminated`
        : one.complete
          ? `Total time: ${fmtTime(one.total)} · Points: ${one.points}`
          : soFar(one)) + open(one),
    rounds: one.out
      ? 'Eliminated in Stage 1: these rounds do not count' + open(one)
      : (!two.played
          ? `0 of ${two.of} rounds`
          : two.total === null
            ? `Rounds ${signed(two.rounds)} · Stage 1 still open`
            : `Points after Stage 2: ${two.total}${two.out ? ' · eliminated' : ''}`) + open(two),
  }
}
