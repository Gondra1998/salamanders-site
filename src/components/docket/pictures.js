// Pictures kept with the page, for what the Discord has no emoji for: by emoji name, or by item key (a rank's icon).
const PICTURES = import.meta.glob('./img/*.webp', { eager: true, import: 'default' })
export const pictureOf = (name) => (name && PICTURES[`./img/${name}.webp`]) || null
