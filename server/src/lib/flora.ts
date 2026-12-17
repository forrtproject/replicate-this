/** FLoRA: FORRT's library of published replications and reproductions. */
const FLORA_API = 'https://rep-api.forrt.org/v1/original-lookup'

export interface FloraAttempt {
  type: 'replication' | 'reproduction'
  title: string
  authors: string[]
  journal: string
  year: string
  outcome: string
  url: string | null
}

const text = (v: unknown) => (v == null || v === 'NA' ? '' : String(v).trim())

function toAttempt(raw: Record<string, unknown>, type: FloraAttempt['type']): FloraAttempt {
  const doi = text(raw.doi)
  const url = text(raw.url)
  const authors = Array.isArray(raw.authors) ? raw.authors : []
  return {
    type,
    title: text(raw.title) || text(raw.apa_ref) || doi,
    authors: authors
      .map((a) => [text(a?.family), text(a?.given)].filter(Boolean).join(', '))
      .filter(Boolean),
    journal: text(raw.journal),
    year: text(raw.year),
    outcome: text(raw.outcome).replaceAll('_', ' '),
    url: doi ? `https://doi.org/${doi}` : /^https?:\/\//i.test(url) ? url : null,
  }
}

/** Published attempts at the one paper in a FLoRA response, newest first. */
export function parseFloraResponse(body: unknown): FloraAttempt[] {
  const results = (body as { results?: Record<string, any> } | null)?.results
  if (!results) throw new Error('Unexpected FLoRA response')
  const record = Object.values(results)[0]?.record
  const list = (v: unknown) => (Array.isArray(v) ? v : [])
  return [
    ...list(record?.replications).map((r) => toAttempt(r, 'replication')),
    ...list(record?.reproductions).map((r) => toAttempt(r, 'reproduction')),
  ].sort((a, b) => Number(b.year || 0) - Number(a.year || 0))
}

const CACHE_TTL_MS = 6 * 60 * 60_000
const CACHE_MAX = 500
const cache = new Map<string, { attempts: FloraAttempt[]; at: number }>()

export async function fetchFloraAttempts(doi: string): Promise<FloraAttempt[]> {
  const hit = cache.get(doi)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.attempts
  // POST, because the GET form splits on commas and a DOI may contain one.
  const res = await fetch(FLORA_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dois: [doi] }),
    signal: AbortSignal.timeout(6000),
  })
  if (!res.ok) throw new Error(`FLoRA answered HTTP ${res.status}`)
  const attempts = parseFloraResponse(await res.json())
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
  cache.set(doi, { attempts, at: Date.now() })
  return attempts
}
