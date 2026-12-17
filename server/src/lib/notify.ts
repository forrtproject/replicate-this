import { eq, inArray } from 'drizzle-orm'
import { db, schema } from '@/db'
import { sendEmail } from '@/lib/mailer'
import { loadReviewNomination, buildReviewEmail, type ReviewNomination } from '@/lib/review-email'
import { buildNotificationEmail } from '@/lib/notification-email'
import type { Email } from '@/lib/email-template'
import { resolveEmailPrefs, type EmailPrefKey, type NominationMetadata } from '@/types'

type NotificationInput = {
  userUid: string
  type: string
  data?: Record<string, unknown>
  email?: EmailExtras
}

/**
 * Details for the email only. Never stored with the notification, so hiding a
 * comment or deleting an account leaves no copy of the text behind.
 */
export interface EmailExtras {
  actorUid?: string
  quote?: string
  reason?: string
  articleUrl?: string
}

/**
 * Which email category each notification type belongs to. Types not listed here
 * are in-app only.
 */
const TYPE_CATEGORY: Record<string, EmailPrefKey> = {
  // Things happening to your own nominations.
  nomination_approved: 'my_nominations',
  nomination_rejected: 'my_nominations',
  nomination_completed: 'my_nominations',
  nomination_published: 'my_nominations',
  nomination_admin_edited: 'my_nominations',
  // People engaging with you.
  new_contribution: 'contributions',
  new_inquiry: 'contributions',
  team_member_joined: 'contributions',
  // Studies you subscribed to.
  watched_comment: 'watched',
  watched_update: 'watched',
  watched_contribution: 'watched',
  watched_status: 'watched',
  // Maintainer queue events.
  new_nomination: 'admin',
  nomination_edited: 'admin',
  completion_requested: 'admin',
  upvote_milestone: 'admin',
}

export async function notify(notifications: NotificationInput[]): Promise<void> {
  if (notifications.length === 0) return
  await db.insert(schema.notifications).values(
    notifications.map((n) => ({ userUid: n.userUid, type: n.type, data: n.data ?? {} })),
  )
  inBackground(() => emailOptedInRecipients(notifications))
}

/** Sends after the response: each email can take a second, and none may fail the request. */
export function inBackground(send: () => Promise<unknown>): void {
  send().catch((err) => console.error('[email] dispatch failed', err))
}

/** The email for one event, with the study's title and the person's name looked up. */
export async function composeEmail(
  n: Omit<NotificationInput, 'userUid'>,
  opts: { sharedInbox?: boolean } = {},
): Promise<Email> {
  const nominationId = typeof n.data?.nominationId === 'string' ? n.data.nominationId : null
  const [study] = nominationId
    ? await db
        .select({ metadata: schema.nominations.metadata, doi: schema.nominations.doi })
        .from(schema.nominations)
        .where(eq(schema.nominations.id, nominationId))
    : []
  const [actor] = n.email?.actorUid
    ? await db
        .select({ name: schema.user.name })
        .from(schema.user)
        .where(eq(schema.user.id, n.email.actorUid))
    : []
  return buildNotificationEmail(
    n.type,
    {
      nominationId,
      title: (study?.metadata as NominationMetadata | undefined)?.title || study?.doi || null,
      by: actor?.name,
      quote: n.email?.quote,
      articleUrl: n.email?.articleUrl,
      reason: n.email?.reason ?? (typeof n.data?.reason === 'string' ? n.data.reason : undefined),
      status: typeof n.data?.status === 'string' ? n.data.status : undefined,
      milestone: typeof n.data?.milestone === 'number' ? n.data.milestone : undefined,
    },
    opts,
  )
}

/** Emails each recipient who has an address and hasn't opted out of the category. */
async function emailOptedInRecipients(notifications: NotificationInput[]): Promise<void> {
  const emailable = notifications.filter((n) => TYPE_CATEGORY[n.type])
  if (emailable.length === 0) return

  const uids = [...new Set(emailable.map((n) => n.userUid))]
  const users = await db
    .select({
      id: schema.user.id,
      notificationEmail: schema.user.notificationEmail,
      emailPrefs: schema.user.emailPrefs,
      deleted: schema.user.deleted,
    })
    .from(schema.user)
    .where(inArray(schema.user.id, uids))
  const byUid = new Map(users.map((u) => [u.id, u]))

  // Nomination-review emails carry the full study details plus per-recipient
  // approve/reject buttons; load the nomination once per batch.
  const reviewCache = new Map<string, ReviewNomination | null>()
  // One call always carries a single event, so recipients of a type share one email.
  const composed = new Map<string, Email>()

  for (const n of emailable) {
    const u = byUid.get(n.userUid)
    if (!u || u.deleted || !u.notificationEmail) continue
    const prefs = resolveEmailPrefs(u.emailPrefs)
    if (!prefs[TYPE_CATEGORY[n.type]]) continue

    if (n.type === 'new_nomination' || n.type === 'nomination_edited') {
      const id = String(n.data?.nominationId ?? '')
      if (id && !reviewCache.has(id)) reviewCache.set(id, await loadReviewNomination(id))
      const nomination = id ? reviewCache.get(id) : null
      if (nomination) {
        const email = buildReviewEmail(nomination, u.id, {
          edited: n.type === 'nomination_edited',
        })
        await sendEmail({ to: u.notificationEmail, ...email })
        continue
      }
      // Nomination unexpectedly missing — fall through to the generic email.
    }

    const email = composed.get(n.type) ?? (await composeEmail(n))
    composed.set(n.type, email)
    await sendEmail({ to: u.notificationEmail, ...email })
  }
}

/** Fan a notification out to every maintainer. */
export async function notifyMaintainers(
  type: string,
  data: Record<string, unknown>,
  email?: EmailExtras,
): Promise<void> {
  const admins = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.role, 'maintainer'))
  await notify(admins.map((a) => ({ userUid: a.id, type, data, email })))
}

/**
 * Fan a notification out to everyone subscribed ("watching") a nomination,
 * except the user who triggered the activity.
 */
export async function notifySubscribers(
  nominationId: string,
  type: string,
  data: Record<string, unknown>,
  // Who not to tell: the person who caused the event, and anyone who already
  // got a direct notification about it (e.g. the nominator, who follows their
  // own nominations).
  exclude?: string | null | (string | null | undefined)[],
  email?: EmailExtras,
): Promise<void> {
  const skip = new Set((Array.isArray(exclude) ? exclude : [exclude]).filter(Boolean))
  const subs = await db
    .select({ userUid: schema.subscriptions.userUid })
    .from(schema.subscriptions)
    .where(eq(schema.subscriptions.nominationId, nominationId))
  await notify(
    subs
      .filter((s) => !skip.has(s.userUid))
      .map((s) => ({ userUid: s.userUid, type, data: { nominationId, ...data }, email })),
  )
}
