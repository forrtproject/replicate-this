import { describe, it, expect } from 'vitest'
import { buildReviewEmail, type ReviewNomination } from './review-email'

const nomination: ReviewNomination = {
  id: 'e94b5a89-a763-4ac7-b570-6bf2adefb25b',
  doi: '10.1/x',
  metadata: { title: 'A <b>bold</b> claim', authors: [], journal: '', publication_date: '' },
  discipline: 'Physics',
  disciplineOther: '',
  verificationType: 'both',
  availability: [],
  availabilityLinks: {},
  justification: 'Worth a second look.',
  dataLocation: '',
  robustnessChecks: '',
  designDeviations: '',
  status: 'pending',
  createdAt: new Date(0),
  nominatorUid: null,
  nominatorName: null,
}

describe('buildReviewEmail', () => {
  it('gives a maintainer personal approve and reject links', () => {
    const { text, html } = buildReviewEmail(nomination, 'admin-1', { edited: false })
    for (const body of [text, html]) {
      expect(body).toContain('/api/email-actions/review/')
      expect(body).toContain('?action=reject')
    }
  })

  it('never puts a one-click link in the shared inbox', () => {
    const { text, html } = buildReviewEmail(nomination, null, { edited: false })
    for (const body of [text, html]) {
      expect(body).not.toContain('/api/email-actions/')
      expect(body).toContain(`/nominations/${nomination.id}`)
    }
  })

  it('escapes the nominator’s text', () => {
    expect(buildReviewEmail(nomination, null, { edited: false }).html).not.toContain('<b>bold</b>')
  })
})
