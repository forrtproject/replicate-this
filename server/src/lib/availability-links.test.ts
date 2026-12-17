import { describe, it, expect } from 'vitest'
import { parseAvailabilityLinks } from './availability-links'

describe('parseAvailabilityLinks', () => {
  it('keeps several links per item, dropping blanks, duplicates and unticked items', () => {
    expect(
      parseAvailabilityLinks(
        { open_data: ['https://a.org', ' ', 'https://b.org', 'https://a.org'], open_code: ['https://c.org'] },
        ['open_data'],
      ),
    ).toEqual({ open_data: ['https://a.org', 'https://b.org'] })
  })

  it('accepts the single string older clients send', () => {
    expect(parseAvailabilityLinks({ open_data: 'https://a.org' }, ['open_data'])).toEqual({
      open_data: ['https://a.org'],
    })
  })

  it('rejects non-http links and too many links', () => {
    expect(() => parseAvailabilityLinks({ open_code: ['https://a.org', 'javascript:x'] }, ['open_code'])).toThrow(/open code/)
    const many = Array.from({ length: 11 }, (_, i) => `https://a.org/${i}`)
    expect(() => parseAvailabilityLinks({ open_code: many }, ['open_code'])).toThrow(/at most 10/)
  })
})
