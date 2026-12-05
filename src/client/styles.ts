/**
 * The stylesheet the plugin injects once per page.
 *
 * Styles travel as text instead of a CSS module because this package is built
 * outside the Harness build preset, which is what compiles `.module.css`
 * files into the loader's deferred metadata. Every color and radius comes
 * from a `--dsw-*` theme token, so the panel follows the active theme.
 */

/** The injected `<style>` element's id, shared across plugin instances. */
const STYLE_ID = 'dsh-preview-find-styles'

/** Highlight names must match {@link ./highlight.ts}. */
export const FIND_STYLES = `
[data-preview-find] {
  position: relative;
  display: inline-flex;
  flex: none;
}

[data-preview-find-toggle] {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 6px;
  color: var(--dsw-alias-label-secondary);
  line-height: 1;
  background: transparent;
  border: none;
  border-radius: var(--dsw-radius-sm);
  cursor: pointer;
}

[data-preview-find-toggle] svg {
  width: 15px;
  height: 15px;
}

[data-preview-find-toggle]:hover,
[data-preview-find-toggle][aria-expanded='true'] {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-preview-find-panel] {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-sizing: border-box;
  width: min(300px, calc(100vw - 32px));
  padding: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-family: var(--dsw-font-family);
  background: var(--dsw-alias-bg-overlay);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  box-shadow: var(--dsw-shadow-lv3);
}

[data-preview-find-row],
[data-preview-find-opts] {
  display: flex;
  gap: 4px;
  align-items: center;
}

[data-preview-find-input] {
  flex: 1 1 auto;
  min-width: 0;
  height: 26px;
  padding: 0 8px;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  background: var(--dsw-alias-bg-layer-1);
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  outline: none;
}

[data-preview-find-input]:focus {
  border-color: var(--dsw-alias-border-selected);
}

[data-preview-find-input][data-invalid] {
  border-color: var(--dsw-alias-interactive-bg-hover-danger);
}

[data-preview-find-count] {
  flex: none;
  min-width: 40px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  text-align: end;
  white-space: nowrap;
}

[data-preview-find-step],
[data-preview-find-close] {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 4px;
  color: var(--dsw-alias-label-secondary);
  background: transparent;
  border: none;
  border-radius: var(--dsw-radius-sm);
  cursor: pointer;
}

[data-preview-find-step] svg,
[data-preview-find-close] svg {
  width: 14px;
  height: 14px;
}

[data-preview-find-step]:hover,
[data-preview-find-close]:hover {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}

[data-preview-find-step]:disabled {
  opacity: 0.4;
  cursor: default;
  background: transparent;
}

[data-preview-find-option] {
  flex: none;
  height: 20px;
  padding: 0 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-family: var(--dsw-font-family);
  background: transparent;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  cursor: pointer;
}

[data-preview-find-option][aria-pressed='true'] {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
  border-color: var(--dsw-alias-border-selected);
}

[data-preview-find-hint] {
  margin-inline-start: auto;
  color: var(--dsw-alias-label-secondary);
}

[data-preview-find-hint][data-invalid] {
  color: var(--dsw-alias-interactive-bg-hover-danger);
}

::highlight(preview-find) {
  color: inherit;
  background-color: var(--dsw-alias-interactive-bg-hover-accent);
}

::highlight(preview-find-current) {
  color: inherit;
  background-color: var(--dsw-alias-bg-document-selection);
}
`

/**
 * Install the plugin's stylesheet in one document.
 * @param doc - the page's document.
 * @returns the disposer removing the element this call added.
 */
export function installStyles(doc: Document): () => void {
  if (doc.getElementById(STYLE_ID) !== null) return () => {}
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = FIND_STYLES
  doc.head.append(style)
  return () => { style.remove() }
}
