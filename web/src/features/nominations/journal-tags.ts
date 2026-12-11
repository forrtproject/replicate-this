import type { AvailabilityKey, VerificationType } from '@/types'

/**
 * Target-journal tags: outlets that could publish the resulting replication /
 * reproduction study. Derived on the fly from the nomination's discipline,
 * verification type, and nominator-set experimental / computational research
 * flags — never stored, so editing a nomination
 * (or changing these rules) updates the tags everywhere at once.
 */

export interface JournalTagInput {
  discipline: string
  verificationType: VerificationType
  availability: AvailabilityKey[]
  /** Nominator-flagged: the study is experimental research (gates the RX tag). */
  experimentalResearch?: boolean
  /** Nominator-flagged: the study is computational research (gates the RC tag). */
  computationalResearch?: boolean
}

export interface JournalTag {
  key: string
  /** Full journal name, shown in the tooltip. */
  name: string
  /** Why this nomination qualifies, shown in the tooltip. */
  hint: string
}

const wantsReproduction = (t: VerificationType) => t === 'reproduction' || t === 'both'

const RULES: (JournalTag & { matches: (n: JournalTagInput) => boolean })[] = [
  {
    key: 'R2',
    name: 'Replication Research',
    hint: 'Accepts replication and reproduction studies from all disciplines.',
    matches: () => true,
  },
  {
    key: 'JRR',
    name: 'Journal of Robustness Reports',
    hint: 'Publishes robustness reproductions, which re-run the original analysis and try alternative specifications. Social sciences and beyond.',
    matches: (n) => wantsReproduction(n.verificationType),
  },
  {
    key: 'JCRE',
    name: 'Journal of Comments and Replications in Economics',
    hint: 'Replications, reproductions, and comments on published economics research.',
    matches: (n) => n.discipline === 'Economics',
  },
  {
    key: 'RC',
    name: 'ReScience C',
    hint: 'Publishes reruns and rewrites of computational research, such as simulations and models. The nominator marked this study as computational.',
    matches: (n) => !!n.computationalResearch,
  },
  {
    key: 'RX',
    name: 'ReScience X (Rx, experimental research)',
    hint: 'Publishes reruns and rewrites of experimental research. The nominator marked this study as experimental.',
    matches: (n) => !!n.experimentalResearch,
  },
]

/** Every target journal, in display order — for the registry's journal filter. */
export const TARGET_JOURNALS: { key: string; name: string }[] = RULES.map(({ key, name }) => ({
  key,
  name,
}))

/** The target journals this nomination qualifies for, in fixed display order. */
export function matchJournalTags(n: JournalTagInput): JournalTag[] {
  return RULES.filter((r) => r.matches(n)).map(({ key, name, hint }) => ({ key, name, hint }))
}
