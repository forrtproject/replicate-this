import { useEffect } from 'react'
import { canonicalUrl, fullTitle } from './seo'

/** Fired after a page sets its title, so the route announcer can read it out. */
export const TITLE_EVENT = 'rt:title'

/**
 * Sets the browser tab title for the current page ("Nominate a study |
 * Replicate This"). Pass undefined while the page's data is still loading;
 * the title is set, and announced, once it is known.
 * A page with no description is kept out of search engines.
 */
export function usePageTitle(title: string | undefined, description?: string) {
  useEffect(() => {
    if (title === undefined) return
    document.title = fullTitle(title)
    syncHead(description)
    window.dispatchEvent(new Event(TITLE_EVENT))
  }, [title, description])
}

function syncHead(description: string | undefined) {
  document.head.querySelectorAll('link[rel="canonical"], meta[name="robots"]').forEach((el) => el.remove())
  if (description === undefined) {
    document.head.append(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }))
    return
  }
  document.head.querySelector('meta[name="description"]')?.setAttribute('content', description)
  const path = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1)
  document.head.append(
    Object.assign(document.createElement('link'), { rel: 'canonical', href: canonicalUrl(path) }),
  )
}
