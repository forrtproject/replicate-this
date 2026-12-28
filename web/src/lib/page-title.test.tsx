import { render } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { homepage } from '../../package.json'
import { usePageTitle } from './page-title'

function Page({ title, description }: { title?: string; description?: string }) {
  usePageTitle(title, description)
  return null
}
const canonical = () => document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]')
const robots = () => document.head.querySelectorAll('meta[name="robots"]')

beforeEach(() => {
  document.head.innerHTML = '<meta name="description" content="old">'
  window.history.replaceState(null, '', `${import.meta.env.BASE_URL}guidelines?x=1`)
})

it('swaps tags when moving between public and private pages', () => {
  const { rerender } = render(<Page title="Guidelines" description="How to" />)
  expect(document.title).toBe('Guidelines | Replicate This')
  expect(canonical()[0].href).toBe(`${homepage}/guidelines`)
  expect(robots()).toHaveLength(0)

  rerender(<Page title="Dashboard" />)
  expect(canonical()).toHaveLength(0)
  expect(robots()).toHaveLength(1)

  rerender(<Page title="Guidelines" description="How to" />)
  expect(canonical()).toHaveLength(1)
  expect(robots()).toHaveLength(0)
})
