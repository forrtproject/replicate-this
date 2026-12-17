import { config } from '@/lib/env'
import { escapeHtml, renderEmail, type Email } from '@/lib/email-template'
import { excerpt } from '@/lib/excerpt'

/** What an email can say about an event, beyond its type. */
export interface EmailContext {
  nominationId: string | null
  /** The study's title. */
  title: string | null
  /** Who did it: their display name. */
  by?: string | null
  /** What they wrote. */
  quote?: string
  reason?: string
  status?: string
  milestone?: number
  articleUrl?: string
}

const STATUS_TEXT: Record<string, string> = {
  pending: 'Pending review. A maintainer still has to check it.',
  approved: 'Looking for contributors. Anyone can join the team.',
  in_progress: 'In progress. A team is working on it.',
  completed: 'Completed. The team has posted the result.',
  published: 'Published. The result has appeared as a journal article.',
}

interface Copy {
  heading: string
  intro: string
  button?: string
  /** Page the button opens, when it isn't the study's own. */
  path?: string
  /** Maintainers read the whole text, to moderate it. */
  fullQuote?: boolean
}

function copyFor(type: string, c: EmailContext): Copy {
  const who = c.by ?? 'A researcher'
  switch (type) {
    case 'nomination_approved':
      return { heading: 'Your nomination was approved', intro: 'A maintainer checked it, and it is now listed as looking for contributors.' }
    case 'nomination_rejected':
      return { heading: 'Your nomination was rejected', intro: 'A maintainer decided not to list this study.' }
    case 'nomination_completed':
      return { heading: 'A study you nominated was marked completed', intro: 'The team has finished its work and posted the result.', button: 'See the result' }
    case 'nomination_published':
      return { heading: 'A study you nominated was published', intro: 'The result has appeared as a journal article.', button: 'See the result' }
    case 'nomination_admin_edited':
      return { heading: 'A maintainer edited your nomination', intro: 'Have a look at the changes. It goes through review again before it is listed as approved.' }
    case 'new_contribution':
      return { heading: 'Someone is contributing to your nomination', intro: `${who} joined the team for the study you nominated.` }
    case 'new_inquiry':
      return { heading: 'You received a new message', intro: `${who} sent a message to the study’s team.`, fullQuote: true }
    case 'team_member_joined':
      return { heading: 'Someone joined a study team you’re on', intro: `${who} is now on the team.` }
    case 'watched_comment':
      return { heading: 'New comment on a study you follow', intro: `${who} commented:`, button: 'Read the discussion' }
    case 'watched_update':
      return { heading: 'New progress update on a study you follow', intro: `${who} posted an update:`, button: 'See all updates' }
    case 'watched_contribution':
      return { heading: 'New contributor on a study you follow', intro: `${who} joined the team.` }
    case 'watched_status':
      return { heading: 'Status change on a study you follow', intro: `New status: ${STATUS_TEXT[c.status ?? ''] ?? 'updated.'}` }
    case 'completion_requested':
      return { heading: 'Completion approval requested', intro: `${who} posted the finished article. Check it, then mark the study as completed.`, button: 'Review the study', fullQuote: true }
    case 'upvote_milestone':
      return { heading: c.milestone ? `A nomination reached ${c.milestone} upvotes` : 'A nomination reached an upvote milestone', intro: 'Interest in this study is growing.' }
    case 'moderation_new_comment':
      return { heading: 'New comment posted on a nomination', intro: `${who} commented:`, button: 'Moderate comments', path: '/admin/comments', fullQuote: true }
    case 'moderation_comment_flagged':
      return { heading: 'A comment was flagged for review', intro: `${who} flagged this comment:`, button: 'Moderate comments', path: '/admin/comments', fullQuote: true }
    case 'moderation_new_inquiry':
      return { heading: 'New message posted on a nomination', intro: `${who} sent a message to the study’s team:`, fullQuote: true }
    default:
      return { heading: 'New activity on Replicate This', intro: 'Something changed on a study you are involved in.' }
  }
}

const p = (html: string) =>
  `<p style="margin:0 0 12px;color:#1f241c;font-size:14px;line-height:1.5;">${html}</p>`

export function buildNotificationEmail(
  type: string,
  c: EmailContext,
  opts: { sharedInbox?: boolean } = {},
): Email {
  const copy = copyFor(type, c)
  const study = c.nominationId ? `${config.webAppUrl}/nominations/${c.nominationId}` : null
  const quote = c.quote?.trim() && (copy.fullQuote ? c.quote.trim() : excerpt(c.quote, 600))

  const html = [
    c.title && `<p style="margin:0 0 12px;color:#1f241c;font-size:16px;font-weight:600;line-height:1.4;">${escapeHtml(c.title)}</p>`,
    p(escapeHtml(copy.intro)),
    quote &&
      `<blockquote style="margin:0 0 12px;padding:10px 14px;border-left:3px solid #1a7f4e;background:#f6f7f4;color:#1f241c;font-size:14px;line-height:1.5;">${escapeHtml(quote).replaceAll('\n', '<br>')}</blockquote>`,
    c.reason && p(`<strong>Reason:</strong> ${escapeHtml(c.reason).replaceAll('\n', '<br>')}`),
    c.articleUrl &&
      p(`<strong>Article:</strong> <a href="${escapeHtml(c.articleUrl)}" style="color:#1a7f4e;">${escapeHtml(c.articleUrl)}</a>`),
  ]
  const text = [
    c.title && `Study: ${c.title}`,
    copy.intro,
    quote && quote.split('\n').map((l) => `> ${l}`).join('\n'),
    c.reason && `Reason: ${c.reason}`,
    c.articleUrl && `Article: ${c.articleUrl}`,
  ]
  const title = c.title && excerpt(c.title, 100)
  return renderEmail({
    subject: `[Replicate This] ${copy.heading}${title ? `: ${title}` : ''}`,
    heading: copy.heading,
    html: html.filter(Boolean).join('\n    '),
    text: text.filter(Boolean).join('\n\n'),
    buttons: [
      {
        label: copy.button ?? (study ? 'View the study' : 'Open Replicate This'),
        href: copy.path ? `${config.webAppUrl}${copy.path}` : (study ?? config.webAppUrl),
      },
    ],
    manageLink: !opts.sharedInbox,
  })
}
