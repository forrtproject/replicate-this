import { Hono } from 'hono'
import { requireDoi } from '@/lib/doi-param'
import { fetchPubPeer } from '@/lib/pubpeer'
import { HttpError, type AppEnv } from '@/middleware/auth'

export const pubpeerRouter = new Hono<AppEnv>()

pubpeerRouter.get('/', async (c) => {
  const doi = requireDoi(c)
  try {
    return c.json({ thread: await fetchPubPeer(doi) })
  } catch (err) {
    console.error('[pubpeer] lookup failed', err)
    throw new HttpError(502, 'Could not reach PubPeer right now.')
  }
})
