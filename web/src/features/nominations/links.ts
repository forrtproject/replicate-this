import type { AvailabilityKey } from '@/types'

export type AvailabilityLinks = Partial<Record<AvailabilityKey, string[]>>

/** Accepts the single string that saved drafts and older API responses may hold. */
export function toLinkLists(raw: Partial<Record<string, string | string[]>> | null | undefined): AvailabilityLinks {
  return Object.fromEntries(
    Object.entries(raw ?? {}).map(([key, v]) => [key, Array.isArray(v) ? v : v ? [v] : []]),
  )
}

/** "https://www.osf.io/abc/" as "osf.io/abc", shortened for display. */
export function linkText(url: string): string {
  const text = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')
  return text.length > 40 ? `${text.slice(0, 39)}…` : text
}
