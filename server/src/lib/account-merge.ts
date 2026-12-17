import { createHash, randomBytes } from 'node:crypto'
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import { config } from '@/lib/env'
import { deterministicEmail } from '@/lib/crypto'
import { bareOrcid } from '@/lib/orcid'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

const orcidEmail = (orcid: string) => deterministicEmail(orcid, config.emailPepper)

/** Tables where a user has at most one row per item, with the columns that identify the item. */
const ONE_PER_USER = [
  ['votes', 'user_uid', ['nomination_id']],
  ['predictions', 'user_uid', ['nomination_id']],
  ['contributions', 'contributor_uid', ['nomination_id']],
  ['subscriptions', 'user_uid', ['nomination_id']],
  ['comment_likes', 'user_uid', ['comment_id']],
  ['comment_flags', 'user_uid', ['comment_id']],
  ['team_email_shares', 'sharer_uid', ['nomination_id', 'recipient_uid']],
  ['team_email_shares', 'recipient_uid', ['nomination_id', 'sharer_uid']],
] as const

const MANY_PER_USER = [
  ['nominations', 'nominator_uid'],
  ['comments', 'author_uid'],
  ['nomination_updates', 'author_uid'],
  ['inquiries', 'sender_uid'],
  ['notifications', 'user_uid'],
  ['moderation_logs', 'admin_uid'],
  ['account', 'user_id'],
  ['session', 'user_id'],
] as const

async function moveRows(tx: Tx, from: string, into: string): Promise<void> {
  await tx
    .delete(schema.notifications)
    .where(and(eq(schema.notifications.userUid, from), eq(schema.notifications.type, 'welcome')))

  for (const [table, userCol, itemCols] of ONE_PER_USER) {
    const t = sql.identifier(table)
    const u = sql.identifier(userCol)
    const sameItem = sql.join(
      itemCols.map((c) => sql`kept.${sql.identifier(c)} = moving.${sql.identifier(c)}`),
      sql` and `,
    )
    // Where both accounts have a row, the surviving account's wins.
    await tx.execute(sql`
      delete from ${t} moving where moving.${u} = ${from}
        and exists (select 1 from ${t} kept where kept.${u} = ${into} and ${sameItem})`)
    await tx.execute(sql`update ${t} set ${u} = ${into} where ${u} = ${from}`)
  }
  for (const [table, userCol] of MANY_PER_USER) {
    const u = sql.identifier(userCol)
    await tx.execute(sql`update ${sql.identifier(table)} set ${u} = ${into} where ${u} = ${from}`)
  }

  // Two accounts on one study can leave a person teamed up with themselves.
  await tx.execute(sql`delete from team_email_shares where sharer_uid = recipient_uid`)
  await tx.execute(sql`
    delete from contributions c using nominations n
    where n.id = c.nomination_id and c.contributor_uid = ${into} and n.nominator_uid = ${into}`)
}

/**
 * Combines two accounts of one person into the older one and returns its id.
 * Callers must have proof that both belong to the same person.
 */
export async function mergeAccounts(a: string, b: string): Promise<string> {
  if (a === b) return a
  return db.transaction(async (tx) => {
    const users = await tx
      .select()
      .from(schema.user)
      .where(and(inArray(schema.user.id, [a, b]), eq(schema.user.deleted, false)))
      .orderBy(asc(schema.user.createdAt), asc(schema.user.id))
      .for('update')
    if (users.length !== 2) throw new Error('Both accounts must exist to be merged.')
    const [into, from] = users

    await moveRows(tx, from.id, into.id)

    const accounts = await tx
      .select({ providerId: schema.account.providerId, accountId: schema.account.accountId })
      .from(schema.account)
      .where(eq(schema.account.userId, into.id))
    const orcidEmails = accounts
      .filter((x) => x.providerId === 'orcid')
      .map((x) => orcidEmail(bareOrcid(x.accountId) ?? x.accountId))

    await tx.delete(schema.user).where(eq(schema.user.id, from.id))
    await tx
      .update(schema.user)
      .set({
        // An iD-derived login email matches no other provider; keep the one that does.
        email: orcidEmails.includes(into.email) ? from.email : into.email,
        image: into.image ?? from.image,
        links: { ...(from.links as object), ...(into.links as object) },
        notificationEmail: into.notificationEmail || from.notificationEmail,
        role: from.role === 'maintainer' ? from.role : into.role,
        onboarded: into.onboarded || from.onboarded,
        updatedAt: new Date(),
      })
      .where(eq(schema.user.id, into.id))
    return into.id
  })
}

/**
 * Called once ORCID has confirmed the iD, before Better Auth looks the user up.
 * Combines any accounts sharing the iD or one of its verified emails, and
 * returns the dummy login email the sign-in should resolve to.
 */
export async function reconcileOrcidLogin(orcid: string, emails: string[]): Promise<string> {
  const candidates = emails.map((e) => deterministicEmail(e, config.emailPepper))
  const preferred = candidates[0] ?? orcidEmail(orcid)

  const owners = await db
    .select({ id: schema.account.userId })
    .from(schema.account)
    .where(
      and(
        eq(schema.account.providerId, 'orcid'),
        inArray(schema.account.accountId, [orcid, `https://orcid.org/${orcid}`]),
      ),
    )
  const matches = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(
      and(
        inArray(schema.user.email, [...candidates, orcidEmail(orcid)]),
        eq(schema.user.deleted, false),
      ),
    )
  const ids = [...new Set([...owners, ...matches].map((r) => r.id))]
  if (ids.length === 0) return preferred

  let survivor = ids[0]
  for (const id of ids.slice(1)) survivor = await mergeAccounts(survivor, id)

  // Lets a later Google or GitHub sign-in with the same address find this account.
  await db
    .update(schema.user)
    .set({ email: preferred })
    .where(and(eq(schema.user.id, survivor), eq(schema.user.email, orcidEmail(orcid))))
  const [row] = await db
    .select({ email: schema.user.email })
    .from(schema.user)
    .where(eq(schema.user.id, survivor))
  return row.email
}

const TICKET_TTL_MS = 10 * 60_000
const ticketKey = (ticket: string) =>
  `connect:${createHash('sha256').update(ticket).digest('hex')}`

/** Single-use proof of being signed in as `userId`, redeemed after signing in another way. */
export async function issueConnectTicket(userId: string): Promise<string> {
  const ticket = randomBytes(32).toString('base64url')
  await db.insert(schema.verification).values({
    id: randomBytes(16).toString('hex'),
    identifier: ticketKey(ticket),
    value: userId,
    expiresAt: new Date(Date.now() + TICKET_TTL_MS),
  })
  return ticket
}

/** The user the ticket was issued to, or null if it is unknown, used or expired. */
export async function redeemConnectTicket(ticket: string): Promise<string | null> {
  const [row] = await db
    .delete(schema.verification)
    .where(
      and(
        eq(schema.verification.identifier, ticketKey(ticket)),
        gt(schema.verification.expiresAt, new Date()),
      ),
    )
    .returning({ userId: schema.verification.value })
  return row?.userId ?? null
}
