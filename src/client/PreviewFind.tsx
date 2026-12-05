/**
 * The find control: a toolbar button that opens a small panel under itself.
 *
 * The button joins the preview's own toolbar through the document preview's
 * `sidebar.right.tab.document.action` seat, so it sits between the preview's
 * controls and the file handoff. The panel floats over the document instead of
 * taking a row, and the matches are found in the preview body's rendered text
 * — what the reader sees, in every renderer that draws text.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  IconChevronDownOutlineRegular, IconChevronUpOutlineRegular, IconCloseOutlineRegular,
  IconSearchOutlineRegular, Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { previewBodyOf, revealRange } from './dom.ts'
import { compilePattern, findRanges, textBlocks } from './find.ts'
import { claimMatches, clearMatches, paintMatches } from './highlight.ts'
import { NS } from './locales.ts'

/** Composed inputs: the document owner's content plus this panel's copy. */
export type PreviewFindProps = PropsRuntime<'sidebar.right.tab.document.action'> & PropsLocale<typeof NS>

/** Most matches one search reports; a wider document keeps the first ones. */
const MATCH_LIMIT = 2000

/** How long the content and query settle before a search runs. */
const SETTLE_MS = 120

/** One search's outcome, tagged with the query it answers. */
interface FindResults {
  readonly ranges: readonly Range[]
  /** Index of the emphasized match. */
  readonly active: number
  /** Whether the query did not compile as a regular expression. */
  readonly invalid: boolean
  /** Query and options that produced this outcome. */
  readonly signature: string
}

/** No matches, no query. */
const EMPTY: FindResults = { ranges: [], active: 0, invalid: false, signature: '' }

/**
 * Search the preview's rendered text and move between matches.
 * @param props - document content and localized copy.
 * @returns the toolbar button, and the panel while it is open.
 */
export function PreviewFind({ content, t }: PreviewFindProps): ReactNode {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [wholeWord, setWholeWord] = useState(false)
  const [regex, setRegex] = useState(false)
  const [results, setResults] = useState<FindResults>(EMPTY)
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const tokenRef = useRef<symbol | null>(null)
  const signature = `${regex ? 'r' : 'l'}${matchCase ? 'c' : 'i'}${wholeWord ? 'w' : '-'}\u0000${query}`

  // The query, its options, and the document's own content all invalidate a
  // search. Streaming content changes on every chunk, so the search settles
  // first instead of rescanning the body per token.
  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      const body = previewBodyOf(anchorRef.current)
      let ranges: Range[] = []
      let invalid = false
      if (body !== null) {
        try {
          const pattern = compilePattern(query, { regex, caseSensitive: matchCase })
          if (pattern !== undefined) {
            ranges = findRanges(textBlocks(body), pattern, { limit: MATCH_LIMIT, wholeWord })
          }
        } catch (error) {
          if (!(error instanceof SyntaxError)) throw error
          invalid = true
        }
      }
      if (cancelled) return
      setResults(previous => ({
        ranges,
        invalid,
        signature,
        // Typing starts again at the first match; new content keeps the reader's place.
        active: previous.signature === signature ? Math.min(previous.active, Math.max(ranges.length - 1, 0)) : 0,
      }))
    }, SETTLE_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, regex, matchCase, wholeWord, signature, content])

  // Painting and revealing are writes to the browser's highlight registry and
  // to the preview's scrollport, not render inputs, so they follow the result.
  useEffect(() => {
    if (!open) {
      if (tokenRef.current !== null) clearMatches(tokenRef.current)
      return
    }
    const token = tokenRef.current ?? (tokenRef.current = claimMatches())
    paintMatches(token, results.ranges, results.active)
    revealRange(results.ranges[results.active], previewBodyOf(anchorRef.current))
  }, [open, results])

  useEffect(() => () => {
    if (tokenRef.current !== null) clearMatches(tokenRef.current)
  }, [])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [open])

  const step = useCallback((delta: number): void => {
    setResults((previous) => {
      const count = previous.ranges.length
      if (count === 0) return previous
      return { ...previous, active: (previous.active + delta + count) % count }
    })
  }, [])

  const count = results.ranges.length
  const countLabel = results.invalid || query === ''
    ? ''
    : count === 0 ? t('find.noResults') : `${results.active + 1}/${count}`

  return (
    <span ref={anchorRef} data-preview-find>
      <Tooltip label={t('find.open')} side="bottom" delayMs={500}>
        <button
          type="button"
          data-preview-find-toggle
          aria-label={t('find.open')}
          aria-expanded={open}
          onClick={() => { setOpen(value => !value) }}
        >
          <IconSearchOutlineRegular />
        </button>
      </Tooltip>
      {open && (
        <div
          data-preview-find-panel
          role="search"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              setOpen(false)
              return
            }
            if (event.key === 'Enter') {
              event.preventDefault()
              step(event.shiftKey ? -1 : 1)
            }
          }}
        >
          <div data-preview-find-row>
            <input
              ref={inputRef}
              data-preview-find-input
              value={query}
              placeholder={t('find.placeholder')}
              aria-label={t('find.placeholder')}
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              {...(results.invalid ? { 'data-invalid': '' } : {})}
              onChange={(event) => { setQuery(event.target.value) }}
            />
            <span data-preview-find-count aria-live="polite">{countLabel}</span>
            <Tooltip label={t('find.previous')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-step="previous"
                aria-label={t('find.previous')}
                disabled={count === 0}
                onClick={() => { step(-1) }}
              >
                <IconChevronUpOutlineRegular />
              </button>
            </Tooltip>
            <Tooltip label={t('find.next')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-step="next"
                aria-label={t('find.next')}
                disabled={count === 0}
                onClick={() => { step(1) }}
              >
                <IconChevronDownOutlineRegular />
              </button>
            </Tooltip>
            <Tooltip label={t('find.close')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-close
                aria-label={t('find.close')}
                onClick={() => { setOpen(false) }}
              >
                <IconCloseOutlineRegular />
              </button>
            </Tooltip>
          </div>
          <div data-preview-find-opts>
            {/* The glyphs are the controls' names, as in the editor this mirrors. */}
            <Tooltip label={t('find.matchCase')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-option="case"
                aria-pressed={matchCase}
                aria-label={t('find.matchCase')}
                onClick={() => { setMatchCase(value => !value) }}
              >
                Aa
              </button>
            </Tooltip>
            <Tooltip label={t('find.wholeWord')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-option="word"
                aria-pressed={wholeWord}
                aria-label={t('find.wholeWord')}
                onClick={() => { setWholeWord(value => !value) }}
              >
                ab|
              </button>
            </Tooltip>
            <Tooltip label={t('find.regex')} side="bottom" delayMs={500}>
              <button
                type="button"
                data-preview-find-option="regex"
                aria-pressed={regex}
                aria-label={t('find.regex')}
                onClick={() => { setRegex(value => !value) }}
              >
                .*
              </button>
            </Tooltip>
            {results.invalid && <span data-preview-find-hint data-invalid>{t('find.invalidRegex')}</span>}
          </div>
        </div>
      )}
    </span>
  )
}
