import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import { authClient, signIn, usePopupSignIn } from './auth-client'
import { withBase } from './config'
import { signInWithPopup } from './popup-sign-in'

export const PROVIDERS = [
  { id: 'orcid', name: 'ORCID' },
  { id: 'google', name: 'Google' },
  { id: 'github', name: 'GitHub' },
] as const
export type ProviderId = (typeof PROVIDERS)[number]['id']

/** Which providers the server has credentials for. */
export function useProviders() {
  return useQuery({
    queryKey: ['providers'],
    queryFn: () => api.get<Record<ProviderId, boolean>>('/providers'),
  })
}

/**
 * Signs in and lands on `path`. Returns an error message, or null once the
 * browser is on its way. Cross-origin the session cookie never reaches the SPA,
 * so there it runs in a popup that returns a token; otherwise it redirects.
 */
export async function signInWithProvider(id: ProviderId, path: string): Promise<string | null> {
  // Absolute, since Better Auth would resolve a relative path against its own origin.
  const callbackURL = `${window.location.origin}${withBase(path)}`
  if (usePopupSignIn) {
    const failure = await signInWithPopup(
      id === 'orcid' ? { providerId: id } : { provider: id },
      callbackURL,
    )
    // A full load, because the session hook has already cached "signed out".
    if (!failure) window.location.assign(callbackURL)
    return failure
  }
  const { error } =
    id === 'orcid'
      ? await authClient.signIn.oauth2({ providerId: id, callbackURL })
      : await signIn.social({ provider: id, callbackURL })
  return error ? signInErrorMessage(error.code) : null
}

export function signInErrorMessage(code: string | null | undefined): string {
  if (code === 'access_denied') return 'Sign-in was cancelled.'
  return 'Sign-in didn’t work. Please try again.'
}
