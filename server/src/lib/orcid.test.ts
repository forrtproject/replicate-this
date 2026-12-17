import { describe, it, expect } from 'vitest'
import { bareOrcid, verifiedEmails } from './orcid'

describe('bareOrcid', () => {
  it('reads the bare and URL forms, and rejects anything else', () => {
    expect(bareOrcid('0000-0002-1825-0097')).toBe('0000-0002-1825-0097')
    expect(bareOrcid('https://orcid.org/0000-0002-1825-0097')).toBe('0000-0002-1825-0097')
    expect(bareOrcid('nope')).toBeNull()
    expect(bareOrcid(undefined)).toBeNull()
  })
})

describe('verifiedEmails', () => {
  it('drops unverified addresses and puts the primary first', () => {
    expect(
      verifiedEmails({
        email: [
          { email: 'Second@example.org', verified: true, primary: false },
          { email: 'victim@example.org', verified: false, primary: false },
          { email: 'main@example.org', verified: true, primary: true },
        ],
      }),
    ).toEqual(['main@example.org', 'second@example.org'])
  })

  it('survives an empty or malformed record', () => {
    expect(verifiedEmails({ email: [] })).toEqual([])
    expect(verifiedEmails(null)).toEqual([])
    expect(verifiedEmails({ email: 'x' })).toEqual([])
  })
})
