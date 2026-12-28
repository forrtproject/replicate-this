import { Hono } from 'hono'
import { requireDoi } from '@/lib/doi-param'
import { fetchNotice } from '@/lib/retractions'
import { HttpError, type AppEnv } from '@/middleware/auth'

export const retractionsRouter = new Hono<AppEnv>()

retractionsRouter.get('/', async (c) => {
  const doi = requireDoi(c)
  try {
    return c.json({ notice: await fetchNotice(doi) })
  } catch (err) {
    console.error('[retractions] lookup failed', err)
    throw new HttpError(502, 'Could not check for retractions right now.')
  }
})
