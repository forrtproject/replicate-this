import { normalizeOrcid } from '@/lib/profile-links'

/** The bare iD ("0000-0002-1825-0097") from either form ORCID hands out, or null. */
export function bareOrcid(raw: unknown): string | null {
  try {
    return normalizeOrcid(String(raw ?? '')).replace('https://orcid.org/', '')
  } catch {
    return null
  }
}

/** Verified addresses only (primary first): an unverified one proves nothing about who owns it. */
export function verifiedEmails(record: unknown): string[] {
  const list = (record as { email?: unknown } | null)?.email
  if (!Array.isArray(list)) return []
  return list
    .filter((e) => e?.verified === true && typeof e.email === 'string' && e.email.trim())
    .sort((a, b) => Number(b.primary === true) - Number(a.primary === true))
    .map((e) => e.email.trim().toLowerCase())
}

/**
 * ORCID sign-in never returns an email, but its public API lists the verified
 * ones a person has made public. Empty when there are none or ORCID is down.
 */
export async function fetchVerifiedOrcidEmails(orcid: string): Promise<string[]> {
  try {
    const res = await fetch(`https://pub.orcid.org/v3.0/${orcid}/email`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return verifiedEmails(await res.json())
  } catch (err) {
    console.error('[orcid] public email lookup failed', err)
    return []
  }
}
