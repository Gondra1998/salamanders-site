import { describe, it, expect } from 'vitest'
import { limitOf, splitMessage } from './discord.js'

describe('splitMessage', () => {
  it('keeps a short message whole', () => {
    expect(splitMessage('a\nb', 2000)).toStrictEqual(['a\nb'])
  })

  it('splits at line ends, every part within the limit, nothing lost', () => {
    const text = Array.from({ length: 300 }, (_, i) => `> line ${i} of the record`).join('\n')
    const parts = splitMessage(text, limitOf(false))
    expect(parts.length).toBeGreaterThan(1)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2000)
    expect(parts.join('\n')).toBe(text)
  })

  it('starts a heading in a new message once the one before is half full, and cuts an overlong line', () => {
    expect(splitMessage('x'.repeat(60) + '\n## Next\nmore', 100)).toStrictEqual(['x'.repeat(60), '## Next\nmore'])
    expect(splitMessage('y'.repeat(250), 100)).toStrictEqual(['y'.repeat(100), 'y'.repeat(100), 'y'.repeat(50)])
  })

  // user, 2026-12-22: a long application splits first between its head with the Requirements and its Gameplay Requirements
  it('splits a long application first before its Gameplay Requirements, then each part as needed', () => {
    const head = '# Accolade Application\n**Applicant** : @me\n\n## Requirements\n> - short'
    const rows = Array.from({ length: 12 }, (_, i) => `> - row ${i} of the gameplay`).join('\n')
    const text = head + '\n\n## Gameplay Requirements\n' + rows
    const parts = splitMessage(text, 200)
    expect(parts[0]).toBe(head) // though the Gameplay Requirements' heading would still fit in it
    expect(parts[1].startsWith('## Gameplay Requirements\n> - row 0')).toBe(true)
    expect(parts.length).toBeGreaterThan(2) // the rest split further
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(200)
    expect(parts.join('\n').replace(/\n+/g, '\n')).toBe(text.replace(/\n+/g, '\n'))
    // a tracker's post and a rank's application alike; one that fits stays whole
    expect(splitMessage('x'.repeat(30) + '\n## :Requirements: Gameplay Requirements\n' + 'y'.repeat(80), 100)[0]).toBe('x'.repeat(30))
    expect(splitMessage('x'.repeat(30) + '\n## Verification\n' + 'y'.repeat(80), 100)[0]).toBe('x'.repeat(30))
    expect(splitMessage(text, 2000)).toStrictEqual([text])
  })

  it('breaks an overlong line at a space, so a link in it stays whole', () => {
    const links = Array.from({ length: 30 }, (_, i) => `[${i + 1}](https://discord.com/channels/1/2/${String(i).padStart(18, '0')})`)
    const parts = splitMessage('> -# Reports: ' + links.join(' · '), 300)
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(300)
    for (const l of links) expect(parts.some((p) => p.includes(l))).toBe(true)
  })

  it('allows 4,000 with Nitro', () => {
    expect(limitOf(true)).toBe(4000)
  })
})
