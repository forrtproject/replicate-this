import { describe, it, expect } from 'vitest'
import { buildNotificationEmail } from './notification-email'

const study = { nominationId: 'n1', title: 'Power Posing' }

describe('buildNotificationEmail', () => {
  it('names the study, the person and what they wrote', () => {
    const e = buildNotificationEmail('watched_comment', { ...study, by: 'Ada', quote: 'Looks **solid**' })
    expect(e.subject).toBe('[Replicate This] New comment on a study you follow: Power Posing')
    for (const body of [e.text, e.html]) {
      expect(body).toContain('Ada commented:')
      expect(body).toContain('Looks solid')
      expect(body).toContain('/nominations/n1')
    }
  })

  it('says what the new status is, and why a nomination was rejected', () => {
    expect(buildNotificationEmail('watched_status', { ...study, status: 'in_progress' }).text).toContain('In progress')
    expect(buildNotificationEmail('nomination_rejected', { ...study, reason: 'Out of scope' }).text).toContain('Reason: Out of scope')
  })

  it('escapes what people type', () => {
    const { html } = buildNotificationEmail('moderation_new_comment', {
      nominationId: 'n1',
      title: '<img src=x>',
      by: '<i>Eve</i>',
      quote: '<script>x</script>',
      reason: '<b>r</b>',
      articleUrl: 'https://a.org/"onclick="x',
    })
    expect(html).not.toMatch(/<img|<i>|<script|<b>|"onclick/)
  })

  it('leaves the manage-emails link out of the shared inbox', () => {
    expect(buildNotificationEmail('upvote_milestone', { ...study, milestone: 10 }, { sharedInbox: true }).text).not.toContain('/profile')
  })
})
