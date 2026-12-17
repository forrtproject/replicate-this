import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { ProviderButton } from '@/components/auth/ProviderButton'
import { PageBand } from '@/components/layout/PageBand'
import { useSession } from '@/lib/auth-client'
import { usePageTitle } from '@/lib/page-title'
import { armPendingAction, disarmPendingAction } from '@/lib/pending-action'
import {
  PROVIDERS,
  signInErrorMessage,
  signInWithProvider,
  useProviders,
  type ProviderId,
} from '@/lib/provider-sign-in'

export function SignInPage() {
  usePageTitle('Sign in')
  const [params] = useSearchParams()
  const target = params.get('redirect') ?? '/dashboard'
  const { data: session } = useSession()
  // Set when the provider sent the person back without signing them in.
  const returnedError = params.get('error')
  const [error, setError] = useState<string | null>(
    returnedError ? signInErrorMessage(returnedError) : null,
  )

  async function start(id: ProviderId) {
    // A vote or forecast clicked while signed out may now be finished on return.
    armPendingAction()
    setError(null)
    const failure = await signInWithProvider(id, target)
    if (failure) {
      disarmPendingAction()
      setError(failure)
    }
  }

  const { data: providers, isLoading, isError } = useProviders()
  const enabled = PROVIDERS.filter((p) => providers?.[p.id])

  if (session) return <Navigate to={target} replace />

  return (
    <div className="mx-auto max-w-5xl px-4 pb-16">
      <PageBand bleed>
        <div className="mx-auto max-w-sm">
          <h1 className="font-display text-[2rem] font-semibold leading-tight">Sign in</h1>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-band-ink/80">
            Been here before? Use the same option as last time. Signing in for the first time
            creates your Replicate This account.
          </p>
        </div>
      </PageBand>
      <div className="mx-auto max-w-sm">
        {isLoading && <p className="text-center text-sm text-muted-foreground">Loading…</p>}

        {(isError || (providers && enabled.length === 0)) && (
          <p className="rounded-md border border-line bg-card p-3 text-sm text-ink">
            Sign-in is unavailable right now. Please try again later.
          </p>
        )}

        {error && (
          <p role="alert" className="mb-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="space-y-3">
          {enabled.map(({ id, name }) => (
            <ProviderButton key={id} id={id} onClick={() => void start(id)}>
              Continue with {name}
            </ProviderButton>
          ))}
        </div>

        <p className="mt-8 border-t border-line pt-5 text-sm leading-relaxed text-muted-foreground">
          If your provider shares a usable name, your display name starts with it; otherwise we
          generate a pseudonym. You can change it in your profile. Your email is used only to
          recognise your account and for the notifications you choose.
        </p>
      </div>
    </div>
  )
}
