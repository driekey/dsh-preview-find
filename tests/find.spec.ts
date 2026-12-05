/**
 * Behavior of the search itself: what counts as one searchable block, how a
 * query compiles, and where a match lands in the document.
 */
import { describe, expect, it } from 'vitest'
import { compilePattern, findRanges, textBlocks } from '../src/client/find.ts'

/** Mount one preview body with the given inline markup. */
function body(html: string): HTMLElement {
  document.body.innerHTML = `<div data-textpreview-body>${html}</div>`
  const element = document.querySelector<HTMLElement>('[data-textpreview-body]')
  if (element === null) throw new Error('fixture body missing')
  return element
}

/** Read the text a match covers. */
function matched(range: Range): string {
  return range.toString()
}

describe('compilePattern', () => {
  it('returns nothing for an empty query', () => {
    expect(compilePattern('', { regex: false, caseSensitive: true })).toBeUndefined()
  })

  it('treats a literal query as text, not as a pattern', () => {
    const pattern = compilePattern('a.b*c', { regex: false, caseSensitive: true })
    expect(pattern?.source).toBe('a\\.b\\*c')
    expect(pattern?.flags).toBe('g')
  })

  it('keeps case sensitivity as an explicit option', () => {
    expect(compilePattern('Needle', { regex: false, caseSensitive: false })?.flags).toBe('gi')
  })

  it('passes a regular expression through unchanged', () => {
    expect(compilePattern('\\d+', { regex: true, caseSensitive: true })?.source).toBe('\\d+')
  })

  it('reports a pattern the reader cannot compile', () => {
    expect(() => compilePattern('[', { regex: true, caseSensitive: true })).toThrow(SyntaxError)
  })
})

describe('textBlocks', () => {
  it('joins inline runs into the block that holds them', () => {
    const blocks = textBlocks(body('<p>one <strong>bold</strong> end</p>'))
    expect(blocks.map(block => block.text)).toEqual(['one bold end'])
  })

  it('starts a new block at a block-level element', () => {
    const blocks = textBlocks(body('<p>first</p><p>second</p>'))
    expect(blocks.map(block => block.text)).toEqual(['first', 'second'])
  })

  it('keeps inline siblings inside one block', () => {
    const blocks = textBlocks(body('<p><span>a</span><span>b</span></p>'))
    expect(blocks.map(block => block.text)).toEqual(['ab'])
  })

  it('ignores markup support elements', () => {
    const blocks = textBlocks(body('<p>kept</p><script>ignored</script><style>.x{}</style>'))
    expect(blocks.map(block => block.text)).toEqual(['kept'])
  })
})

describe('findRanges', () => {
  it('finds literal matches in document order', () => {
    const root = body('<p>alpha beta</p><p>beta gamma</p>')
    const pattern = compilePattern('beta', { regex: false, caseSensitive: true })
    const ranges = findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false })
    expect(ranges.map(matched)).toEqual(['beta', 'beta'])
  })

  it('matches across an inline boundary inside one block', () => {
    const root = body('<p>al<strong>pha</strong></p>')
    const pattern = compilePattern('alpha', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false }).map(matched)).toEqual(['alpha'])
  })

  it('never matches across a block boundary', () => {
    const root = body('<p>al</p><p>pha</p>')
    const pattern = compilePattern('alpha', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false })).toEqual([])
  })

  it('honors case sensitivity', () => {
    const root = body('<p>Alpha</p>')
    const sensitive = compilePattern('alpha', { regex: false, caseSensitive: true })
    const insensitive = compilePattern('alpha', { regex: false, caseSensitive: false })
    expect(findRanges(textBlocks(root), sensitive!, { limit: 100, wholeWord: false })).toEqual([])
    expect(findRanges(textBlocks(root), insensitive!, { limit: 100, wholeWord: false }).map(matched)).toEqual(['Alpha'])
  })

  it('runs a regular expression per block', () => {
    const root = body('<p>a1 b2</p><p>c3</p>')
    const pattern = compilePattern('[a-z]\\d', { regex: true, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false }).map(matched)).toEqual(['a1', 'b2', 'c3'])
  })

  it('stops at the match limit', () => {
    const root = body('<p>x x x x x</p>')
    const pattern = compilePattern('x', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 3, wholeWord: false })).toHaveLength(3)
  })

  it('keeps only standalone matches when whole words are required', () => {
    const root = body('<p>cat concat cats cat_x</p>')
    const pattern = compilePattern('cat', { regex: false, caseSensitive: true })
    const all = findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false })
    const whole = findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: true })
    expect(all.map(matched)).toEqual(['cat', 'cat', 'cat', 'cat'])
    expect(whole.map(matched)).toEqual(['cat'])
  })

  it('treats a match at a block edge as a whole word', () => {
    const root = body('<p>cat</p><p>cats</p>')
    const pattern = compilePattern('cat', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: true }).map(matched)).toEqual(['cat'])
  })

  it('applies whole words to scripts without spaces between words', () => {
    const root = body('<p>搜索 搜索引擎</p>')
    const pattern = compilePattern('搜索', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: true }).map(matched)).toEqual(['搜索'])
  })

  it('applies whole words to regular expressions', () => {
    const root = body('<p>cat category</p>')
    const pattern = compilePattern('c.t', { regex: true, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false }).map(matched)).toEqual(['cat', 'cat'])
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: true }).map(matched)).toEqual(['cat'])
  })

  it('does not loop on a pattern that can match nothing', () => {
    const root = body('<p>abc</p>')
    const pattern = compilePattern('z*', { regex: true, caseSensitive: true })
    expect(() => findRanges(textBlocks(root), pattern!, { limit: 10, wholeWord: false })).not.toThrow()
    expect(findRanges(textBlocks(root), pattern!, { limit: 10, wholeWord: false })).toEqual([])
  })

  it('finds nothing outside the searched body', () => {
    document.body.innerHTML = '<p>outside</p><div data-textpreview-body><p>inside</p></div>'
    const root = document.querySelector<HTMLElement>('[data-textpreview-body]')!
    const pattern = compilePattern('outside', { regex: false, caseSensitive: true })
    expect(findRanges(textBlocks(root), pattern!, { limit: 100, wholeWord: false })).toEqual([])
  })
})
