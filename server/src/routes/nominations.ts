import { Hono } from 'hono'
import { and, eq, ne, desc, sql } from 'drizzle-orm'
import { db, schema } from '@/db'
import {
  DISCIPLINES,
  VERIFICATION_TYPES,
  AVAILABILITY_KEYS,
  type NominationMetadata,
} from '@/types'
import { fetchDoiMetadata, normalizeDoi, DoiLookupError } from '@/lib/crossref'
import { notify, notifyMaintainers } from '@/lib/notify'
import {
  listPublicNominations,
  getNominationDetail,
  PUBLIC_STATUSES,
} from '@/db/queries'
import { requireUser, HttpError, type AppEnv } from '@/middleware/auth'

export const nominationsRouter = new Hono<AppEnv>()

// Public registry list.
nominationsRouter.get('/', async (c) => {
  const viewer = c.get('user')?.id ?? null
  return c.json({ nominations: await listPublicNominations(viewer) })
})

// Current user's own nominations (any status). Must precede '/:id'.
nominationsRouter.get('/mine', async (c) => {
  const user = requireUser(c)
  const rows = await db
    .select({
      nomination: schema.nominations,
      upvotes: sql<number>`(select count(*)::int from votes v where v.nomination_id = ${schema.nominations.id})`,
    })
    .from(schema.nominations)
    .where(eq(schema.nominations.nominatorUid, user.id))
    .orderBy(desc(schema.nominations.createdAt))
  return c.json({
    nominations: rows.map((r) => ({
      ...r.nomination,
      upvotes: r.upvotes,
    })),
  })
})

// Live DOI check for the nomination form: resolves the reference so the
// nominator can see the title before submitting, and flags duplicates early.
nominationsRouter.get('/lookup', async (c) => {
  requireUser(c)
  const raw = String(c.req.query('doi') ?? '').trim()
  if (!raw) throw new HttpError(400, 'DOI is required.')
  const doi = normalizeDoi(raw)
  if (!/^10\.\d{4,9}\/\S+$/.test(doi)) {
    return c.json({ error: 'That doesn’t look like a DOI. DOIs start with “10.”', allowManual: false }, 422)
  }
  const existingId = await findActiveNominationByDoi(doi)
  try {
    const metadata = await fetchDoiMetadata(doi)
    return c.json({ doi, metadata, existingId })
  } catch (err) {
    if (err instanceof DoiLookupError) {
      return c.json({ error: err.message, allowManual: err.allowManual, existingId }, 422)
    }
    throw err
  }
})

/** A live (not rejected) nomination of this DOI, if any — DOIs can only be re-nominated after a rejection. */
async function findActiveNominationByDoi(doi: string): Promise<string | null> {
  const [row] = await db
    .select({ id: schema.nominations.id })
    .from(schema.nominations)
    .where(and(eq(schema.nominations.doi, doi), ne(schema.nominations.status, 'rejected')))
    .limit(1)
  return row?.id ?? null
}

/** A hand-entered reference: a title is required, a link must be http(s). */
function parseManualMetadata(m: unknown): NominationMetadata {
  const v = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>
  const title = String(v.title ?? '').trim()
  if (!title) throw new HttpError(400, 'Please enter the paper’s title.')
  const url = String(v.url ?? '').trim()
  if (url && !/^https?:\/\/.+/i.test(url)) {
    throw new HttpError(400, 'The link to the paper must be a full http(s) URL.')
  }
  // Same policy as the form: four digits, 1600 to next year (forthcoming work).
  const year = String(v.publication_date ?? '').trim()
  if (year) {
    const latest = new Date().getFullYear() + 1
    if (!/^\d{4}$/.test(year) || Number(year) < 1600 || Number(year) > latest) {
      throw new HttpError(400, `Enter the year as four digits between 1600 and ${latest}.`)
    }
  }
  return {
    title,
    authors: Array.isArray(v.authors) ? v.authors.map(String).filter(Boolean) : [],
    journal: String(v.journal ?? '').trim(),
    publication_date: year,
    ...(url ? { url } : {}),
  }
}

/**
 * Parses and validates the nomination fields shared by submit (POST) and
 * edit (PATCH). Throws HttpError(400) on invalid input.
 */
function parseNominationFields(body: Record<string, unknown>) {
  const discipline = String(body.discipline ?? '')
  const disciplineOther = discipline === 'Other' ? String(body.disciplineOther ?? '').trim() : ''
  const verificationType = String(body.verificationType ?? 'replication')
  const justification = String(body.justification ?? '').trim()
  const dataLocation = String(body.dataLocation ?? '').trim()
  const robustnessChecks = String(body.robustnessChecks ?? '').trim()
  const designDeviations = String(body.designDeviations ?? '').trim()
  const replicationWorkshop = body.replicationWorkshop === true
  const experimentalResearch = body.experimentalResearch === true
  const computationalResearch = body.computationalResearch === true
  const availability = Array.isArray(body.availability)
    ? [...new Set(body.availability.map(String))].filter((a) =>
        AVAILABILITY_KEYS.includes(a as never),
      )
    : []

  // Optional URL per available item; keep only valid http(s) links for chosen keys.
  const rawLinks = (body.availabilityLinks ?? {}) as Record<string, unknown>
  const availabilityLinks: Record<string, string> = {}
  for (const key of availability as string[]) {
    const url = String(rawLinks[key] ?? '').trim()
    if (!url) continue
    if (!/^https?:\/\/.+/i.test(url)) {
      throw new HttpError(400, `The link for “${key}” must be a full http(s) URL.`)
    }
    availabilityLinks[key] = url
  }

  if (!DISCIPLINES.includes(discipline as never)) {
    throw new HttpError(400, 'Please choose a valid discipline.')
  }
  if (discipline === 'Other' && disciplineOther.length < 2) {
    throw new HttpError(400, 'Please specify the discipline.')
  }
  if (disciplineOther.length > 80) {
    throw new HttpError(400, 'Please keep the discipline under 80 characters.')
  }
  if (!VERIFICATION_TYPES.includes(verificationType as never)) {
    throw new HttpError(400, 'Please choose replication, reproduction, or both.')
  }
  if (justification.length < 20) {
    throw new HttpError(400, 'Justification must be at least 20 characters.')
  }

  return {
    discipline,
    disciplineOther,
    verificationType,
    justification,
    dataLocation,
    robustnessChecks,
    designDeviations,
    replicationWorkshop,
    experimentalResearch,
    computationalResearch,
    availability,
    availabilityLinks,
  }
}

// Submit a nomination. Normally by DOI, with the reference resolved from
// Crossref/doi.org (or entered by hand when that fails). Papers without a DOI
// (`noDoi: true`) always carry a hand-entered reference.
nominationsRouter.post('/', async (c) => {
  const user = requireUser(c)
  const body = await c.req.json().catch(() => ({}))

  const noDoi = body.noDoi === true
  const rawDoi = String(body.doi ?? '').trim()
  const fields = parseNominationFields(body)

  let doi: string | null = null
  let metadata: NominationMetadata
  let metadataManual = false

  if (noDoi) {
    metadata = parseManualMetadata(body.metadata)
    metadataManual = true
  } else {
    if (!rawDoi) throw new HttpError(400, 'DOI is required.')
    doi = normalizeDoi(rawDoi)

    const existingId = await findActiveNominationByDoi(doi)
    if (existingId) {
      return c.json({ error: 'This study has already been nominated.', existingId }, 409)
    }

    // Metadata: manual entry wins; otherwise resolve via Crossref/doi.org.
    if (body.metadata) {
      metadata = parseManualMetadata(body.metadata)
      metadataManual = true
    } else {
      try {
        metadata = await fetchDoiMetadata(doi)
      } catch (err) {
        if (err instanceof DoiLookupError) {
          return c.json({ error: err.message, allowManual: err.allowManual }, 422)
        }
        throw err
      }
    }
  }

  const [inserted] = await db
    .insert(schema.nominations)
    .values({
      doi,
      metadata,
      metadataManual,
      discipline: fields.discipline,
      disciplineOther: fields.disciplineOther,
      verificationType: fields.verificationType,
      availability: fields.availability,
      availabilityLinks: fields.availabilityLinks,
      justification: fields.justification,
      dataLocation: fields.dataLocation,
      robustnessChecks: fields.robustnessChecks,
      designDeviations: fields.designDeviations,
      replicationWorkshop: fields.replicationWorkshop,
      experimentalResearch: fields.experimentalResearch,
      computationalResearch: fields.computationalResearch,
      nominatorUid: user.id,
      status: 'pending',
    })
    .returning({ id: schema.nominations.id })

  // Nominators follow their own nominations by default (they can unfollow),
  // as people who join a team do.
  await db
    .insert(schema.subscriptions)
    .values({ nominationId: inserted.id, userUid: user.id })
    .onConflictDoNothing()

  await notifyMaintainers('new_nomination', { nominationId: inserted.id, doi })

  return c.json({ id: inserted.id }, 201)
})

// Editing is allowed until replication work starts; edits always go back
// under review ('pending'), so approved nominations re-enter the queue.
const EDITABLE_STATUSES = ['pending', 'approved'] as const

// Edit a nomination (nominator or maintainer). The DOI and fetched reference
// are immutable — a different paper should be a new nomination.
nominationsRouter.patch('/:id', async (c) => {
  const user = requireUser(c)
  const id = c.req.param('id')

  const [existing] = await db
    .select()
    .from(schema.nominations)
    .where(eq(schema.nominations.id, id))
    .limit(1)
  if (!existing) throw new HttpError(404, 'Nomination not found.')

  const isAdmin = user.role === 'maintainer'
  const isNominator = existing.nominatorUid === user.id
  if (!isAdmin && !isNominator) {
    throw new HttpError(403, 'Only the nominator or a maintainer can edit this nomination.')
  }
  if (!EDITABLE_STATUSES.includes(existing.status as never)) {
    throw new HttpError(409, 'This nomination can no longer be edited, because work on it has started or it was rejected.')
  }

  const body = await c.req.json().catch(() => ({}))
  const fields = parseNominationFields(body)

  await db
    .update(schema.nominations)
    .set({
      discipline: fields.discipline,
      disciplineOther: fields.disciplineOther,
      verificationType: fields.verificationType,
      availability: fields.availability,
      availabilityLinks: fields.availabilityLinks,
      justification: fields.justification,
      dataLocation: fields.dataLocation,
      robustnessChecks: fields.robustnessChecks,
      designDeviations: fields.designDeviations,
      replicationWorkshop: fields.replicationWorkshop,
      experimentalResearch: fields.experimentalResearch,
      computationalResearch: fields.computationalResearch,
      status: 'pending',
      lastActivityAt: new Date(),
    })
    .where(eq(schema.nominations.id, id))

  if (isAdmin && !isNominator) {
    await db.insert(schema.moderationLogs).values({
      adminUid: user.id,
      nominationId: id,
      action: 'edited',
    })
    if (existing.nominatorUid) {
      await notify([
        {
          userUid: existing.nominatorUid,
          type: 'nomination_admin_edited',
          data: { nominationId: id },
        },
      ])
    }
  } else {
    await notifyMaintainers('nomination_edited', { nominationId: id, doi: existing.doi })
  }

  return c.json({ ok: true })
})

// Single nomination detail.
nominationsRouter.get('/:id', async (c) => {
  const viewer = c.get('user')?.id ?? null
  const nomination = await getNominationDetail(c.req.param('id'), viewer)
  if (!nomination) throw new HttpError(404, 'Nomination not found.')

  // Hide non-public nominations from non-owners/non-admins.
  const user = c.get('user')
  const isPublic = PUBLIC_STATUSES.includes(nomination.status as never)
  const isAdmin = user?.role === 'maintainer'
  if (!isPublic && !nomination.viewerIsNominator && !isAdmin) {
    throw new HttpError(404, 'Nomination not found.')
  }

  return c.json({ nomination })
})

// The replication team: pseudonymous tokens of everyone contributing. Team
// members additionally see per-teammate email-sharing state (and any email a
// teammate has chosen to reveal to them); non-members see only the public roster.
nominationsRouter.get('/:id/contributors', async (c) => {
  const id = c.req.param('id')
  const viewer = c.get('user')?.id ?? null
  const [n] = await db
    .select({
      status: schema.nominations.status,
      nominatorUid: schema.nominations.nominatorUid,
    })
    .from(schema.nominations)
    .where(eq(schema.nominations.id, id))
    .limit(1)
  if (!n || !PUBLIC_STATUSES.includes(n.status as never)) {
    throw new HttpError(404, 'Nomination not found.')
  }

  const rows = await db
    .select({
      contributorUid: schema.contributions.contributorUid,
      name: schema.user.name,
      image: schema.user.image,
      links: schema.user.links,
      notificationEmail: schema.user.notificationEmail,
      message: schema.contributions.message,
      createdAt: schema.contributions.createdAt,
    })
    .from(schema.contributions)
    .innerJoin(schema.user, eq(schema.user.id, schema.contributions.contributorUid))
    .where(eq(schema.contributions.nominationId, id))
    .orderBy(schema.contributions.createdAt)

  const viewerOnTeam =
    !!viewer && (viewer === n.nominatorUid || rows.some((r) => r.contributorUid === viewer))

  // Directional email shares: who revealed their email TO the viewer, and whom
  // the viewer has revealed theirs to. Only loaded for team members.
  const sharedToViewer = new Set<string>()
  const viewerSharedWith = new Set<string>()
  let viewerHasEmail = false
  if (viewerOnTeam && viewer) {
    const shares = await db
      .select({
        sharerUid: schema.teamEmailShares.sharerUid,
        recipientUid: schema.teamEmailShares.recipientUid,
      })
      .from(schema.teamEmailShares)
      .where(eq(schema.teamEmailShares.nominationId, id))
    for (const s of shares) {
      if (s.recipientUid === viewer) sharedToViewer.add(s.sharerUid)
      if (s.sharerUid === viewer) viewerSharedWith.add(s.recipientUid)
    }
    viewerHasEmail = rows.some((r) => r.contributorUid === viewer && !!r.notificationEmail)
    if (!viewerHasEmail && viewer === n.nominatorUid) {
      const [vu] = await db
        .select({ notificationEmail: schema.user.notificationEmail })
        .from(schema.user)
        .where(eq(schema.user.id, viewer))
        .limit(1)
      viewerHasEmail = !!vu?.notificationEmail
    }
  }

  return c.json({
    viewerOnTeam,
    viewerHasEmail,
    contributors: rows.map((r) => {
      const base = {
        token: r.contributorUid.slice(0, 8),
        name: r.name,
        image: r.image ?? '',
        links: (r.links ?? {}) as Record<string, string>,
        message: r.message,
        createdAt: r.createdAt,
      }
      if (!viewerOnTeam) return base
      const isSelf = r.contributorUid === viewer
      return {
        ...base,
        uid: r.contributorUid,
        isSelf,
        email:
          !isSelf && sharedToViewer.has(r.contributorUid) && r.notificationEmail
            ? r.notificationEmail
            : null,
        youSharedWithThem: !isSelf && viewerSharedWith.has(r.contributorUid),
      }
    }),
  })
})
