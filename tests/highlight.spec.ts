/**
 * Behavior of match painting: both registry names carry the current search,
 * and a later control takes them over from an earlier one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { claimMatches, clearMatches, paintMatches } from '../src/client/highlight.ts'

/** One registered highlight, as the fake registry receives it. */
type FakeHighlight = { readonly ranges: readonly Range[] }

/** The fake registry installed on `CSS` while a test runs. */
const registry = new Map<string, unknown>()

beforeEach(() => {
  registry.clear()
  vi.stubGlobal('CSS', {
    highlights: {
      set: (name: string, value: unknown) => { registry.set(name, value) },
      delete: (name: string) => { registry.delete(name) },
    },
  })
  vi.stubGlobal('Highlight', class {
    readonly ranges: readonly Range[]
    constructor(...ranges: Range[]) { this.ranges = ranges }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

/** Build two detached ranges standing in for matches. */
function ranges(): Range[] {
  const doc = document.implementation.createHTMLDocument('matches')
  const first = doc.createRange()
  const second = doc.createRange()
  first.selectNodeContents(doc.body)
  second.selectNodeContents(doc.body)
  return [first, second]
}

describe('paintMatches', () => {
  it('registers every match and the active one separately', () => {
    const token = claimMatches()
    const matches = ranges()
    paintMatches(token, matches, 1)
    expect((registry.get('preview-find') as FakeHighlight).ranges).toHaveLength(2)
    expect((registry.get('preview-find-current') as FakeHighlight).ranges[0]).toBe(matches[1])
  })

  it('drops the active name when the search has no match left', () => {
    const token = claimMatches()
    paintMatches(token, ranges(), 0)
    paintMatches(token, [], 0)
    expect(registry.has('preview-find-current')).toBe(false)
    expect((registry.get('preview-find') as FakeHighlight).ranges).toHaveLength(0)
  })

  it('does nothing where the browser has no highlight API', () => {
    vi.unstubAllGlobals()
    expect(() => { paintMatches(claimMatches(), ranges(), 0) }).not.toThrow()
  })
})

describe('clearMatches', () => {
  it('removes both names for the owning control', () => {
    const token = claimMatches()
    paintMatches(token, ranges(), 0)
    clearMatches(token)
    expect(registry.size).toBe(0)
  })

  it('leaves a newer control’s marks alone', () => {
    const first = claimMatches()
    paintMatches(first, ranges(), 0)
    const second = claimMatches()
    paintMatches(second, ranges(), 0)
    clearMatches(first)
    expect(registry.has('preview-find')).toBe(true)
    clearMatches(second)
    expect(registry.size).toBe(0)
  })

  it('survives a second call', () => {
    const token = claimMatches()
    paintMatches(token, ranges(), 0)
    clearMatches(token)
    expect(() => { clearMatches(token) }).not.toThrow()
  })
})
