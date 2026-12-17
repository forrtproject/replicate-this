import { describe, expect, it } from 'vitest'
import { linkText, toLinkLists } from './links'

describe('toLinkLists', () => {
  it('reads both the old single link and the list form', () => {
    expect(toLinkLists({ open_data: 'https://a.org', open_code: ['https://b.org', 'https://c.org'], open_access: '' })).toEqual({
      open_data: ['https://a.org'],
      open_code: ['https://b.org', 'https://c.org'],
      open_access: [],
    })
    expect(toLinkLists(undefined)).toEqual({})
  })
})

describe('linkText', () => {
  it('drops the scheme and shortens long addresses', () => {
    expect(linkText('https://www.osf.io/abc/')).toBe('osf.io/abc')
    expect(linkText(`https://example.org/${'x'.repeat(60)}`)).toHaveLength(40)
  })
})
