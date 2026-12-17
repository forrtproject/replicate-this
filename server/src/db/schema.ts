import { sql } from 'drizzle-orm'
import {
  pgTable,
  text,
  boolean,
  timestamp,
  jsonb,
  uuid,
  integer,
  primaryKey,
  uniqueIndex,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'

/* ------------------------------------------------------------------ *
 * Better Auth core tables
 *
 * These match Better Auth's expected schema. The zero-PII hook (see
 * src/auth.ts) overwrites name/email/image before any row is written,
 * so `name` is a random pseudonym (never the provider profile name) and
 * `email` is a deterministic dummy. `role` is an additional field we use
 * for admins.
 * ------------------------------------------------------------------ */

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    // Auto-generated pseudonym (e.g. "BrightQuasar42"), editable by the user.
    // Unique (case-insensitive) among non-deleted users; deleted rows all
    // share the name "Deleted account".
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    image: text('image'),
    role: text('role').notNull().default('user'), // 'user' | 'maintainer'
    // Soft-delete tombstone: login severed, PII cleared, but the row stays so the
    // user's nominations/votes/contributions/messages remain as "Deleted account".
    deleted: boolean('deleted').notNull().default(false),
    // Optional, user-chosen public contact links (orcid, github, twitter, …).
    // Opt-in only — never populated from the provider.
    links: jsonb('links').notNull().default({}),
    // Address for email notifications. Seeded from the provider at sign-up
    // (blank for ORCID users with no public verified email) and editable in the profile — never
    // the login email, which stays a pseudonymous dummy.
    notificationEmail: text('notification_email').notNull().default(''),
    // Which notification categories to email (EMAIL_PREF_KEYS → boolean). All on
    // for a new account; `{}` means never configured and is also read as all-on.
    emailPrefs: jsonb('email_prefs').notNull().default({}),
    // False until the user finishes (or skips) the post-signup walkthrough. Drives
    // the one-time redirect to /welcome after a first sign-in.
    onboarded: boolean('onboarded').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('user_name_lower_idx')
      .on(sql`lower(${t.name})`)
      .where(sql`${t.deleted} = false`),
  ],
)

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

/* ------------------------------------------------------------------ *
 * Application tables (revised architecture, 2026-06-21)
 *
 * - "claims" -> "contributions", auto-accepted (no handshake)
 * - voting split: `votes` (upvote = "want replicated") +
 *   `predictions` (yes/no = "will it replicate", shown as distribution)
 * - collaboration hub deferred (no working_groups / hub_* tables)
 * - status adds terminal 'completed' / 'published'
 * ------------------------------------------------------------------ */

// pending -> approved -> in_progress -> completed -> published
// rejected: admin override any time before in_progress
export const NOMINATION_STATUSES = [
  'pending',
  'approved',
  'in_progress',
  'completed',
  'published',
  'rejected',
] as const

export const nominations = pgTable('nominations', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Normalised DOI. Null for papers that have none — their reference is then
  // entered by hand (metadataManual) and may carry a `url`. Postgres unique
  // constraints ignore nulls, so any number of DOI-less nominations can coexist.
  doi: text('doi').unique(),
  // Cached Crossref (or manually entered) reference: title, authors, journal, publication_date (+ url).
  metadata: jsonb('metadata').notNull().default({}),
  // true when the submitter entered the reference by hand (Crossref/doi.org failed).
  metadataManual: boolean('metadata_manual').notNull().default(false),
  discipline: text('discipline').notNull(),
  // Free-text field when discipline is 'Other' ("please specify"); '' otherwise.
  disciplineOther: text('discipline_other').notNull().default(''),
  // Whether the study needs a replication (new data, same method), a
  // reproduction (re-analyse original data), or the nominator is unsure/both.
  verificationType: text('verification_type').notNull().default('replication'),
  // What the nominator says is openly available: data, code, materials, etc.
  // Array of keys from AVAILABILITY_KEYS.
  availability: jsonb('availability').notNull().default([]),
  // Optional URLs per availability item, e.g. { open_data: ["https://osf.io/…"] }.
  availabilityLinks: jsonb('availability_links').notNull().default({}),
  justification: text('justification').notNull(),
  // Shown as "Other resources": free text or links beyond availability_links.
  dataLocation: text('data_location').notNull().default(''),
  // Suggested alternative specifications / robustness checks.
  robustnessChecks: text('robustness_checks').notNull().default(''),
  // For replications: how the new design should differ from the original.
  designDeviations: text('design_deviations').notNull().default(''),
  // Nominator-set tag: the paper suits a Replication Workshop event (one-day
  // team reproduction hackathons run by the Institute for Replication). The
  // physical column is still `replication_games` — only the code name changed.
  replicationWorkshop: boolean('replication_games').notNull().default(false),
  // Nominator-set flag: the study is experimental research. Gates the
  // "Rx — Experimental Research" (ReScience X) target-journal tag.
  experimentalResearch: boolean('experimental_research').notNull().default(false),
  // Nominator-set flag: the study is computational research (simulations,
  // models). Gates the ReScience C target-journal tag.
  computationalResearch: boolean('computational_research').notNull().default(false),
  // Locked Slack channel for the replication team, created on approval when
  // the Slack integration is configured. Empty = no channel.
  slackChannelId: text('slack_channel_id').notNull().default(''),
  slackChannelName: text('slack_channel_name').notNull().default(''),
  nominatorUid: text('nominator_uid').references(() => user.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('pending'),
  // Highest upvote milestone already alerted to admins (avoids re-notifying).
  lastMilestone: integer('last_milestone').notNull().default(0),
  lastActivityAt: timestamp('last_activity_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

// Upvote-only "I want to see this replicated". Presence of a row = an upvote.
export const votes = pgTable(
  'votes',
  {
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => nominations.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nominationId, t.userUid] })],
)

// "Will it replicate?" yes/no prediction, displayed as a distribution.
export const predictions = pgTable(
  'predictions',
  {
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => nominations.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    willReplicate: boolean('will_replicate').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nominationId, t.userUid] })],
)

// Auto-accepted intent to replicate. One per user per nomination.
export const contributions = pgTable(
  'contributions',
  {
    id: uuid('id').notNull().defaultRandom().unique(),
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => nominations.id, { onDelete: 'cascade' }),
    contributorUid: text('contributor_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Optional pitch: expertise, lab, timeline.
    message: text('message').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nominationId, t.contributorUid] })],
)

// Public discussion on a nomination. Author references user(id); we soft-delete
// users, so a deleted author's comments remain, shown as "Deleted account".
export const comments = pgTable('comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  nominationId: uuid('nomination_id')
    .notNull()
    .references(() => nominations.id, { onDelete: 'cascade' }),
  // Reddit-style threading: null = top-level, otherwise a reply to that comment.
  parentId: uuid('parent_id').references((): AnyPgColumn => comments.id, {
    onDelete: 'cascade',
  }),
  authorUid: text('author_uid')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  // Hidden by a maintainer (off-topic/CoC). Kept for audit, not shown publicly.
  hidden: boolean('hidden').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// "Like" on a comment. Presence of a row = a like; toggled on/off.
export const commentLikes = pgTable(
  'comment_likes',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userUid] })],
)

// A user's report that a comment breaks the Code of Conduct. One per user per
// comment; maintainers see open flags in the comment moderation queue. Hiding
// or restoring the comment resolves its flags.
export const commentFlags = pgTable(
  'comment_flags',
  {
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull().default(''),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userUid] })],
)

// GitHub-style "watch": subscribers get in-app notifications for activity on
// the nomination (comments, progress updates, status changes, new contributors).
export const subscriptions = pgTable(
  'subscriptions',
  {
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => nominations.id, { onDelete: 'cascade' }),
    userUid: text('user_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nominationId, t.userUid] })],
)

// Opt-in email sharing between teammates on a nomination. A row means `sharer`
// has revealed their notification email to `recipient` on this nomination.
// Directional and per-recipient: sharing with the whole current team inserts one
// row per teammate, and a later joiner gets no access until explicitly shared with.
export const teamEmailShares = pgTable(
  'team_email_shares',
  {
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => nominations.id, { onDelete: 'cascade' }),
    sharerUid: text('sharer_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recipientUid: text('recipient_uid')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.nominationId, t.sharerUid, t.recipientUid] })],
)

// Progress updates posted by the replication team (nominator, contributors,
// maintainers). Posting is optional. An update carrying an article link is a
// completion request: a maintainer must approve before the status flips to
// 'completed'.
export const nominationUpdates = pgTable('nomination_updates', {
  id: uuid('id').primaryKey().defaultRandom(),
  nominationId: uuid('nomination_id')
    .notNull()
    .references(() => nominations.id, { onDelete: 'cascade' }),
  authorUid: text('author_uid')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  // Link to the resulting research article/preprint; required to mark completed.
  articleUrl: text('article_url').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const inquiries = pgTable('inquiries', {
  id: uuid('id').primaryKey().defaultRandom(),
  nominationId: uuid('nomination_id')
    .notNull()
    .references(() => nominations.id, { onDelete: 'cascade' }),
  senderUid: text('sender_uid')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  deliveryStatus: text('delivery_status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  readAt: timestamp('read_at', { withTimezone: true }),
})

export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userUid: text('user_uid')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  data: jsonb('data').notNull().default({}),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const moderationLogs = pgTable('moderation_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  adminUid: text('admin_uid')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  nominationId: uuid('nomination_id').references(() => nominations.id, {
    onDelete: 'set null',
  }),
  action: text('action').notNull(),
  reason: text('reason'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})
