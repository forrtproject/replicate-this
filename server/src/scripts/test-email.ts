/**
 * Sends test emails with the configured provider.
 *
 *   npm run email:test -- you@example.org         one short message
 *   npm run email:test -- you@example.org --all   every template, with sample content
 */
import { config } from '@/lib/env'
import type { Email } from '@/lib/email-template'
import { sendEmail } from '@/lib/mailer'
import { buildNotificationEmail, type EmailContext } from '@/lib/notification-email'
import { buildReviewEmail, type ReviewNomination } from '@/lib/review-email'

// Matches no real study, so the sample buttons cannot change anything.
const SAMPLE_ID = '00000000-0000-4000-8000-000000000000'
const title = 'Sample study: Does coffee improve recall?'
const by = 'Sample Researcher'
const comment = 'The original sample was small, so a larger one would help.\n\nHas anyone contacted the authors?'

const nomination: ReviewNomination = {
  id: SAMPLE_ID,
  doi: '10.1000/sample',
  metadata: { title, authors: ['Doe, Jane', 'Roe, Richard'], journal: 'Journal of Samples', publication_date: '2019' },
  discipline: 'Psychology',
  disciplineOther: '',
  verificationType: 'both',
  availability: ['open_data', 'open_code'],
  availabilityLinks: { open_data: ['https://example.org/data-1', 'https://example.org/data-2'] },
  justification: 'Widely cited, but based on a single study with 24 participants.',
  dataLocation: 'https://example.org/project',
  robustnessChecks: '',
  designDeviations: '',
  status: 'pending',
  createdAt: new Date(),
  nominatorUid: 'sample-user',
  nominatorName: by,
}

const USER_EMAILS: [type: string, context: Partial<EmailContext>][] = [
  ['nomination_approved', {}],
  ['nomination_rejected', { reason: 'This paper has already been nominated under another DOI.' }],
  ['nomination_completed', {}],
  ['nomination_published', {}],
  ['nomination_admin_edited', {}],
  ['new_contribution', { by, quote: 'I run a memory lab and can recruit 200 participants.' }],
  ['new_inquiry', { by, quote: 'Could you share the original stimuli?' }],
  ['team_member_joined', { by, quote: 'I can help with the analysis.' }],
  ['watched_comment', { by, quote: comment }],
  ['watched_update', { by, quote: 'Preregistration is done. Data collection starts in March.' }],
  ['watched_contribution', { by, quote: 'I can help with the analysis.' }],
  ['watched_status', { status: 'in_progress' }],
  ['completion_requested', { by, quote: 'The effect did not replicate.', articleUrl: 'https://example.org/article' }],
  ['upvote_milestone', { milestone: 10 }],
]
const INBOX_EMAILS: typeof USER_EMAILS = [
  ['upvote_milestone', { milestone: 10 }],
  ['moderation_new_comment', { by, quote: comment }],
  ['moderation_comment_flagged', { by, quote: 'Only a fool would believe this paper.', reason: 'Personal attack' }],
  ['moderation_new_inquiry', { by, quote: 'Could you share the original stimuli?' }],
]

function sampleEmails(): Email[] {
  const build = (sharedInbox: boolean) => ([type, context]: (typeof USER_EMAILS)[number]) =>
    buildNotificationEmail(type, { nominationId: SAMPLE_ID, title, ...context }, { sharedInbox })
  return [
    buildReviewEmail(nomination, 'sample-admin', { edited: false }),
    buildReviewEmail(nomination, 'sample-admin', { edited: true }),
    buildReviewEmail(nomination, null, { edited: false }),
    buildReviewEmail(nomination, null, { edited: true }),
    ...USER_EMAILS.map(build(false)),
    ...INBOX_EMAILS.map(build(true)),
  ]
}

const args = process.argv.slice(2)
const all = args.includes('--all')
const to = args.find((a) => !a.startsWith('--')) ?? config.adminEmail
const emails: (Omit<Email, 'html'> & { html?: string })[] = all
  ? sampleEmails().map((e, i, list) => ({ ...e, subject: `(Test ${i + 1}/${list.length}) ${e.subject}` }))
  : [{ subject: '[Replicate This] Test email', text: 'Email is set up correctly.' }]

let sent = 0
for (const email of emails) {
  if (!(await sendEmail({ to, ...email }))) break
  sent++
}
console.log(
  sent === emails.length
    ? `Sent ${sent} to ${to}.`
    : `Stopped after ${sent} of ${emails.length}: no provider is configured, or it failed (see above).`,
)
process.exit(sent === emails.length ? 0 : 1)
