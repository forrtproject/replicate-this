import { describe, it, expect } from 'vitest'
import { parseFloraResponse } from './flora'

const attempt = { doi: '10.1/r', title: 'A replication', authors: [{ given: 'Jo', family: 'Li' }], journal: 'J', year: 2012, outcome: 'failed' }

describe('parseFloraResponse', () => {
  it('reads a paper FLoRA does not know as having no attempts', () => {
    expect(parseFloraResponse({ results: { '10.1/x': null } })).toEqual([])
  })

  it('combines replications and reproductions, newest first', () => {
    const out = parseFloraResponse({
      results: {
        '10.1/x': {
          record: {
            replications: [attempt],
            reproductions: [{ ...attempt, doi: null, url: 'https://osf.io/x', year: 2020, outcome: 'cannot_be_determined' }],
          },
        },
      },
    })
    expect(out.map((a) => [a.type, a.year, a.outcome, a.url])).toEqual([
      ['reproduction', '2020', 'cannot be determined', 'https://osf.io/x'],
      ['replication', '2012', 'failed', 'https://doi.org/10.1/r'],
    ])
    expect(out[1].authors).toEqual(['Li, Jo'])
  })

  it('never passes on a link that is not http(s)', () => {
    const out = parseFloraResponse({
      results: { x: { record: { replications: [{ ...attempt, doi: null, url: 'javascript:alert(1)' }] } } },
    })
    expect(out[0].url).toBeNull()
  })

  it('rejects an error body instead of reading it as "no attempts"', () => {
    expect(() => parseFloraResponse({ error: 'No DOIs provided' })).toThrow()
  })
})
