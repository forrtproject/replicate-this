// Same endpoint and developer key as the FORRT ORE browser extension.
const PUBPEER_API = 'https://pubpeer.com/v3/publications?devkey=PubMedChrome'

export interface PubPeerThread {
  comments: number
  statcheck: 'none' | 'some' | 'all'
  url: string
}

const THREAD_URL = /^https:\/\/(www\.)?pubpeer\.com\/publications\/[A-Za-z0-9]+\/?$/

// FORRT posts replication results on PubPeer itself; those are already shown from FLoRA.
const HIDDEN_COMMENTER = 'forrt'
// A bot that recomputes reported statistics, whatever the result.
const STATCHECK = 'statcheck'

export function parsePubPeerResponse(body: unknown, doi: string): PubPeerThread | null {
  const feedbacks = (body as { feedbacks?: unknown } | null)?.feedbacks
  if (!Array.isArray(feedbacks)) throw new Error('Unexpected PubPeer response')
  const hit = feedbacks.find((f) => String(f?.id).toLowerCase() === doi.toLowerCase())
  if (!hit) return null
  if (typeof hit.total_comments !== 'number' || !THREAD_URL.test(hit.url)) {
    throw new Error('Unexpected PubPeer response')
  }
  const names = String(hit.users ?? '')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean)
  const shown = names.filter((name) => name !== HIDDEN_COMMENTER)
  // Names are listed once however often they commented, so counts per commenter are unknown.
  const comments = hit.total_comments - (names.length - shown.length)
  if (comments <= 0 || (names.length > 0 && shown.length === 0)) return null
  const statcheck = !shown.includes(STATCHECK) ? 'none' : shown.every((name) => name === STATCHECK) ? 'all' : 'some'
  return { comments, statcheck, url: hit.url }
}

const CACHE_TTL_MS = 6 * 60 * 60_000
const CACHE_MAX = 500
const cache = new Map<string, { thread: PubPeerThread | null; at: number }>()
let rateLimitedUntil = 0

export async function fetchPubPeer(doi: string): Promise<PubPeerThread | null> {
  const hit = cache.get(doi)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.thread
  if (Date.now() < rateLimitedUntil) throw new Error('PubPeer rate limit in effect')
  const res = await fetch(PUBPEER_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dois: [doi] }),
    signal: AbortSignal.timeout(6000),
  })
  if (res.status === 429) {
    rateLimitedUntil = Date.now() + (Number(res.headers.get('Retry-After')) || 60) * 1000
  }
  if (!res.ok) throw new Error(`PubPeer answered HTTP ${res.status}`)
  const thread = parsePubPeerResponse(await res.json(), doi)
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!)
  cache.set(doi, { thread, at: Date.now() })
  return thread
}
