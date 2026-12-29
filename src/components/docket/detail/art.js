// The pictures of a detail view (hero.img in the catalogue names one): its banner and an icon of icons.svg for each modifier, in
// the card's order. Every mission has its own picture (missions/, by its name: "Fall of Atreus" is fallofatreus.webp), for any card.
import warpBanner from './warp-banner.webp'

const MISSION_PICS = import.meta.glob('./missions/*.webp', { eager: true, import: 'default' })
export const missionPic = (name) => MISSION_PICS[`./missions/${name.toLowerCase().replace(/[^a-z]/g, '')}.webp`] || null

// A card's banner, a still of its animation (banners/, by card key: apoWarp.webp), else its hero picture: behind the head on hover,
// atop the open card, in a detail view's banner
const BANNERS = import.meta.glob('./banners/*.webp', { eager: true, import: 'default' })
export const bannerOf = (a) => BANNERS[`./banners/${a.k}.webp`] || ART[a.hero?.img]?.banner || ''

export const ART = {
  warp: { banner: warpBanner },
}

// A stratagem modifier's icon (mods/, our own line icons drawn by Codex, 2026-12-28, in place of the wiki's, whose use was never cleared), by its name in
// mods.json: "Reliquary: Sharpshooter" and "Intelligence Lapse (Tyranid missions)" go by Sharpshooter and Intelligence Lapse
import MODS from './mods.json'
const MOD_PICS = import.meta.glob('./mods/*.svg', { eager: true, import: 'default' })
export const modPic = (n) => MOD_PICS[`./mods/${MODS[n.replace(/^[^:]+: /, '').replace(/ \(.*\)$/, '')]}`] || ''
