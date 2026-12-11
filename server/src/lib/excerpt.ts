/**
 * A short plain-text excerpt of a Markdown comment: links become their text,
 * emphasis, code and quote markers are dropped, whitespace is collapsed, and
 * long text is cut at a word boundary with an ellipsis.
 */
export function excerpt(markdown: string, max: number): string {
  const plain = markdown
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // [text](url) -> text
    .replace(/^\s{0,3}(>|[-*+]|\d+\.)\s+/gm, '') // quote and list markers
    .replace(/[*`~]+/g, '') // emphasis, code and strikethrough markers
    .replace(/(^|[^\p{L}\p{N}])_+|_+(?=$|[^\p{L}\p{N}])/gu, '$1') // _emphasis_ without mangling study_a
    .replace(/\s+/g, ' ')
    .trim()
  const chars = [...plain]
  if (chars.length <= max) return plain
  const cut = chars.slice(0, max).join('')
  const space = cut.lastIndexOf(' ')
  return `${(space > cut.length * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}
