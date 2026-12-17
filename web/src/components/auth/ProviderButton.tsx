import { siGithub, siGoogle, siOrcid } from 'simple-icons'
import type { ProviderId } from '@/lib/provider-sign-in'

const ICONS = { orcid: siOrcid, google: siGoogle, github: siGithub }

export function ProviderIcon({ id }: { id: ProviderId }) {
  const icon = ICONS[id]
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden>
      {/* ORCID's green is meaningful to researchers, so it keeps its colour. */}
      <path d={icon.path} fill={id === 'orcid' ? `#${icon.hex}` : 'currentColor'} />
    </svg>
  )
}

export function ProviderButton({
  id,
  onClick,
  disabled = false,
  className = 'w-full px-4 py-2.5',
  children,
}: {
  id: ProviderId
  onClick: () => void
  disabled?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center gap-2.5 rounded-md border border-input bg-card text-sm font-medium transition-colors hover:border-brand disabled:opacity-60 ${className}`}
    >
      <ProviderIcon id={id} />
      {children}
    </button>
  )
}
