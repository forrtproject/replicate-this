import type { QueryClient } from '@tanstack/react-query'
import { signOut } from './auth-client'

/** Signs out and drops what this tab holds about the person: cached data, drafts, pending actions. */
export async function signOutAndForget(qc: QueryClient): Promise<void> {
  await signOut()
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('rt:')) sessionStorage.removeItem(key)
    }
  } catch {
    // Storage unavailable: nothing was saved.
  }
  // Not clear(): mounted pages must refetch as a signed-out visitor.
  await qc.resetQueries()
}
