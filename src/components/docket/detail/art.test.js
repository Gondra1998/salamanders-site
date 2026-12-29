import { expect, it } from 'vitest'
import { MISSIONS } from '../../../lib/docket/catalogue'
import { ALL } from '../../../lib/docket/rules'
import { modsOf } from '../../../lib/docket/verify'
import { bannerOf, missionPic, modPic } from './art'

it('has a picture for every mission of the catalogue', () => {
  expect(MISSIONS.filter(([n]) => !missionPic(n)).map(([n]) => n)).toEqual([])
})

it('finds a banner by card key, else by the hero picture, else none', () => {
  for (const k of ['apoVault', 'apoMedica', 'apoWarp', 'apoCustis', 'apoLitany', 'apoSublata']) expect(bannerOf({ k }), k).toContain(k)
  expect(bannerOf({ k: 'none', hero: { img: 'warp' } })).toContain('warp-banner')
  expect(bannerOf({ k: 'none' })).toBe('')
})

it('has an icon for every modifier of a detail view, by its name alone', () => {
  const mods = ALL.filter((a) => a.verify).flatMap((a) => modsOf(a).map((m) => m.n))
  expect(mods.length).toBeGreaterThan(15)
  expect(mods.filter((n) => !modPic(n))).toEqual([])
  expect(modPic('Intelligence Lapse (Tyranid missions)')).toBe(modPic('Intelligence Lapse')) // small SVGs come inlined: compare, never read the url
  expect(modPic('Intelligence Lapse')).toBeTruthy()
  expect(modPic('No such modifier')).toBe('')
})
