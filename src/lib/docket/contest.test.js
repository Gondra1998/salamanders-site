import { describe, expect, it } from 'vitest'
import { contestOf, fmtTime, parseTime, roundResult, stageOne, stageTwo } from './contest.js'

describe('contestOf: one reading of a contest card', () => {
  const REQ = [{ t: 'a' }, ...Array(4).fill({ sc: 'Time' }), ...Array(3).fill({ sc: 'Score' })]
  const read = (values, ticked = () => true) => contestOf(REQ, Object.fromEntries(values.map((v, i) => [i + 1, v])), ticked)

  it('is null for a card without times', () => expect(contestOf([{ t: 'a' }], {}, () => true)).toBeNull())

  it('hands over points only from four readable times within the limit', () => {
    expect(read([]).one).toMatchObject({ entered: 0, of: 4, complete: false, points: null, provisional: true })
    expect(read(['25', 'x', '', '5']).one).toMatchObject({ entered: 2, total: 1800, complete: false, points: null })
    expect(read(['20', '20', '20', '20']).one).toMatchObject({ complete: true, points: 2, out: false, provisional: false })
    expect(read(['60', '61']).one).toMatchObject({ complete: false, points: null, out: true }) // no time can be taken back
  })

  it('has a total after Stage 2 only on points handed over', () => {
    expect(read(['25', '', '', '', '3–2']).two).toMatchObject({ played: 1, of: 3, rounds: 1, total: null, out: false })
    expect(read(['40', '40', '40', '1', '3–2', '3–2', '3–2']).two).toMatchObject({ rounds: 3, total: null })
    expect(read(['20', '20', '20', '20', '3–2', '1–3', '3–2']).two).toMatchObject({ total: 3, provisional: false })
    expect(read(['20', '20', '20', '20', '3–2']).two).toMatchObject({ total: 3, provisional: true })
  })

  it('is provisional until every row of it is ticked', () => {
    const all = ['20', '20', '20', '20', '3–2', '1–3', '3–2']
    expect(read(all, (i) => i !== 4)).toMatchObject({ one: { provisional: true }, two: { provisional: true } })
    expect(read(all, (i) => i !== 5)).toMatchObject({ one: { provisional: false }, two: { provisional: true } })
  })
})

describe('the contest arithmetic', () => {
  it('reads minutes, minutes:seconds and hours:minutes:seconds', () => {
    expect(parseTime('25')).toBe(1500)
    expect(parseTime('25:30')).toBe(1530)
    expect(parseTime('1:02:05')).toBe(3725)
    expect(parseTime(' 7:05 ')).toBe(425)
    for (const bad of ['', 'abc', '1:75', '1:2:3:4', '-5']) expect(parseTime(bad)).toBeNull()
  })

  it('writes a time back the way it reads', () => {
    expect(fmtTime(1530)).toBe('25:30')
    expect(fmtTime(3725)).toBe('1:02:05')
  })

  it('gives Stage 1 a point per full 15 minutes under 2 hours, at most 4, and out over the limit', () => {
    expect(stageOne(['20', '20', '20', '20'])).toStrictEqual({ total: 4800, points: 2, out: false }) // 80 min: 40 under
    expect(stageOne(['10', '10'])).toStrictEqual({ total: 1200, points: 4, out: false }) // capped at 4
    expect(stageOne(['60', '60'])).toStrictEqual({ total: 7200, points: 0, out: false }) // on the limit: in, 0 points
    expect(stageOne(['60', '60:01'])).toMatchObject({ points: 0, out: true })
    expect(stageOne(['', 'x'])).toBeNull()
  })

  it('counts a round won +1 and lost -1 on top of Stage 1, and 0 or less after all rounds is out', () => {
    expect(['3–2', '1-3', '3:0', '', '2–2'].map(roundResult)).toEqual([1, -1, 1, 0, 0])
    expect(['3 – 2', ' 1 : 3 ', '3—2'].map(roundResult)).toEqual([1, -1, 1])
    expect(['3abc2', '3:2:1', '3–2 won', 'x3–2', '3––2', '3 2', '3-', '-3–2', '3.5–2'].map(roundResult)).toEqual(Array(9).fill(0))
    expect(stageTwo(['3–2', '1–3', '3–1'], 2)).toStrictEqual({ rounds: 1, total: 3, played: 3, out: false })
    expect(stageTwo(['1–3', '0–3', '3–2'], 1)).toMatchObject({ total: 0, out: true })
    expect(stageTwo(['1–3', '', ''], 0)).toMatchObject({ total: -1, out: false }) // not over yet
  })
})
