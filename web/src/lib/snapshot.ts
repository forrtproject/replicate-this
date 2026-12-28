import { hasStoredSession } from './auth-client'
import type { NominationDetail, NominationSummary } from '@/types'

export const SNAPSHOT_ID = 'page-snapshot'

/** Public data baked into a prerendered page, shown until the live data loads. */
export interface Snapshot {
  list?: { nominations: NominationSummary[] }
  detail?: { nomination: NominationDetail }
  docs?: Record<string, string>
}

let current: Snapshot | undefined

export function setSnapshot(value: Snapshot) {
  current = value
}

export function snapshot(): Snapshot {
  // The baked data has no viewer state, so a returning user could un-vote by mistake.
  if (hasStoredSession()) return {}
  current ??= JSON.parse(document.getElementById(SNAPSHOT_ID)?.textContent || '{}') as Snapshot
  return current
}
