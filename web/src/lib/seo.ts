import { homepage } from '../../package.json'
import { formatReference } from '@/features/nominations/format'
import { VERIFICATION_CONFIG } from '@/features/nominations/verification'
import type { NominationDetail, NominationStatus } from '@/types'

export const SITE_NAME = 'Replicate This'
const DESCRIPTION_MAX = 160

export const PAGES = {
  nominations: {
    path: '/nominations',
    title: 'Studies that need replication: browse or nominate',
    description:
      'A community registry of published findings that researchers want replicated or reproduced. Browse nominated studies, nominate a paper or join a team.',
  },
  guidelines: {
    path: '/guidelines',
    title: 'Nomination guidelines',
    description:
      'How to nominate a study for replication or reproduction: what makes a good nomination, what to avoid, and what happens after you submit it.',
  },
  codeOfConduct: {
    path: '/code-of-conduct',
    title: 'Code of Conduct',
    description:
      'The Replicate This Code of Conduct: focus on the work and not the people, assume good faith, be constructive and respect privacy.',
  },
} as const

export const fullTitle = (title: string) => (title ? `${title} | ${SITE_NAME}` : SITE_NAME)

export const canonicalUrl = (path: string) => homepage + path

/** Pending nominations are public but not yet moderated. */
export const isIndexable = (n: { status: NominationStatus }) =>
  n.status !== 'pending' && n.status !== 'rejected'

export const nominationTitle = (n: NominationDetail) => n.metadata.title || n.doi || 'Nomination'

export function nominationDescription(n: NominationDetail): string {
  const kind = VERIFICATION_CONFIG[n.verificationType].short.toLowerCase()
  return truncate(
    `Nominated for ${kind}: ${formatReference(n.metadata)}. ${plainText(n.justification)}`,
    DESCRIPTION_MAX,
  )
}

function plainText(markdown: string): string {
  return markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s.,;:]+$/, '')}…`
}
