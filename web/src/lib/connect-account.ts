import { api } from './api'
import { signInWithProvider, type ProviderId } from './provider-sign-in'

const KEY = 'rt:connect-ticket'

/**
 * Adds another way to sign in to the current account. The ticket proves this
 * login after the browser has signed in with the other provider; redeeming it
 * on /connect-account then combines the two accounts.
 */
export async function connectProvider(id: ProviderId): Promise<string | null> {
  try {
    const { ticket } = await api.post<{ ticket: string }>('/profile/connect-ticket')
    sessionStorage.setItem(KEY, ticket)
  } catch {
    return 'Could not start connecting. Please try again.'
  }
  const failure = await signInWithProvider(id, '/connect-account')
  if (failure) takeConnectTicket()
  return failure
}

/** The pending ticket, removed so it is tried only once. */
export function takeConnectTicket(): string | null {
  try {
    const ticket = sessionStorage.getItem(KEY)
    sessionStorage.removeItem(KEY)
    return ticket
  } catch {
    return null
  }
}
