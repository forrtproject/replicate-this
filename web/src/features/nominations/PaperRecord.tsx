import { doiCandidate, usePubPeer, useRetractionNotice, type RetractionNotice } from './api'
import type { PubPeerThread } from './pubpeer'

const LINK = 'text-brand-deep underline'

const RetractionWatchLink = () => (
  <a href="https://retractionwatch.com/" target="_blank" rel="noreferrer" className={LINK}>
    Retraction Watch
  </a>
)

function NoticeLine({ notice }: { notice: RetractionNotice }) {
  return (
    <p>
      <strong className="font-semibold text-destructive">
        {notice.kind === 'retraction' ? 'This paper has been retracted.' : 'This paper has an expression of concern.'}
      </strong>{' '}
      {notice.url && (
        <>
          <a href={notice.url} target="_blank" rel="noreferrer" className={LINK}>
            Read the notice
          </a>{' '}
        </>
      )}
      <span className="text-muted-foreground">
        (from <RetractionWatchLink />)
      </span>
    </p>
  )
}

const ThreadLink = ({ thread }: { thread: PubPeerThread }) => (
  <>
    <a href={thread.url} target="_blank" rel="noreferrer" className={LINK}>
      {thread.comments} {thread.statcheck === 'all' && 'automated Statcheck '}
      {thread.comments === 1 ? 'comment' : 'comments'} on PubPeer
    </a>
    {thread.statcheck === 'some' && ', including an automated Statcheck comment'}
  </>
)

export function PaperRecord({ doi }: { doi: string }) {
  const retraction = useRetractionNotice(doi)
  const pubpeer = usePubPeer(doi)
  const notice = retraction.data?.notice
  const thread = pubpeer.data
  return (
    <div className="space-y-1.5 text-muted-foreground">
      {notice ? (
        <div className="text-foreground">
          <NoticeLine notice={notice} />
        </div>
      ) : retraction.isLoading ? (
        <p>Checking Retraction Watch…</p>
      ) : retraction.isError ? (
        <p>
          <RetractionWatchLink /> data couldn’t be checked right now.
        </p>
      ) : (
        <p>
          No retraction or expression of concern listed by <RetractionWatchLink />.
        </p>
      )}
      {thread ? (
        <p>
          <ThreadLink thread={thread} />
        </p>
      ) : pubpeer.isLoading ? (
        <p>Checking PubPeer…</p>
      ) : (
        <p>
          {pubpeer.isError ? 'PubPeer couldn’t be reached right now.' : 'No comments found on PubPeer.'}{' '}
          <a
            href={`https://pubpeer.com/search?q=${encodeURIComponent(doi)}`}
            target="_blank"
            rel="noreferrer"
            className={LINK}
          >
            Look it up on PubPeer
          </a>
        </p>
      )}
    </div>
  )
}

export function PaperRecordNotice({ doi: raw }: { doi: string }) {
  const doi = doiCandidate(raw)
  const notice = useRetractionNotice(doi).data?.notice
  const thread = usePubPeer(doi).data
  if (!notice && !thread) return null
  return (
    <div className="mt-2 space-y-1.5 rounded-md border border-line bg-card px-3 py-2.5 text-sm">
      {notice && (
        <>
          <NoticeLine notice={notice} />
          <p>You can still nominate it: say below why it is worth replicating.</p>
        </>
      )}
      {thread && (
        <p>
          This paper has <ThreadLink thread={thread} />.
        </p>
      )}
    </div>
  )
}
