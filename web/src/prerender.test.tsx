// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { renderSite } from './prerender'
import { homepage } from '../package.json'
import type { NominationDetail } from '@/types'

const template = `<html><head><meta
  name="description" content="old" /><title>Old</title></head><body><div id="root"></div></body></html>`

function nomination(over: Partial<NominationDetail>): NominationDetail {
  return {
    id: 'open-1',
    doi: '10.1000/xyz',
    metadata: {
      title: 'Power "posing" $& </script><b>',
      authors: ['Carney, D.'],
      journal: 'Psychological Science',
      publication_date: '2010-09-20',
    },
    discipline: 'Psychology',
    disciplineOther: '',
    verificationType: 'replication',
    availability: [],
    availabilityLinks: {},
    replicationWorkshop: false,
    experimentalResearch: false,
    computationalResearch: false,
    status: 'approved',
    nominatorToken: 'tok12345',
    nominatorName: 'SteadyFossil74',
    nominatorLinks: { orcid: 'https://orcid.org/0000-0000-0000-0001' },
    viewerIsNominator: false,
    lastActivityAt: '2026-12-16 15:14:32.979257+00',
    createdAt: '2026-12-11 14:10:11.848325+00',
    upvotes: 1,
    predictYes: 0,
    predictNo: 0,
    contributions: 0,
    comments: 0,
    subscribers: 0,
    userUpvoted: false,
    userPrediction: null,
    userContributed: false,
    userSubscribed: false,
    justification: 'A **widely cited** finding.',
    metadataManual: false,
    dataLocation: '',
    robustnessChecks: '',
    designDeviations: '',
    slackChannelName: 'secret-channel',
    ...over,
  }
}

const all = [nomination({}), nomination({ id: 'pending-1', status: 'pending' })]
const files = await renderSite({
  template,
  nominations: all,
  details: all,
  docs: { '/nomination-guidelines.md': '# G\n\nBe neutral.', '/code-of-conduct.md': '# C\n\nBe kind.' },
})
const detail = files['nominations/open-1.html']

describe('renderSite', () => {
  it('renders real content into each public page', () => {
    expect(files['nominations.html']).toContain(`href="${import.meta.env.BASE_URL}nominations/open-1"`)
    expect(detail).toMatch(/<strong[^>]*>widely cited</)
    expect(files['guidelines.html']).toContain('Be neutral.')
    expect(files['code-of-conduct.html']).toContain('Be kind.')
  })

  it('gives each page its own canonical and description', () => {
    expect(detail).toContain(`<link rel="canonical" href="${homepage}/nominations/open-1" />`)
    expect(detail).toContain('content="Nominated for replication: Carney, D. (2010). Psychological Science. A widely cited finding."')
    expect(files['index.html']).toContain(`<link rel="canonical" href="${homepage}/nominations" />`)
  })

  it('leaves unmoderated nominations out of pages, list and sitemap', () => {
    expect(Object.keys(files)).not.toContain('nominations/pending-1.html')
    expect(files['nominations.html']).not.toContain('pending-1')
    expect(files['sitemap.xml']).not.toContain('pending-1')
    expect(files['sitemap.xml']).toContain('/nominations/open-1</loc><lastmod>2026-12-16<')
  })

  it('never bakes in who nominated a study', () => {
    const everything = Object.values(files).join('')
    for (const secret of ['tok12345', 'SteadyFossil74', '0000-0000-0000-0001']) {
      expect(everything).not.toContain(secret)
    }
    expect(detail).not.toContain('secret-channel')
  })

  it('keeps hostile titles inert', () => {
    expect(detail).not.toContain('</script><b>')
    expect(detail).toContain('<title>Power &quot;posing&quot; $&amp; &lt;/script&gt;&lt;b&gt; | Replicate This</title>')
    const blocks = [...detail.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    expect(JSON.parse(blocks[0][1]).about.name).toBe('Power "posing" $& </script><b>')
  })

  it('keeps the fallback shell out of search results', () => {
    expect(files['404.html']).toContain('<meta name="robots" content="noindex" />')
    expect(files['404.html']).toContain('<div id="root"></div>')
  })
})
