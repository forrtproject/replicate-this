import { describe, it, expect } from 'vitest'
import { excerpt } from './excerpt'

describe('excerpt', () => {
  it('keeps short text as it is', () => {
    expect(excerpt('Is the plan to keep that manipulation?', 100)).toBe(
      'Is the plan to keep that manipulation?',
    )
  })

  it('strips Markdown so the excerpt reads as plain text', () => {
    expect(excerpt('> See **the** [RRR protocol](https://osf.io/x) and `code`', 100)).toBe(
      'See the RRR protocol and code',
    )
  })

  it('cuts long text at a word boundary with an ellipsis', () => {
    const out = excerpt('one two three four five six seven eight nine ten', 20)
    expect(out).toBe('one two three four…')
  })

  it('keeps underscores inside identifiers and does not split surrogate pairs', () => {
    expect(excerpt('Compare _study_a_ with study_b', 100)).toBe('Compare study_a with study_b')
    expect(excerpt('ab 🧪cd', 4)).toBe('ab 🧪…')
  })
})
