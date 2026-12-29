/**
 * What the Personal Docket needs from Discord beyond the repo:
 *
 *   emoji  the guild's emoji by name → { id, animated }, read through the bot and kept for `ttlMs`. The repo names
 *          emoji only; the page builds <:Name:id> and the picture link from this.
 *   links  item key → Discord link, from DOCKET_LINKS in server/.env: a JSON object of key → "channel" or
 *          "channel/message" (digits only), joined to the guild here. Optional: the page carries the links of
 *          src/lib/docket/links.js, and these override them.
 *   roles  from DOCKET_ROLES in server/.env (parseDocketRoles): the role mentions the posts write (keys starting "_",
 *          such as the Draconis Medal's command roles), sent as { key: [role id] }. The item keys there (accolade or
 *          rank key → its Discord role) are not sent: the cards' Earned by reads them on the server.
 *
 * A failed emoji read keeps serving the last good list; with none yet it throws, and the handler answers 503.
 */
const KEY = /^[A-Za-z0-9_]{1,64}$/
const PATH = /^\d{17,20}(\/\d{17,20})?$/
const GUILD = /^\d{17,20}$/

/** DOCKET_LINKS → { links: { key: url }, dropped: n }. Anything that is not a valid key and path is dropped, never guessed. */
export function parseDocketLinks(raw, guildId) {
  if (!raw || !GUILD.test(guildId ?? '')) return { links: {}, dropped: 0 }
  let doc
  try {
    doc = JSON.parse(raw)
  } catch {
    return { links: {}, dropped: -1 }
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { links: {}, dropped: -1 }
  const links = {}
  let dropped = 0
  for (const [key, path] of Object.entries(doc)) {
    if (KEY.test(key) && typeof path === 'string' && PATH.test(path)) links[key] = `https://discord.com/channels/${guildId}/${path}`
    else dropped++
  }
  return { links, dropped }
}

/**
 * DOCKET_ROLES → { items: { key: roleId }, mentions: { _key: [roleId] }, dropped: n }. An item key names one role (an
 * accolade or rank: holding it proves the honour); a key starting "_" names one role or a list (mentions in a post).
 */
export function parseDocketRoles(raw) {
  const out = { items: {}, mentions: {}, dropped: 0 }
  if (!raw) return out
  let doc
  try {
    doc = JSON.parse(raw)
  } catch {
    return { ...out, dropped: -1 }
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ...out, dropped: -1 }
  for (const [key, v] of Object.entries(doc)) {
    const ids = [].concat(v)
    if (!KEY.test(key) || !ids.length || !ids.every((id) => typeof id === 'string' && GUILD.test(id))) out.dropped++
    else if (key.startsWith('_')) out.mentions[key] = ids
    else if (ids.length === 1) out.items[key] = ids[0]
    else out.dropped++
  }
  return out
}

export function createDocketReference({ discord, links, mentions = {}, ttlMs = 10 * 60_000, now = Date.now }) {
  let emoji = null
  let until = 0

  async function readEmoji() {
    if (emoji && now() < until) return emoji
    try {
      const list = await discord.emojis()
      const next = {}
      for (const e of Array.isArray(list) ? list : []) {
        if (typeof e?.name === 'string' && typeof e?.id === 'string' && GUILD.test(e.id)) next[e.name] = { id: e.id, animated: e.animated === true }
      }
      emoji = next
      until = now() + ttlMs
    } catch (err) {
      if (!emoji) throw err
      // Discord failed: the last good list stays, and the next call tries again.
    }
    return emoji
  }

  return {
    /** → { emoji, links, roles }. Throws only when Discord has never answered. */
    async get() {
      return { emoji: await readEmoji(), links, roles: mentions }
    },
  }
}
