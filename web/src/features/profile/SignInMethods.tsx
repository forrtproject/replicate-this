import { useState } from 'react'
import { Check } from 'lucide-react'
import { ProviderButton, ProviderIcon } from '@/components/auth/ProviderButton'
import { connectProvider } from '@/lib/connect-account'
import { PROVIDERS, useProviders, type ProviderId } from '@/lib/provider-sign-in'

function useConnect() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function connect(id: ProviderId) {
    setBusy(true)
    setError(null)
    const failure = await connectProvider(id)
    if (failure) {
      setError(failure)
      setBusy(false)
    }
  }
  return { busy, error, connect }
}

/** Every sign-in provider, connected or with a button to connect it. */
export function SignInMethods({ connected }: { connected: string[] }) {
  const { data: enabled } = useProviders()
  const { busy, error, connect } = useConnect()
  const shown = PROVIDERS.filter((p) => connected.includes(p.id) || enabled?.[p.id])
  return (
    <div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-card">
        {shown.map(({ id, name }) => (
          <li key={id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="inline-flex items-center gap-2.5 font-medium">
              <ProviderIcon id={id} /> {name}
            </span>
            {connected.includes(id) ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Check className="h-3.5 w-3.5 text-brand-deep" aria-hidden /> Connected
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void connect(id)}
                disabled={busy}
                aria-label={`Connect ${name}`}
                className="btn-secondary btn-sm"
              >
                Connect
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** For someone who just landed in a new account although they already had one. */
export function ExistingAccountNotice({ connected }: { connected: string[] }) {
  const { data: enabled } = useProviders()
  const { busy, error, connect } = useConnect()
  const others = PROVIDERS.filter((p) => enabled?.[p.id] && !connected.includes(p.id))
  if (others.length === 0) return null
  return (
    <section aria-labelledby="existing" className="mb-6 rounded-lg border border-band-line bg-band p-4 text-sm">
      <h2 id="existing" className="label">Already have an account here?</h2>
      <p className="mt-1 leading-relaxed text-ink/85">
        Sign in the way you did before, and we’ll combine the two so you keep one account.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {others.map(({ id, name }) => (
          <ProviderButton key={id} id={id} onClick={() => void connect(id)} disabled={busy} className="px-3 py-1.5">
            I used {name}
          </ProviderButton>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
    </section>
  )
}
