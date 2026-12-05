/**
 * DOM lookups the find control needs to reach the preview it belongs to.
 *
 * The control renders in the preview's header, while the text it searches
 * renders in that same preview's body, owned by another package. These are the
 * body's published `data-*` hooks, read from the control's own element so a
 * second preview pane can never search the first one's text.
 */

/** Root of one document preview, carrying its state as an attribute. */
const PREVIEW_ROOT = '[data-textpreview-state]'

/** The preview's scrolling content region. */
const PREVIEW_BODY = '[data-textpreview-body]'

/**
 * Find the preview body a header control belongs to.
 * @param anchor - the control's own element.
 * @returns the body element, or `null` before any preview renders.
 */
export function previewBodyOf(anchor: Element | null): HTMLElement | null {
  if (anchor === null) return null
  const root = anchor.closest(PREVIEW_ROOT)
  return root?.querySelector<HTMLElement>(PREVIEW_BODY) ?? null
}

/**
 * Find the element that actually scrolls a match into view: the nearest
 * ancestor-or-self whose content overflows it.
 * @param node - a match boundary or any node inside the preview.
 * @returns the scrollport, or `null` when nothing scrolls.
 */
export function scrollportOf(node: Node | null): HTMLElement | null {
  let element: HTMLElement | null = node instanceof HTMLElement ? node : node?.parentElement ?? null
  while (element !== null) {
    if (element.scrollHeight > element.clientHeight + 1) return element
    element = element.parentElement
  }
  return null
}

/**
 * Scroll a match into view unless it already sits comfortably inside its
 * scrollport; a match is placed near the top third, as a find widget's target
 * is.
 * @param range - the match to reveal.
 * @param fallback - scrollport to use when the match's ancestors do not scroll.
 */
export function revealRange(range: Range | undefined, fallback: HTMLElement | null): void {
  if (range === undefined) return
  const port = scrollportOf(range.startContainer) ?? fallback
  if (port === null) return
  const rect = range.getBoundingClientRect()
  const box = port.getBoundingClientRect()
  const margin = Math.min(48, box.height / 4)
  if (rect.top >= box.top + margin && rect.bottom <= box.bottom - margin) return
  port.scrollTop += rect.top - box.top - margin
}
