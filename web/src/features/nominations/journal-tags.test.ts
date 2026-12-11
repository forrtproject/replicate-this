import { describe, expect, it } from 'vitest'
import { matchJournalTags, type JournalTagInput } from './journal-tags'

const keys = (n: JournalTagInput) => matchJournalTags(n).map((t) => t.key)

describe('matchJournalTags', () => {
  it('always includes R2', () => {
    expect(
      keys({ discipline: 'Other', verificationType: 'replication', availability: [] }),
    ).toEqual(['R2'])
  })

  it('adds JRR when a reproduction is wanted', () => {
    expect(
      keys({ discipline: 'Sociology', verificationType: 'reproduction', availability: [] }),
    ).toEqual(['R2', 'JRR'])
    expect(
      keys({ discipline: 'Sociology', verificationType: 'both', availability: [] }),
    ).toEqual(['R2', 'JRR'])
  })

  it('adds JCRE for economics regardless of type', () => {
    expect(
      keys({ discipline: 'Economics', verificationType: 'replication', availability: [] }),
    ).toContain('JCRE')
  })

  it('adds RC only when computational research is flagged', () => {
    expect(
      keys({
        discipline: 'Other',
        verificationType: 'replication',
        availability: [],
        computationalResearch: true,
      }),
    ).toEqual(['R2', 'RC'])
    expect(
      keys({ discipline: 'Other', verificationType: 'replication', availability: ['open_code'] }),
    ).toEqual(['R2'])
  })

  it('adds RX only when experimental research is flagged', () => {
    expect(
      keys({
        discipline: 'Psychology',
        verificationType: 'replication',
        availability: [],
        experimentalResearch: true,
      }),
    ).toEqual(['R2', 'RX'])
    // Experimental discipline alone no longer implies RX — the flag is required.
    expect(
      keys({ discipline: 'Psychology', verificationType: 'replication', availability: [] }),
    ).toEqual(['R2'])
  })

  it('stacks every qualifying tag', () => {
    expect(
      keys({
        discipline: 'Economics',
        verificationType: 'both',
        availability: [],
        computationalResearch: true,
      }),
    ).toEqual(['R2', 'JRR', 'JCRE', 'RC'])
  })
})
