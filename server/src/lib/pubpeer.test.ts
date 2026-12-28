import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { parsePubPeerResponse } from './pubpeer'

const hit = {
  id: '10.1/X',
  total_comments: 3,
  users: 'Peer 1, Peer 2',
  url: 'https://pubpeer.com/publications/ABC123',
}

describe('parsePubPeerResponse', () => {
  it('returns the comment count and thread for the paper', () => {
    expect(parsePubPeerResponse({ feedbacks: [hit] }, '10.1/x')).toEqual({
      comments: 3,
      statcheck: 'none',
      url: hit.url,
    })
  })

  it('reads a paper PubPeer does not know as having no comments', () => {
    expect(parsePubPeerResponse({ feedbacks: [] }, '10.1/x')).toBeNull()
    expect(parsePubPeerResponse({ feedbacks: [{ ...hit, total_comments: 0 }] }, '10.1/x')).toBeNull()
  })

  it('leaves out FORRT’s own comments', () => {
    expect(parsePubPeerResponse({ feedbacks: [{ ...hit, users: 'Peer 1, forrt' }] }, '10.1/x')?.comments).toBe(2)
    expect(parsePubPeerResponse({ feedbacks: [{ ...hit, total_comments: 2, users: 'FORRT' }] }, '10.1/x')).toBeNull()
  })

  it('tells threads with only Statcheck’s automated comments from mixed ones', () => {
    const statcheck = (users: string) => parsePubPeerResponse({ feedbacks: [{ ...hit, users }] }, '10.1/x')?.statcheck
    expect(statcheck('Statcheck')).toBe('all')
    expect(statcheck('Statcheck, FORRT')).toBe('all')
    expect(statcheck('Statcheck, Peer 1')).toBe('some')
  })

  it('rejects error bodies and links that leave PubPeer', () => {
    expect(() => parsePubPeerResponse({ status: 'bad' }, '10.1/x')).toThrow()
    for (const url of ['javascript:alert(1)', 'https://evil.example/publications/ABC', 'http://pubpeer.com/publications/ABC']) {
      expect(() => parsePubPeerResponse({ feedbacks: [{ ...hit, url }] }, '10.1/x')).toThrow()
    }
  })
})

describe('fetchPubPeer', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetModules()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('stops asking until the rate limit has passed', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '30' } }))
      .mockResolvedValue(new Response(JSON.stringify({ feedbacks: [hit] })))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchPubPeer } = await import('./pubpeer')
    await expect(fetchPubPeer('10.1/x')).rejects.toThrow()
    await expect(fetchPubPeer('10.1/x')).rejects.toThrow()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(31_000)
    expect((await fetchPubPeer('10.1/x'))?.comments).toBe(3)
  })
})
