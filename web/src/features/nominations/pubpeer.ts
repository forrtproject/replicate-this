// Called from the browser, as FORRT ORE does with the same key: the limit is 20 requests per IP address.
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

export async function fetchPubPeer(doi: string): Promise<PubPeerThread | null> {
  const res = await fetch(PUBPEER_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dois: [doi.toLowerCase()] }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`PubPeer answered HTTP ${res.status}`)
  return parsePubPeerResponse(await res.json(), doi)
}
