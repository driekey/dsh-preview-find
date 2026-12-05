/**
 * Text search over a preview's rendered contents.
 *
 * One searchable unit is a *block*: consecutive text nodes between two
 * block-level elements, judged by the computed `display` of their ancestors.
 * Concatenating a block's text before matching lets a term cross inline
 * boundaries — a `<strong>` or a link inside a paragraph — while a block
 * boundary still stops a match, so a pattern never spans two paragraphs.
 */

/** One text node's slice of its block's concatenated text. */
export interface TextRun {
  readonly node: Text
  /** Index of the run's first character in the block's text. */
  readonly start: number
  /** Number of characters the run contributes. */
  readonly length: number
}

/** One block's concatenated text and the runs that compose it. */
export interface TextBlock {
  readonly text: string
  readonly runs: readonly TextRun[]
}

/** Display values that keep an element inside its parent's block. */
const INLINE_DISPLAY = new Set([
  'inline', 'inline-block', 'inline-flex', 'inline-grid', 'inline-table', 'contents',
  'ruby', 'ruby-base', 'ruby-text', 'ruby-base-container', 'ruby-text-container',
])

/** Elements whose text is markup support, not document content. */
const NON_CONTENT = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'])

/** `NodeFilter.SHOW_TEXT` without relying on a document-scoped global. */
const SHOW_TEXT = 4

/**
 * Resolve the block an element's text belongs to.
 * @param element - element holding a text node.
 * @param root - element the search is confined to.
 * @param cache - per-element answers for one collection pass.
 * @returns the nearest block-level ancestor, or `root` at or above it.
 */
function blockOf(element: Element, root: Element, cache: Map<Element, Element>): Element {
  const cached = cache.get(element)
  if (cached !== undefined) return cached
  const display = element.ownerDocument.defaultView?.getComputedStyle(element).display ?? 'block'
  const parent = element.parentElement
  const block = element !== root && parent !== null && INLINE_DISPLAY.has(display)
    ? blockOf(parent, root, cache)
    : element
  cache.set(element, block)
  return block
}

/**
 * Collect the searchable blocks under a root, in document order.
 * @param root - the preview body whose rendered text is searched.
 * @returns one entry per run of consecutive text nodes inside one block.
 */
export function textBlocks(root: HTMLElement): TextBlock[] {
  const doc = root.ownerDocument
  const walker = doc.createTreeWalker(root, SHOW_TEXT)
  const cache = new Map<Element, Element>()
  const blocks: TextBlock[] = []
  let block: Element | undefined
  let text = ''
  let runs: TextRun[] = []
  const flush = (): void => {
    if (text !== '') blocks.push({ text, runs })
    text = ''
    runs = []
  }
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement
    if (parent === null || NON_CONTENT.has(parent.tagName)) continue
    const owner = blockOf(parent, root, cache)
    if (owner !== block) {
      flush()
      block = owner
    }
    const value = (node as Text).data
    if (value === '') continue
    runs.push({ node: node as Text, start: text.length, length: value.length })
    text += value
  }
  flush()
  return blocks
}

/** How a typed query becomes a pattern. */
export interface FindOptions {
  /** Treat the query as a regular expression instead of literal text. */
  readonly regex: boolean
  /** Match upper and lower case as written. */
  readonly caseSensitive: boolean
}

/**
 * Compile a query into a global pattern.
 * @param query - the text or regular expression the reader typed.
 * @param options - literal-versus-regex and case sensitivity.
 * @returns the pattern, or `undefined` for an empty query.
 * @throws {SyntaxError} when a regular-expression query does not compile.
 */
export function compilePattern(query: string, options: FindOptions): RegExp | undefined {
  if (query === '') return undefined
  const source = options.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(source, options.caseSensitive ? 'g' : 'gi')
}

/**
 * Locate one character offset inside a block.
 * @param block - the block holding the offset.
 * @param offset - character offset from the block's first character.
 * @returns the text node and the offset inside it, or `undefined` outside the block.
 */
function locate(block: TextBlock, offset: number): { readonly node: Text; readonly offset: number } | undefined {
  for (const run of block.runs) {
    if (offset >= run.start && offset < run.start + run.length) {
      return { node: run.node, offset: offset - run.start }
    }
  }
  return undefined
}

/**
 * Build a document range for one match inside a block.
 * @param block - the block holding the match.
 * @param start - offset of the match's first character.
 * @param end - offset just past the match's last character.
 * @returns the range, or `undefined` when the match falls outside the block's text runs.
 */
function rangeIn(block: TextBlock, start: number, end: number): Range | undefined {
  const first = block.runs[0]
  if (first === undefined || end <= start) return undefined
  const from = locate(block, start)
  const to = locate(block, end - 1)
  if (from === undefined || to === undefined) return undefined
  const range = first.node.ownerDocument.createRange()
  range.setStart(from.node, from.offset)
  range.setEnd(to.node, to.offset + 1)
  return range
}

/** A letter, a number, or an underscore, in any script. */
const WORD_CHARACTER = /[\p{L}\p{N}_]/u

/**
 * Whether one character continues a word.
 * @param character - the character, or `undefined` past a block's edge.
 * @returns true for a letter, number, or underscore; block edges are not words.
 */
function isWordCharacter(character: string | undefined): boolean {
  return character !== undefined && WORD_CHARACTER.test(character)
}

/**
 * Whether a match stands on its own inside its block's text.
 * @param text - the block's concatenated text.
 * @param start - offset of the match's first character.
 * @param end - offset just past the match's last character.
 * @returns true when neither neighbor continues a word.
 */
function isWholeWord(text: string, start: number, end: number): boolean {
  return !isWordCharacter(text[start - 1]) && !isWordCharacter(text[end])
}

/** How much of a document one search reports. */
export interface FindScope {
  /** Maximum number of ranges to collect. */
  readonly limit: number
  /** Keep only matches whose neighbors do not continue a word. */
  readonly wholeWord: boolean
}

/**
 * Collect every match of one pattern, in document order.
 * @param blocks - blocks from {@link textBlocks}.
 * @param pattern - compiled query; its own `g` flag is optional.
 * @param scope - how many matches to collect, and whether they must be whole words.
 * @returns the matches, capped at the scope's limit.
 */
export function findRanges(blocks: readonly TextBlock[], pattern: RegExp, scope: FindScope): Range[] {
  const { limit, wholeWord } = scope
  const ranges: Range[] = []
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  for (const block of blocks) {
    if (ranges.length >= limit) break
    const patternPerBlock = new RegExp(pattern.source, flags)
    for (let match = patternPerBlock.exec(block.text); match !== null; match = patternPerBlock.exec(block.text)) {
      // A pattern that can match nothing would loop on one position and paint no text.
      if (match[0] === '') {
        patternPerBlock.lastIndex += 1
        continue
      }
      const end = match.index + match[0].length
      if (wholeWord && !isWholeWord(block.text, match.index, end)) continue
      const range = rangeIn(block, match.index, end)
      if (range !== undefined) ranges.push(range)
      if (ranges.length >= limit) break
    }
  }
  return ranges
}
