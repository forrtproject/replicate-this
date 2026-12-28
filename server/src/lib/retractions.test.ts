import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'

const data = {
  retractions: { '10.1/Gone': '10.1/notice', '10.1/nolink': 'unavailable' },
  concerns: { '10.1/worry': '10.1/eoc', '10.1/gone': '10.1/older-eoc' },
}
const ok = (body: unknown) => new Response(JSON.stringify(body))
const fetchMock = vi.fn()

let fetchNotice: typeof import('./retractions').fetchNotice

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  ;({ fetchNotice } = await import('./retractions'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('fetchNotice', () => {
  it('finds retractions and concerns, a retraction taking precedence', async () => {
    fetchMock.mockResolvedValue(ok(data))
    expect(await fetchNotice('10.1/gone')).toEqual({ kind: 'retraction', url: 'https://doi.org/10.1/notice' })
    expect(await fetchNotice('10.1/worry')).toEqual({ kind: 'concern', url: 'https://doi.org/10.1/eoc' })
    expect(await fetchNotice('10.1/fine')).toBeNull()
  })

  it('reports a retraction whose notice has no DOI, without a link', async () => {
    fetchMock.mockResolvedValue(ok(data))
    expect(await fetchNotice('10.1/nolink')).toEqual({ kind: 'retraction', url: null })
  })

  it('downloads the list once for concurrent lookups', async () => {
    fetchMock.mockResolvedValue(ok(data))
    await Promise.all([fetchNotice('10.1/a'), fetchNotice('10.1/b')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps answering from the old list when a refresh fails', async () => {
    fetchMock.mockResolvedValueOnce(ok(data)).mockRejectedValue(new Error('down'))
    await fetchNotice('10.1/gone')
    vi.advanceTimersByTime(25 * 60 * 60_000)
    expect((await fetchNotice('10.1/gone'))?.kind).toBe('retraction')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fails rather than reading a missing or malformed list as "not retracted"', async () => {
    fetchMock.mockResolvedValue(ok({ retractions: {}, concerns: {} }))
    await expect(fetchNotice('10.1/gone')).rejects.toThrow()
  })

  it('does not download again right after a failure, then recovers', async () => {
    fetchMock.mockRejectedValueOnce(new Error('down')).mockResolvedValue(ok(data))
    await expect(fetchNotice('10.1/gone')).rejects.toThrow()
    await expect(fetchNotice('10.1/gone')).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(11 * 60_000)
    expect((await fetchNotice('10.1/gone'))?.kind).toBe('retraction')
  })
})
