import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '@/lib/api'
import { withBase } from '@/lib/config'
import { takeConnectTicket } from '@/lib/connect-account'
import { usePageTitle } from '@/lib/page-title'

/** Where a "Connect" sign-in returns to: combines the two accounts, then shows the profile. */
export function ConnectAccountPage() {
  usePageTitle('Connecting your accounts')
  const [error, setError] = useState('')
  const started = useRef(false)

  useEffect(() => {
    // Strict mode runs effects twice, and the ticket works once.
    if (started.current) return
    started.current = true
    const ticket = takeConnectTicket()
    // A full load, since the session and every cached query may now belong to the other account.
    const done = () => window.location.replace(withBase('/profile'))
    if (!ticket) return done()
    api
      .put('/profile/connect', { ticket })
      .then(done)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not connect the accounts.'))
  }, [])

  return (
    <div className="mx-auto max-w-5xl px-4 py-20">
      {error ? (
        <>
          <h1 className="font-display text-[2rem] font-semibold">Your accounts weren’t connected</h1>
          <p role="alert" className="mt-2 text-sm text-muted-foreground">{error}</p>
          <Link to="/profile" className="mt-4 inline-block text-sm font-medium text-brand-deep underline">
            Go to your profile
          </Link>
        </>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">Connecting your accounts…</p>
      )}
    </div>
  )
}
