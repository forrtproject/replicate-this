import { renderToString } from 'react-dom/server'
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ToastProvider } from '@/components/ui/Toaster'
import { setSnapshot, SNAPSHOT_ID, type Snapshot } from '@/lib/snapshot'
import {
  canonicalUrl,
  fullTitle,
  isIndexable,
  nominationDescription,
  nominationTitle,
  PAGES,
  SITE_NAME,
} from '@/lib/seo'
import type { NominationDetail, NominationSummary } from '@/types'
import { routes } from './routes'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '')

export interface SiteData {
  /** The built index.html. */
  template: string
  nominations: NominationSummary[]
  details: NominationDetail[]
  docs: Record<string, string>
}

interface Page {
  path: string
  title: string
  description: string
  snapshot: Snapshot
  jsonLd: object[]
}

/** Every file to write into dist, keyed by its path there. */
export async function renderSite(data: SiteData): Promise<Record<string, string>> {
  const { template, docs } = data
  const nominations = data.nominations.filter(isIndexable).map(withoutNominator)
  const details = data.details
    .filter(isIndexable)
    .map((n) => ({ ...withoutNominator(n), slackChannelName: '' }))

  const pages: Page[] = [
    { ...PAGES.nominations, snapshot: { list: { nominations } }, jsonLd: [websiteLd()] },
    { ...PAGES.guidelines, snapshot: { docs }, jsonLd: [] },
    { ...PAGES.codeOfConduct, snapshot: { docs }, jsonLd: [] },
    ...details.map((n) => ({
      path: `/nominations/${n.id}`,
      title: nominationTitle(n),
      description: nominationDescription(n),
      snapshot: { detail: { nomination: n } },
      jsonLd: nominationLd(n),
    })),
  ]

  const files: Record<string, string> = {}
  for (const page of pages) files[`${page.path.slice(1)}.html`] = await renderPage(template, page)

  files['index.html'] = files['nominations.html']
  // GitHub Pages serves 404.html for any other route; the app then takes over.
  files['404.html'] = shell(template, SITE_NAME)
  files['nominate.html'] = shell(template, fullTitle('Nominate a study'))
  files['sign-in.html'] = shell(template, fullTitle('Sign in'))
  files['sitemap.xml'] = sitemap(details)
  return files
}

/** Baked pages outlive account deletion, so nominators appear only in live data. */
function withoutNominator<T extends NominationSummary>(n: T): T {
  return { ...n, nominatorToken: null, nominatorName: null, nominatorLinks: {} }
}

async function renderPage(template: string, page: Page): Promise<string> {
  setSnapshot(page.snapshot)
  const url = canonicalUrl(page.path)
  const handler = createStaticHandler(routes, { basename })
  const context = await handler.query(new Request(new URL(basename + page.path, url)))
  if (context instanceof Response) throw new Error(`${page.path} redirected instead of rendering`)
  if (context.matches.at(-1)?.route.path === '*') throw new Error(`${page.path} matches no route`)

  const body = renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <StaticRouterProvider
          router={createStaticRouter(handler.dataRoutes, context)}
          context={context}
          hydrate={false}
        />
      </ToastProvider>
    </QueryClientProvider>,
  )

  const image = canonicalUrl('/images/share.png')
  const head = [
    `<link rel="canonical" href="${escapeHtml(url)}" />`,
    ...Object.entries({
      'og:type': 'website',
      'og:site_name': SITE_NAME,
      'og:title': page.title,
      'og:description': page.description,
      'og:url': url,
      'og:image': image,
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': 'Replicate This: studies worth checking twice',
    }).map(([k, v]) => `<meta property="${k}" content="${escapeHtml(v)}" />`),
    '<meta name="twitter:card" content="summary_large_image" />',
    ...page.jsonLd.map((ld) => jsonScript('application/ld+json', ld)),
  ]

  return fill(template, {
    title: fullTitle(page.title),
    description: page.description,
    head: head.join('\n    '),
    body: `<div id="root">${body}</div>\n    ${jsonScript('application/json', page.snapshot, SNAPSHOT_ID)}`,
  })
}

const shell = (template: string, title: string) =>
  fill(template, { title, head: '<meta name="robots" content="noindex" />' })

function fill(
  template: string,
  parts: { title: string; description?: string; head: string; body?: string },
): string {
  let html = replaceOnce(template, /<title>[^<]*<\/title>/, `<title>${escapeHtml(parts.title)}</title>`)
  if (parts.description !== undefined) {
    const tag = `<meta name="description" content="${escapeHtml(parts.description)}" />`
    html = replaceOnce(html, /<meta\s+name="description"[^>]*>/, tag)
  }
  html = replaceOnce(html, /<\/head>/, `  ${parts.head}\n  </head>`)
  return parts.body === undefined ? html : replaceOnce(html, /<div id="root"><\/div>/, parts.body)
}

function replaceOnce(html: string, pattern: RegExp, replacement: string): string {
  if (!pattern.test(html)) throw new Error(`index.html has nothing matching ${pattern}`)
  // A function, because "$&" in a paper title would be expanded in a string.
  return html.replace(pattern, () => replacement)
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function jsonScript(type: string, value: object, id?: string): string {
  // Escaping "<" stops user text such as "</script>" from ending the element.
  const json = JSON.stringify(value).replace(/</g, '\\u003c')
  return `<script type="${type}"${id ? ` id="${id}"` : ''}>${json}</script>`
}

function websiteLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: canonicalUrl(PAGES.nominations.path),
    description: PAGES.nominations.description,
    publisher: { '@type': 'Organization', name: 'FORRT', url: 'https://forrt.org' },
  }
}

function nominationLd(n: NominationDetail) {
  const url = canonicalUrl(`/nominations/${n.id}`)
  const paperUrl = n.doi ? `https://doi.org/${n.doi}` : n.metadata.url
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      url,
      name: nominationTitle(n),
      description: nominationDescription(n),
      dateModified: isoDate(n.lastActivityAt),
      about: {
        '@type': 'ScholarlyArticle',
        name: nominationTitle(n),
        author: n.metadata.authors.map((name) => ({ '@type': 'Person', name })),
        ...(n.metadata.publication_date && { datePublished: n.metadata.publication_date }),
        ...(n.metadata.journal && { isPartOf: { '@type': 'Periodical', name: n.metadata.journal } }),
        ...(paperUrl && { sameAs: paperUrl }),
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Nominations', item: canonicalUrl(PAGES.nominations.path) },
        { '@type': 'ListItem', position: 2, name: nominationTitle(n), item: url },
      ],
    },
  ]
}

function sitemap(details: NominationDetail[]): string {
  const entries = [
    ...Object.values(PAGES).map((p) => `<url><loc>${canonicalUrl(p.path)}</loc></url>`),
    ...details.map(
      (n) =>
        `<url><loc>${canonicalUrl(`/nominations/${n.id}`)}</loc><lastmod>${isoDate(n.lastActivityAt)}</lastmod></url>`,
    ),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${entries.join('\n  ')}
</urlset>
`
}

const isoDate = (timestamp: string) => new Date(timestamp).toISOString().slice(0, 10)
