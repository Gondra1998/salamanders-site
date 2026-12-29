// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DocketSourcePost from './DocketSourcePost.vue'
import { useArchive } from '../../stores/archive'
import { POSTS, SUMMARY, linkCards } from '../../lib/docket/posts'
import { BY } from '../../lib/docket/rules'
import { useAuth } from '../../stores/auth'
import { makeIndex, IDS, LINKS } from '../../lib/archive/testIndex'

// Only the synthetic, content-free fixture archive: nothing from the sealed one.
const RouterLink = { props: ['to'], template: '<a class="rl" :data-to="to.path + to.hash"><slot /></a>' }
const show = (href) => mount(DocketSourcePost, { props: { href }, global: { stubs: { RouterLink } } })
const ready = async () => {
  useAuth().member = { id: '111111111111111111', name: 'x' }
  await useArchive().load('t', { loadArchive: async () => ({ keys: {}, index: makeIndex() }) })
}

beforeEach(() => setActivePinia(createPinia()))

describe('DocketSourcePost', () => {
  it('shows the whole thread for a thread link, with a link to its archive page', async () => {
    await ready()
    const w = show(LINKS.toT2)
    expect(w.findAll('.dk-post-msg')).toHaveLength(2)
    expect(w.text()).toContain('example.com/wiki')
    expect(w.findAll('.rl').at(-1).attributes('data-to')).toBe(`/accolades/${IDS.A_T2}`)
    expect(w.text()).toContain('Fixture Two in the archive')
  })

  it('shows only the linked message for a message link', async () => {
    await ready()
    const w = show(LINKS.toRanks)
    expect(w.findAll('.dk-post-msg')).toHaveLength(1)
    expect(w.find('.md-h2').text()).toBe('Rank')
    expect(w.findAll('.rl').at(-1).attributes('data-to')).toBe(`/ranks/${IDS.R_TOC}#m-${IDS.R_TOC_M}`)
  })

  it('folds long lore behind Read more, and leaves short lore open', async () => {
    const long = `> — *${'Fire and ash. '.repeat(70)}*\n## Requirements\n> - Burn`
    const w = mount(DocketSourcePost, { props: { text: long }, global: { stubs: { RouterLink } } })
    const more = w.find('.dk-lore-more')
    expect(w.find('.dk-lore').classes()).toContain('shut')
    expect(w.find('.md-h2').text()).toBe('Requirements') // the rest stays out of the fold
    await more.trigger('click')
    expect(w.find('.dk-lore').classes()).not.toContain('shut')
    expect(more.text()).toBe('Show less')
    expect(more.attributes('aria-expanded')).toBe('true')
    const short = mount(DocketSourcePost, { props: { text: '> — *Brief.*\n## Requirements' }, global: { stubs: { RouterLink } } })
    expect(short.find('.dk-lore-more').exists()).toBe(false)
  })

  it('jumps from "(see below)" to the Modifier Requirements', async () => {
    const text = '## Gameplay\n> - Modifiers active (see below).\n## Modifier Requirements\n> - Migraine'
    const w = mount(DocketSourcePost, { props: { text }, attachTo: document.body, global: { stubs: { RouterLink } } })
    const heading = w.findAll('.md-h').find((x) => x.text() === 'Modifier Requirements').element
    heading.scrollIntoView = () => (heading.scrolled = true)
    window.matchMedia = () => ({ matches: true })
    const link = w.findAll('a').find((x) => x.text() === 'see below')
    await link.trigger('click')
    expect(heading.scrolled).toBe(true)
    expect(document.activeElement).toBe(heading)
    w.unmount()
  })

  it("shows the archive's original over the Docket's summary, and the summary where the archive has none", async () => {
    const fallback = '## Summary\n> - Ours'
    const both = (href) =>
      mount(DocketSourcePost, { props: { href, fallback }, global: { stubs: { RouterLink } } })
    expect(both(LINKS.toRanks).text()).toContain('Ours') // archive not loaded yet
    await ready()
    expect(both(LINKS.toRanks).find('.md-h2').text()).toBe('Rank')
    expect(both(LINKS.toRanks).text()).not.toContain('Ours')
    expect(both('').text()).toContain('Ours')
  })

  it("draws every one of the Docket's own posts without a leftover mark, and without the archive", () => {
    for (const [k, text] of Object.entries({ ...POSTS, ...SUMMARY })) {
      expect(BY[k], k).toBeTruthy()
      const w = mount(DocketSourcePost, { props: { text, self: k }, global: { stubs: { RouterLink } } })
      expect(w.text(), k).not.toMatch(/[*_{}#<[]/)
      for (const a of w.findAll('.rl')) expect(BY, k).toHaveProperty(a.attributes('data-to').split('#')[1])
    }
    const scout = mount(DocketSourcePost, { props: { text: POSTS.rkScout, self: 'rkScout' }, global: { stubs: { RouterLink } } })
    expect(scout.findAll('.rl').map((a) => a.text())).toEqual(['Battle Brother', 'Scout Sergeant'])
    // a post on the guild opens in Discord, in a new tab
    const LINK = 'https://discord.com/channels/900000000000000001/900000000000000002/900000000000000003'
    const ultrix = mount(DocketSourcePost, {
      props: { text: `## Requirements\n> See the [Hall of Champions](${LINK}).` },
      global: { stubs: { RouterLink } },
    })
    const hall = ultrix.find('a.md-ext')
    expect(hall.text()).toBe('Hall of Champions')
    expect(hall.attributes('href')).toMatch(/^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/)
    expect(hall.attributes('target')).toBe('_blank')
    expect(useArchive().status).toBe('idle')
  })

  it('links the cards a post names: once, not its own, ranks only where the member must hold them', () => {
    const at = (k) => `](https://docket/${k})`
    const t = linkCards(
      [
        '# Mors Draconis',
        '> - Hold the rank of **Battle Brother** or higher, with an officer ranked **Sergeant or higher**.',
        '> - Achieve **Irae Draconis**, then Irae Draconis again (Numquam Amicus does not count).',
        '> - [Obsidio Solituus](https://discord.com/channels/1/2/3) and {AcMorsDraconis} Peritus Legionarii',
      ].join('\n'),
      'perLegionarii',
    )
    expect(t).toContain('**[Battle Brother' + at('rkBattleBrother') + '**')
    expect(t).not.toContain(at('rkSergeant')) // the officer's rank, not the member's
    expect(t.split(at('irae'))).toHaveLength(2) // once
    expect(t).not.toContain(at('numquam'))
    expect(t).not.toContain(at('obsidio')) // already a link
    expect(t).not.toContain(at('mors')) // only in the heading
    expect(t).not.toContain(at('perLegionarii')) // its own card
    expect(linkCards('## Role & Significance\nHolds Irae Draconis.\n## Requirements\n> - Irae Draconis')).toBe(
      '## Role & Significance\nHolds Irae Draconis.\n## Requirements\n> - [Irae Draconis](https://docket/irae)',
    ) // not in the Role & Significance
    expect(linkCards('> - **Dominus:** Earn **all Dominus accolades**.')).toContain('**[all Dominus accolades](https://docket/domTotalum)**')
    // the Totalum by its name, the set then not again
    expect(linkCards('Earn Promethean Totalum or two class-specific Promethean accolades')).toBe(
      'Earn [Promethean Totalum](https://docket/proTotalum) or two class-specific Promethean accolades',
    )
  })

  it('takes no room when the post is not in the archive', async () => {
    await ready()
    expect(show(`https://discord.com/channels/${IDS.GUILD}/${IDS.EXT_CHANNEL}`).html()).not.toContain('dk-post')
  })

  it('takes no room when signed out or the archive is refused', async () => {
    expect(show(LINKS.toT2).html()).not.toContain('dk-post')
    useAuth().member = { id: '111111111111111111', name: 'x' }
    const { ArchiveAccessError } = await import('../../lib/archive/client')
    await useArchive().load('t', {
      loadArchive: async () => {
        throw new ArchiveAccessError('restricted')
      },
    })
    expect(show(LINKS.toT2).html()).not.toContain('dk-post')
  })
})
