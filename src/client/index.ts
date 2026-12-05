/**
 * Browser half: put a find control on every document preview's toolbar.
 *
 * The preview owns one keyed toolbar seat per renderer implementation, so this
 * plugin enumerates the live implementations from the document preview
 * registry and registers one control per id, following registrations that
 * appear or disappear later. Everything crosses packages through published
 * surfaces: the registry service, the slot registry, and the locale service.
 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { DocumentPreviewDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { PreviewFind } from './PreviewFind.tsx'
import { NS, en, zh, type PreviewFindKey } from './locales.ts'
import { installStyles } from './styles.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Find-in-preview control and panel copy. */
    previewFind: PreviewFindKey
  }
}

/**
 * Toolbar-cell priority: the preview's own renderer-specific controls render
 * first, and this control renders where no renderer owns the cell.
 */
const CELL_PRIORITY = 100

/**
 * Suffixes whose preview reads bytes yet still lays text into the document:
 * the PDF body renders pdf.js's text layer, so its words are searchable.
 * Every other byte or renderer-owned body draws to a canvas or a frame.
 */
const TEXT_LAYER_SUFFIXES = new Set(['pdf'])

/**
 * Whether an implementation's preview puts searchable text in the document.
 *
 * Only such an implementation registers a control; the rest get none at all,
 * rather than a button that always reports no results. Paged-text bodies
 * (Markdown, code, plain text) qualify by their loader mode; PDF qualifies by
 * keeping a text layer; images, Office, Excel, and HTML do not.
 * @param definition - one registered implementation.
 * @returns true when the preview's text is in the document this control reads.
 */
function rendersText(definition: DocumentPreviewDefinition): boolean {
  return definition.loading === 'text-pages'
    || definition.extensions.some(extension => TEXT_LAYER_SUFFIXES.has(extension.toLowerCase()))
}

/** Services this plugin reads before it can register anything. */
export const inject = ['slots', 'locale', 'documentPreviews']

/**
 * Client plugin body: register copy and styles, then one toolbar control per
 * document renderer implementation.
 * @param ctx - client context carrying the slot, locale, and document preview registries.
 */
export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'preview-find: dictionaries')
  ctx.effect(() => installStyles(document), 'preview-find: styles')
  const registered = new Map<string, () => void>()
  const sync = (): void => {
    const ids = ctx.documentPreviews.getSnapshot()
      .filter(definition => rendersText(definition))
      .map(definition => definition.id)
    for (const [id, dispose] of [...registered]) {
      if (ids.includes(id)) continue
      dispose()
      registered.delete(id)
    }
    for (const id of ids) {
      if (registered.has(id)) continue
      registered.set(id, ctx.slots.inject('sidebar.right.tab.document.action', () => ctx.slots.register(
        // A renderer may already own a cell at this key with its own controls;
        // shadowing at a higher priority keeps that cell and never collides with it.
        { name: 'sidebar.right.tab.document.action', key: id, locale: NS, priority: CELL_PRIORITY },
        PreviewFind,
      )))
    }
  }
  ctx.effect(() => {
    const disposer = ctx.documentPreviews.subscribe(sync)
    sync()
    return () => {
      disposer()
      for (const dispose of registered.values()) dispose()
      registered.clear()
    }
  }, 'preview-find: toolbar controls')
}
