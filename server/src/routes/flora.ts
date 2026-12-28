import { Hono } from 'hono'
import { requireDoi } from '@/lib/doi-param'
import { fetchFloraAttempts } from '@/lib/flora'
import { HttpError, type AppEnv } from '@/middleware/auth'

export const floraRouter = new Hono<AppEnv>()

// Published replications and reproductions of a paper, from FORRT's FLoRA.
floraRouter.get('/', async (c) => {
  const doi = requireDoi(c)
  try {
    return c.json({ attempts: await fetchFloraAttempts(doi) })
  } catch (err) {
    console.error('[flora] lookup failed', err)
    throw new HttpError(502, 'Could not reach FLoRA right now.')
  }
})
