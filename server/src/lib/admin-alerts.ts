import { and, eq, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import { config } from '@/lib/env'
import { composeEmail, inBackground, notifyMaintainers, type EmailExtras } from '@/lib/notify'
import { sendEmail } from '@/lib/mailer'
import { buildReviewEmail, loadReviewNomination } from '@/lib/review-email'
import { resolveEmailPrefs } from '@/types'

/**
 * Notify admins (maintainers) of a noteworthy event: an in-app notification for
 * every maintainer plus a single email to the shared team inbox (ADMIN_EMAIL).
 * Best-effort — never throws, so it can't break the triggering request.
 */
export async function alertAdmins(event: {
  type: string
  data: Record<string, unknown>
  email?: EmailExtras
}): Promise<void> {
  try {
    await notifyMaintainers(event.type, event.data, event.email)
    inBackground(async () =>
      sendEmail({ to: config.adminEmail, ...(await composeEmail(event, { sharedInbox: true })) }),
    )
  } catch (err) {
    console.error('[alertAdmins] failed', err)
  }
}

/**
 * Tells maintainers, and the shared inbox, that a nomination is waiting to be
 * approved or rejected. Best-effort: the nomination is already saved.
 */
export async function alertReviewNeeded(
  type: 'new_nomination' | 'nomination_edited',
  nomination: { id: string; doi: string | null },
): Promise<void> {
  try {
    await notifyMaintainers(type, { nominationId: nomination.id, doi: nomination.doi })
    inBackground(async () => {
      if (await inboxIsAMaintainer()) return
      const details = await loadReviewNomination(nomination.id)
      if (!details) return
      const email = buildReviewEmail(details, null, { edited: type === 'nomination_edited' })
      await sendEmail({ to: config.adminEmail, ...email })
    })
  } catch (err) {
    console.error('[alertReviewNeeded] failed', err)
  }
}

/** True when a maintainer already gets review emails at the shared address. */
async function inboxIsAMaintainer(): Promise<boolean> {
  const rows = await db
    .select({ emailPrefs: schema.user.emailPrefs })
    .from(schema.user)
    .where(
      and(
        eq(schema.user.role, 'maintainer'),
        eq(schema.user.deleted, false),
        sql`lower(${schema.user.notificationEmail}) = lower(${config.adminEmail})`,
      ),
    )
  return rows.some((r) => resolveEmailPrefs(r.emailPrefs).admin)
}

/** Upvote counts that trigger an admin alert when first reached. */
export const UPVOTE_MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const

/** The highest milestone reached at `count`, or 0. */
export function milestoneFor(count: number): number {
  let hit = 0
  for (const m of UPVOTE_MILESTONES) if (count >= m) hit = m
  return hit
}
