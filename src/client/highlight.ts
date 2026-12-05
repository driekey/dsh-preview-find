/**
 * Painting matched ranges with the browser's Custom Highlight API.
 *
 * Highlights are registered in the document-wide registry and styled by
 * `::highlight()` rules, so the control highlights text without touching the
 * React-rendered DOM. A page has one registry, so the last control to paint
 * owns both names — a second preview pane opening its own find panel takes
 * them over, and the earlier pane's cleanup leaves them alone.
 */

/** Registry name covering every match. */
const ALL = 'preview-find'

/** Registry name covering the active match. */
const ACTIVE = 'preview-find-current'

/** The subset of the document's highlight registry this plugin uses. */
interface HighlightRegistryLike {
  set(name: string, highlight: unknown): void
  delete(name: string): void
}

/** The `Highlight` constructor, which groups ranges under one registry name. */
type HighlightConstructor = new (...ranges: Range[]) => unknown

/** @returns the document's highlight registry, or `undefined` where the API is unsupported. */
function registry(): HighlightRegistryLike | undefined {
  return (globalThis as { CSS?: { highlights?: HighlightRegistryLike } }).CSS?.highlights
}

/** @returns the `Highlight` constructor, or `undefined` where the API is unsupported. */
function constructor(): HighlightConstructor | undefined {
  return (globalThis as { Highlight?: HighlightConstructor }).Highlight
}

/** Which control instance currently owns the registry names. */
let owner: symbol | undefined

/**
 * Claim the registry names for one control instance.
 * @returns the claim token {@link clearMatches} needs.
 */
export function claimMatches(): symbol {
  const token = Symbol('preview-find')
  owner = token
  return token
}

/**
 * Paint every match, with the active one in its own color.
 * @param token - the caller's claim from {@link claimMatches}.
 * @param ranges - matches in document order.
 * @param active - index of the match to emphasize; out of range paints all matches only.
 */
export function paintMatches(token: symbol, ranges: readonly Range[], active: number): void {
  const highlights = registry()
  const Highlight = constructor()
  if (highlights === undefined || Highlight === undefined) return
  owner = token
  highlights.set(ALL, new Highlight(...ranges))
  const current = ranges[active]
  if (current === undefined) {
    highlights.delete(ACTIVE)
    return
  }
  highlights.set(ACTIVE, new Highlight(current))
}

/**
 * Remove both registrations, unless another control has taken them over.
 * @param token - the caller's claim from {@link claimMatches}.
 */
export function clearMatches(token: symbol): void {
  if (owner !== token) return
  owner = undefined
  const highlights = registry()
  if (highlights === undefined) return
  highlights.delete(ALL)
  highlights.delete(ACTIVE)
}
