import { Hono } from 'hono'
import { normalizeDoi } from '@/lib/crossref'
import { fetchFloraAttempts } from '@/lib/flora'
import { HttpError, type AppEnv } from '@/middleware/auth'

export const floraRouter = new Hono<AppEnv>()

// Published replications and reproductions of a paper, from FORRT's FLoRA.
floraRouter.get('/', async (c) => {
  const doi = normalizeDoi(String(c.req.query('doi') ?? ''))
  if (doi.length > 300 || !/^10\.\d{4,9}\/\S+$/.test(doi)) throw new HttpError(400, 'A valid DOI is required.')
  try {
    return c.json({ attempts: await fetchFloraAttempts(doi) })
  } catch (err) {
    console.error('[flora] lookup failed', err)
    throw new HttpError(502, 'Could not reach FLoRA right now.')
  }
})
