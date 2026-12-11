import { Tooltip } from '@/components/ui/Tooltip'
import { matchJournalTags, type JournalTagInput } from './journal-tags'

/**
 * Target journals where the resulting replication or reproduction could be
 * published. Each name carries a keyboard- and hover-accessible tooltip
 * explaining why the nomination qualifies.
 */
export function JournalList({
  nomination,
  className = 'space-y-1',
}: {
  nomination: JournalTagInput
  className?: string
}) {
  const journals = matchJournalTags(nomination)
  if (journals.length === 0) return null
  return (
    <ul className={className}>
      {journals.map((j) => (
        <li key={j.key}>
          <Tooltip content={j.hint}>
            <span className="cursor-help underline decoration-dotted decoration-muted-foreground/60 underline-offset-4">
              {j.name}
            </span>
          </Tooltip>
        </li>
      ))}
    </ul>
  )
}
