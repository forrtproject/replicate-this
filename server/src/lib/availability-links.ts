import { LinkError } from '@/lib/profile-links'

const MAX_LINKS_PER_ITEM = 10
const MAX_URL_LENGTH = 2000

/** Links per available item. A single string is still accepted, as older clients send one. */
export function parseAvailabilityLinks(raw: unknown, keys: string[]): Record<string, string[]> {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const links: Record<string, string[]> = {}
  for (const key of keys) {
    const value = given[key]
    const urls = [
      ...new Set((Array.isArray(value) ? value : [value]).map((u) => String(u ?? '').trim())),
    ].filter(Boolean)
    const label = key.replaceAll('_', ' ')
    if (urls.some((u) => !/^https?:\/\/.+/i.test(u) || u.length > MAX_URL_LENGTH)) {
      throw new LinkError(`Each link for ${label} must be a full http(s) URL.`)
    }
    if (urls.length > MAX_LINKS_PER_ITEM) {
      throw new LinkError(`Add at most ${MAX_LINKS_PER_ITEM} links for ${label}.`)
    }
    if (urls.length) links[key] = urls
  }
  return links
}
