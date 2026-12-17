import { Check, ExternalLink } from 'lucide-react'
import { AVAILABILITY_OPTIONS, type AvailabilityKey } from '@/types'
import { linkText, toLinkLists, type AvailabilityLinks } from './links'

/** Full list with labels, for the detail page. Several links are listed after the label. */
export function AvailabilityList({
  items,
  links = {},
}: {
  items: AvailabilityKey[]
  links?: AvailabilityLinks
}) {
  const present = AVAILABILITY_OPTIONS.filter((o) => items.includes(o.key))
  if (present.length === 0) {
    return <p className="text-sm text-muted-foreground">Not specified by the nominator.</p>
  }
  const lists = toLinkLists(links)
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1">
      {present.map((o) => {
        const urls = lists[o.key] ?? []
        return (
          <li key={o.key} className={`flex items-baseline gap-1.5 ${urls.length > 1 ? 'w-full' : ''}`}>
            <Check className="h-3.5 w-3.5 shrink-0 self-center text-status-done" strokeWidth={2.5} aria-hidden />
            {urls.length === 1 ? (
              <OutLink href={urls[0]}>{o.label}</OutLink>
            ) : (
              <span title={o.hint} className="shrink-0">{o.label}{urls.length > 1 && ':'}</span>
            )}
            {urls.length > 1 && (
              <span className="flex min-w-0 flex-wrap gap-x-3">
                {urls.map((url) => (
                  <OutLink key={url} href={url}>{linkText(url)}</OutLink>
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

function OutLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-flex items-center gap-1 text-brand-deep underline-offset-2 [overflow-wrap:anywhere] hover:underline"
    >
      {children}
      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
    </a>
  )
}

/** Compact inline labels, for cards. Linked items are clickable; several links are numbered. */
export function AvailabilityTags({ items, links = {} }: { items: AvailabilityKey[]; links?: AvailabilityLinks }) {
  const present = AVAILABILITY_OPTIONS.filter((o) => items.includes(o.key))
  if (present.length === 0) return null
  const lists = toLinkLists(links)
  const link = (url: string, text: string, ariaLabel?: string) => (
    <a
      key={url}
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      aria-label={ariaLabel}
      onClick={(e) => e.stopPropagation()}
      className="hover:underline"
    >
      {text}
    </a>
  )
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Check className="h-3 w-3 text-status-done" strokeWidth={2.5} aria-hidden />
      {present.map((o, i) => {
        const urls = lists[o.key] ?? []
        const label = i === 0 ? o.label : o.label.toLowerCase()
        return (
          <span key={o.key}>
            {urls.length === 1 ? link(urls[0], label) : label}
            {urls.length > 1 && (
              <>
                {' ('}
                {urls.map((url, n) => (
                  <span key={url}>
                    {n > 0 && ', '}
                    {link(url, String(n + 1), `${o.label}, link ${n + 1}`)}
                  </span>
                ))}
                )
              </>
            )}
            {i < present.length - 1 ? ', ' : ''}
          </span>
        )
      })}
    </span>
  )
}
