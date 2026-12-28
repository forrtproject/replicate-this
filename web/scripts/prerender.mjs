import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'vite'

const CONCURRENCY = 5
const ATTEMPTS = 3
const root = path.resolve(import.meta.dirname, '..')
const dist = path.join(root, 'dist')

const origin = process.env.VITE_API_ORIGIN?.replace(/\/$/, '')
if (!origin) throw new Error('Set VITE_API_ORIGIN to the API the pages should be built from.')

async function get(route) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${origin}/api${route}`, { signal: AbortSignal.timeout(15_000) })
      // Removed or hidden since the list was fetched.
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      if (attempt === ATTEMPTS) throw new Error(`GET ${route} failed`, { cause: err })
      await new Promise((r) => setTimeout(r, attempt * 1000))
    }
  }
}

const nominations = (await get('/nominations'))?.nominations ?? []
// Failing keeps the live site up; publishing would drop every study page.
if (nominations.length === 0) throw new Error('The API returned no nominations.')

const details = []
for (let i = 0; i < nominations.length; i += CONCURRENCY) {
  const batch = nominations.slice(i, i + CONCURRENCY)
  details.push(...(await Promise.all(batch.map((n) => get(`/nominations/${n.id}`)))))
}

const docs = {}
for (const name of ['/nomination-guidelines.md', '/code-of-conduct.md']) {
  docs[name] = await readFile(path.join(root, 'public', name), 'utf8')
}

process.env.NODE_ENV = 'production'
const vite = await createServer({
  root,
  mode: 'production',
  appType: 'custom',
  cacheDir: 'node_modules/.vite-prerender',
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { renderSite } = await vite.ssrLoadModule('/src/prerender.tsx')
  const files = await renderSite({
    template: await readFile(path.join(dist, 'index.html'), 'utf8'),
    nominations,
    details: details.filter(Boolean).map((d) => d.nomination),
    docs,
  })
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dist, name)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, content)
  }
  console.log(`Prerendered ${Object.keys(files).length} files.`)
} finally {
  await vite.close()
}
