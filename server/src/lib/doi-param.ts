import type { Context } from 'hono'
import { normalizeDoi } from '@/lib/crossref'
import { HttpError } from '@/middleware/auth'

export function requireDoi(c: Context): string {
  const doi = normalizeDoi(String(c.req.query('doi') ?? ''))
  if (doi.length > 300 || !/^10\.\d{4,9}\/\S+$/.test(doi)) throw new HttpError(400, 'A valid DOI is required.')
  return doi
}
