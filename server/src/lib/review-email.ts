import { eq } from 'drizzle-orm'
import { db, schema } from '@/db'
import { config } from '@/lib/env'
import { reviewUrl } from '@/lib/email-actions'
import { escapeHtml, renderEmail, type Email } from '@/lib/email-template'
import { excerpt } from '@/lib/excerpt'
import type { NominationMetadata } from '@/types'

/**
 * The full-detail "nomination awaiting review" email sent to maintainers,
 * with one-click Approve / Reject buttons. The same detail rendering backs
 * the token-authenticated review page (routes/email-actions.ts).
 */

const AVAILABILITY_LABELS: Record<string, string> = {
  open_data: 'Open data',
  open_code: 'Open code',
  open_materials: 'Open materials',
  preregistration: 'Preregistration',
  open_access: 'Open access',
}

const VERIFICATION_LABELS: Record<string, string> = {
  replication: 'Replication (collect new data)',
  reproduction: 'Reproduction (re-run the original data or code, and/or check robustness)',
  both: 'Either replication or reproduction',
}

export interface ReviewNomination {
  id: string
  doi: string | null
  metadata: NominationMetadata
  discipline: string
  disciplineOther: string
  verificationType: string
  availability: string[]
  availabilityLinks: Record<string, string[]>
  justification: string
  dataLocation: string
  robustnessChecks: string
  designDeviations: string
  status: string
  createdAt: Date
  nominatorUid: string | null
  nominatorName: string | null
}

export async function loadReviewNomination(id: string): Promise<ReviewNomination | null> {
  const [row] = await db
    .select({
      nomination: schema.nominations,
      nominatorName: schema.user.name,
    })
    .from(schema.nominations)
    .leftJoin(schema.user, eq(schema.user.id, schema.nominations.nominatorUid))
    .where(eq(schema.nominations.id, id))
    .limit(1)
  if (!row) return null
  const n = row.nomination
  return {
    id: n.id,
    doi: n.doi,
    metadata: n.metadata as NominationMetadata,
    discipline: n.discipline,
    disciplineOther: n.disciplineOther,
    verificationType: n.verificationType,
    availability: (n.availability as string[]) ?? [],
    availabilityLinks: (n.availabilityLinks as Record<string, string[]>) ?? {},
    justification: n.justification,
    dataLocation: n.dataLocation,
    robustnessChecks: n.robustnessChecks,
    designDeviations: n.designDeviations,
    status: n.status,
    createdAt: n.createdAt,
    nominatorUid: n.nominatorUid,
    nominatorName: row.nominatorName,
  }
}

interface DetailRow {
  label: string
  value: string
  href?: string
}

/** Every nomination field a reviewer needs, as label/value rows. */
export function nominationDetailRows(n: ReviewNomination): DetailRow[] {
  const m = n.metadata
  const rows: DetailRow[] = [
    { label: 'Title', value: m.title || '(untitled)' },
    { label: 'Authors', value: (m.authors ?? []).join(', ') || '—' },
    {
      label: 'Journal',
      value: [m.journal, m.publication_date].filter(Boolean).join(', ') || '—',
    },
    n.doi
      ? { label: 'DOI', value: n.doi, href: `https://doi.org/${n.doi}` }
      : m.url
        ? { label: 'Link (no DOI)', value: m.url, href: m.url }
        : { label: 'DOI', value: 'None (reference entered by hand)' },
    {
      label: 'Discipline',
      value: n.disciplineOther ? `${n.discipline}: ${n.disciplineOther}` : n.discipline,
    },
    { label: 'Requested check', value: VERIFICATION_LABELS[n.verificationType] ?? n.verificationType },
    {
      label: 'Openly available',
      value:
        n.availability
          .map((k) => {
            const label = AVAILABILITY_LABELS[k] ?? k
            const urls = n.availabilityLinks[k] ?? []
            return urls.length ? `${label} (${urls.join(', ')})` : label
          })
          .join('; ') || 'Not specified',
    },
    { label: 'Justification', value: n.justification },
  ]
  if (n.dataLocation) rows.push({ label: 'Other resources', value: n.dataLocation })
  if (n.robustnessChecks) rows.push({ label: 'Suggested robustness checks', value: n.robustnessChecks })
  if (n.designDeviations) rows.push({ label: 'Suggested design deviations', value: n.designDeviations })
  rows.push({
    label: 'Nominated by',
    value: n.nominatorUid
      ? `${n.nominatorName ?? 'Unknown'} (#${n.nominatorUid.slice(0, 8)})`
      : 'Deleted account',
  })
  rows.push({ label: 'Submitted', value: n.createdAt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC' })
  return rows
}

/** Detail rows as an email/browser-safe HTML table (inline styles only). */
export function detailsTableHtml(n: ReviewNomination): string {
  const tr = (r: DetailRow) => {
    const value = r.href
      ? `<a href="${escapeHtml(r.href)}" style="color:#1a7f4e;">${escapeHtml(r.value)}</a>`
      : escapeHtml(r.value).replaceAll('\n', '<br>')
    return `<tr>
      <td style="padding:6px 12px 6px 0;vertical-align:top;white-space:nowrap;color:#6b7263;font-size:13px;">${escapeHtml(r.label)}</td>
      <td style="padding:6px 0;vertical-align:top;color:#1f241c;font-size:14px;line-height:1.45;">${value}</td>
    </tr>`
  }
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:640px;">${nominationDetailRows(n).map(tr).join('')}</table>`
}

/**
 * `adminUid` null is for the shared inbox: its readers sign in to decide, since
 * the one-click links act in the name of a single maintainer.
 */
export function buildReviewEmail(
  n: ReviewNomination,
  adminUid: string | null,
  opts: { edited: boolean },
): Email {
  const heading = opts.edited
    ? 'An edited nomination is back in the review queue'
    : 'A new nomination is awaiting review'
  const studyPage = `${config.webAppUrl}/nominations/${n.id}`
  const adminQueue = `${config.webAppUrl}/admin`
  const hint = adminUid
    ? 'Both buttons open a confirmation page — rejecting asks for a reason. Prefer the app?'
    : 'Sign in as a maintainer to approve or reject it.'

  return renderEmail({
    subject: `[Replicate This] ${heading}: ${excerpt(n.metadata.title || n.doi || 'untitled', 100)}`,
    eyebrow: 'Replicate This — moderation',
    heading,
    html: detailsTableHtml(n),
    text: nominationDetailRows(n).map((r) => `${r.label}: ${r.value}`).join('\n'),
    buttons: adminUid
      ? [
          { label: 'Approve', href: reviewUrl(n.id, adminUid, 'approve') },
          { label: 'Reject', href: reviewUrl(n.id, adminUid, 'reject'), danger: true },
        ]
      : [{ label: 'Review this nomination', href: studyPage }],
    note: {
      html: `${hint} <a href="${escapeHtml(adminQueue)}" style="color:#1a7f4e;">Open the moderation queue</a>.`,
      text: `${hint} Open the moderation queue: ${adminQueue}`,
    },
    manageLink: adminUid !== null,
  })
}
