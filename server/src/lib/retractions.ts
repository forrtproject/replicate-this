// Rebuilt daily from Retraction Watch by the FORRT ORE browser extension; moving it there breaks this.
const NOTICES_URL = 'https://raw.githubusercontent.com/forrtproject/forrt-ore/main/src/retractions.json'

export interface RetractionNotice {
  kind: 'retraction' | 'concern'
  url: string | null
}

type Notices = Record<'retractions' | 'concerns', Map<string, string>>

const REFRESH_MS = 24 * 60 * 60_000
const RETRY_MS = 10 * 60_000

let notices: Notices | null = null
let nextLoadAt = 0
let loading: Promise<void> | null = null

function toMap(raw: unknown): Map<string, string> {
  if (!raw || typeof raw !== 'object') throw new Error('Unexpected retraction list')
  const map = new Map(Object.entries(raw).map(([doi, notice]) => [doi.toLowerCase(), String(notice)]))
  if (map.size === 0) throw new Error('Empty retraction list')
  return map
}

async function load(): Promise<void> {
  nextLoadAt = Date.now() + RETRY_MS
  try {
    const res = await fetch(NOTICES_URL, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) throw new Error(`Retraction list answered HTTP ${res.status}`)
    const body = (await res.json()) as Record<string, unknown> | null
    notices = { retractions: toMap(body?.retractions), concerns: toMap(body?.concerns) }
    nextLoadAt = Date.now() + REFRESH_MS
  } catch (err) {
    console.error('[retractions] could not load the list', err)
  }
}

export async function fetchNotice(doi: string): Promise<RetractionNotice | null> {
  if (!loading && Date.now() >= nextLoadAt) {
    loading = load().finally(() => {
      loading = null
    })
  }
  if (!notices) await loading
  if (!notices) throw new Error('Retraction list unavailable')

  const key = doi.toLowerCase()
  const retraction = notices.retractions.get(key)
  const notice = retraction ?? notices.concerns.get(key)
  if (notice === undefined) return null
  return {
    kind: retraction === undefined ? 'concern' : 'retraction',
    // The list says "unavailable" when the notice has no DOI of its own.
    url: notice.startsWith('10.') ? `https://doi.org/${notice}` : null,
  }
}
