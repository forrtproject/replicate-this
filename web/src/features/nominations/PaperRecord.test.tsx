import { afterEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { PaperRecord, PaperRecordNotice } from './PaperRecord'
import * as pubpeerApi from './pubpeer'

const thread = { comments: 1, statcheck: 'none', url: 'https://pubpeer.com/publications/ABC' }
const retraction = { kind: 'retraction', url: 'https://doi.org/10.1234/notice' }

function show(ui: React.ReactNode, answers: { notice?: unknown; thread?: unknown }) {
  vi.spyOn(api, 'get').mockImplementation(async () => {
    if (!('notice' in answers)) throw new Error('down')
    return { notice: answers.notice } as never
  })
  const pubpeer = vi.spyOn(pubpeerApi, 'fetchPubPeer').mockImplementation(async () => {
    if (!('thread' in answers)) throw new Error('down')
    return answers.thread as never
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return { pubpeer, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('PaperRecord', () => {
  it('links the retraction notice and the PubPeer thread', async () => {
    show(<PaperRecord doi="10.1234/x" />, { notice: retraction, thread })
    expect((await screen.findByText('Read the notice')).getAttribute('href')).toBe(retraction.url)
    expect((await screen.findByText('1 comment on PubPeer')).getAttribute('href')).toBe(thread.url)
  })

  it('never reads a failed check as a clean record', async () => {
    show(<PaperRecord doi="10.1234/x" />, { thread })
    expect(await screen.findByText(/couldn’t be checked/)).toBeTruthy()
    expect(screen.queryByText(/No retraction/)).toBeNull()
    expect(await screen.findByText('1 comment on PubPeer')).toBeTruthy()
  })

  it('still shows the retraction when PubPeer fails', async () => {
    show(<PaperRecord doi="10.1234/x" />, { notice: retraction })
    expect(await screen.findByText(/PubPeer couldn’t be reached/)).toBeTruthy()
    expect(await screen.findByText(/has been retracted/)).toBeTruthy()
  })

  it('labels automated Statcheck comments', async () => {
    show(<PaperRecord doi="10.1234/x" />, { notice: null, thread: { ...thread, statcheck: 'all' } })
    expect(await screen.findByText('1 automated Statcheck comment on PubPeer')).toBeTruthy()
    cleanup()
    show(<PaperRecord doi="10.1234/x" />, { notice: null, thread: { ...thread, comments: 2, statcheck: 'some' } })
    expect((await screen.findByText('2 comments on PubPeer')).parentElement?.textContent).toBe(
      '2 comments on PubPeer, including an automated Statcheck comment',
    )
  })

  it('offers a PubPeer search when there are no comments', async () => {
    show(<PaperRecord doi="10.1234/x" />, { notice: null, thread: null })
    expect((await screen.findByText('Look it up on PubPeer')).getAttribute('href')).toBe(
      'https://pubpeer.com/search?q=10.1234%2Fx',
    )
  })
})

describe('PaperRecordNotice', () => {
  it('stays silent when nothing is listed', async () => {
    const { pubpeer, container } = show(<PaperRecordNotice doi="10.1234/x" />, { notice: null, thread: null })
    await waitFor(() => expect(pubpeer).toHaveBeenCalled())
    expect(container.innerHTML).toBe('')
  })

  it('warns about a retraction without blocking the nomination', async () => {
    show(<PaperRecordNotice doi="10.1234/x" />, { notice: retraction, thread: null })
    expect(await screen.findByText(/has been retracted/)).toBeTruthy()
    expect(screen.getByText(/You can still nominate it/)).toBeTruthy()
  })
})
