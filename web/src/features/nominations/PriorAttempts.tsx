import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { doiCandidate } from './api'

interface FloraAttempt {
  type: 'replication' | 'reproduction'
  title: string
  authors: string[]
  journal: string
  year: string
  outcome: string
  url: string | null
}

const FLORA_URL = 'https://forrt.org/replication-hub/flora/'
const SHOWN_AT_FIRST = 3

/** Published replications and reproductions of a paper, from FORRT's FLoRA. */
function useFloraAttempts(doi: string | null) {
  return useQuery({
    queryKey: ['flora', doi?.toLowerCase()],
    queryFn: () => api.get<{ attempts: FloraAttempt[] }>(`/flora?doi=${encodeURIComponent(doi!)}`),
    select: (d) => d.attempts,
    enabled: !!doi,
    staleTime: 60 * 60_000,
  })
}

const FloraLink = () => (
  <a href={FLORA_URL} target="_blank" rel="noreferrer" className="text-brand-deep underline">
    FLoRA
  </a>
)

/** On a study's page: what FLoRA already lists, including "nothing yet". */
export function PriorAttempts({ doi }: { doi: string }) {
  const { data: attempts, isLoading, isError } = useFloraAttempts(doi)
  if (isLoading) return <p className="text-muted-foreground">Checking FLoRA…</p>
  if (isError || !attempts) {
    return <p className="text-muted-foreground"><FloraLink /> couldn’t be reached right now.</p>
  }
  if (attempts.length === 0) {
    return (
      <p className="text-muted-foreground">
        None listed in <FloraLink />, FORRT’s library of replications and reproductions.
      </p>
    )
  }
  return (
    <>
      <AttemptList attempts={attempts} />
      <p className="mt-2 text-xs text-muted-foreground">
        From <FloraLink />, FORRT’s library of replications and reproductions.
      </p>
    </>
  )
}

/** On the nomination form: a heads-up, only when there is something to show. */
export function PriorAttemptsNotice({ doi: raw }: { doi: string }) {
  const { data: attempts } = useFloraAttempts(doiCandidate(raw))
  if (!attempts?.length) return null
  return (
    <div className="mt-2 rounded-md border border-line bg-card px-3 py-2.5 text-sm">
      <p className="mb-2">
        <FloraLink /> already lists {attempts.length === 1 ? 'an attempt' : `${attempts.length} attempts`}{' '}
        to replicate or reproduce this paper. You can still nominate it: say below what another one would add.
      </p>
      <AttemptList attempts={attempts} />
    </div>
  )
}

function AttemptList({ attempts }: { attempts: FloraAttempt[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? attempts : attempts.slice(0, SHOWN_AT_FIRST)
  return (
    <>
      <ul className="space-y-2">
        {shown.map((a, i) => (
          <li key={i} className="leading-snug">
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer" className="text-brand-deep hover:underline">
                {a.title || 'Untitled'}
              </a>
            ) : (
              a.title || 'Untitled'
            )}
            <span className="meta mt-0.5 text-[0.8125rem] text-muted-foreground">
              <span>{[shortAuthors(a.authors), a.year].filter(Boolean).join(', ') || 'Details not recorded'}</span>
              <span>
                {a.type === 'replication' ? 'Replication' : 'Reproduction'}
                {a.outcome && `: ${a.outcome}`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {attempts.length > SHOWN_AT_FIRST && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          aria-expanded={all}
          className="mt-2 text-sm font-medium text-brand-deep underline"
        >
          {all ? 'Show fewer' : `Show all ${attempts.length}`}
        </button>
      )}
    </>
  )
}

/** "Galak et al." from "Family, Given" names. */
function shortAuthors(authors: string[]): string {
  const families = authors.map((a) => a.split(',')[0])
  return families.length > 2 ? `${families[0]} et al.` : families.join(' & ')
}
