/**
 * The built browser bundle against the loader contract and the composed UI.
 *
 * This loads `lib/client.js` exactly as the shell does — a classic script that
 * registers one factory through `window.__ModuleLoader__` and resolves its
 * imports from the shared module table — then drives the registered control
 * inside a stand-in preview. It therefore covers the three things the source
 * tests cannot: the artifact shape, the module-table imports, and the wiring
 * from the document preview registry to one toolbar seat per implementation.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createRequire } from 'node:module'
import { act, createElement } from 'react'
import type { ComponentType, ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nodeRequire = createRequire(import.meta.url)

/** What the shell hands a bundle factory. */
type BundleRequire = (specifier: string) => unknown

/** One registration the bundle submitted. */
interface Registration {
  readonly id: string
  readonly factory: (require: BundleRequire) => Record<string, unknown>
}

/** Stand-ins for the shared primitives the bundle imports. */
const primitives = {
  IconSearchOutlineRegular: () => createElement('svg', { 'data-icon': 'search' }),
  IconChevronDownOutlineRegular: () => createElement('svg', { 'data-icon': 'chevron-down' }),
  IconChevronUpOutlineRegular: () => createElement('svg', { 'data-icon': 'chevron-up' }),
  IconCloseOutlineRegular: () => createElement('svg', { 'data-icon': 'close' }),
  Tooltip: ({ children }: { readonly children: ReactNode }) => children,
}

/** Load the built bundle and return its exports. */
function loadBundle(): Record<string, unknown> {
  let registration: Registration | undefined
  const window = { __ModuleLoader__: { load: (value: Registration) => { registration = value } } }
  new Function('window', readFileSync(resolve(process.cwd(), 'lib/client.js'), 'utf8'))(window)
  if (registration === undefined) throw new Error('bundle registered no factory')
  expect(registration.id).toBe('dsh-preview-find')
  // The loader resolves `<package>/client` and the bare package name to one module, so the
  // stand-in table carries both forms of every package it serves.
  const table: Record<string, unknown> = {
    react: nodeRequire('react'),
    'react/jsx-runtime': nodeRequire('react/jsx-runtime'),
    '@deepseek-ai/dsh-client-ui-primitives': primitives,
    '@deepseek-ai/dsh-client-ui-primitives/client': primitives,
  }
  return registration.factory((specifier: string) => {
    if (!(specifier in table)) throw new Error(`module table has no "${specifier}"`)
    return table[specifier]
  })
}

/** One document implementation as the preview registry reports it. */
interface FakeImplementation {
  readonly id: string
  /** Suffixes the implementation renders. */
  readonly extensions: readonly string[]
  /** How the preview obtains its content. */
  readonly loading: 'text-pages' | 'bytes-complete' | 'renderer'
}

/** The shipped Markdown renderer's load mode. */
const markdown: FakeImplementation = { id: 'markdown', extensions: ['md', 'markdown'], loading: 'text-pages' }

/** The fake client context: enough Cordis surface for this plugin's apply. */
function context(implementations: FakeImplementation[], occupied: readonly string[] = []) {
  const listeners = new Set<() => void>()
  const registrations = new Map<string, { readonly options: unknown; readonly component: ComponentType<never> }>()
  const dictionaries: { namespace: string; locales: Record<string, Record<string, string>> }[] = []
  const disposers: (() => void)[] = []
  const ctx = {
    effect: (setup: () => void | (() => void)) => {
      const dispose = setup()
      if (typeof dispose === 'function') disposers.push(dispose)
      return () => { dispose?.() }
    },
    locale: {
      register: (namespace: string, locales: Record<string, Record<string, string>>) => {
        dictionaries.push({ namespace, locales })
        return () => {}
      },
      bind: () => (key: string) => key,
    },
    documentPreviews: {
      getSnapshot: () => implementations,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    slots: {
      inject: (_name: string, callback: () => () => void) => callback(),
      register: (options: { readonly key?: string; readonly priority?: number }, component: ComponentType<never>) => {
        const key = options.key!
        // Mirror the real keyed seat: one cell per key at one priority.
        if (occupied.includes(key) && (options.priority ?? 0) === 0) {
          throw new Error(`keyed slot "sidebar.right.tab.document.action" already has an entry for key "${key}"`)
        }
        registrations.set(key, { options, component })
        return () => { registrations.delete(key) }
      },
    },
  }
  return {
    ctx: ctx as unknown as Parameters<typeof import('../src/client/index.ts').apply>[0],
    registrations,
    dictionaries,
    add: (implementation: FakeImplementation) => {
      implementations.push(implementation)
      for (const listener of listeners) listener()
    },
    remove: (id: string) => {
      implementations.splice(implementations.findIndex(item => item.id === id), 1)
      for (const listener of listeners) listener()
    },
  }
}

/** Mount one preview body plus the toolbar seat the control renders into. */
async function mount(component: ComponentType<never>, translate: (key: string) => string) {
  document.body.innerHTML = `
    <div data-textpreview-state="text">
      <div class="header"><span id="seat"></span></div>
      <div data-textpreview-body><p>alpha beta</p><p>beta gamma</p></div>
    </div>`
  const seat = document.getElementById('seat')!
  const root = createRoot(seat)
  await act(async () => {
    root.render(createElement(component as ComponentType<Record<string, unknown>>, { t: translate }))
  })
  return { root, seat }
}

/** Settle the search debounce and the render it causes. */
async function settle(): Promise<void> {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 200)) })
}

beforeEach(() => {
  // jsdom implements ranges without layout, so a match needs a rect for revealing.
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ top: 0, bottom: 20, left: 0, right: 40, width: 40, height: 20 } as DOMRect),
  })
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('CSS', {
    highlights: { set: vi.fn(), delete: vi.fn() },
  })
  vi.stubGlobal('Highlight', class { constructor(..._ranges: Range[]) {} })
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the built client bundle', () => {
  it('registers one toolbar control per document implementation', () => {
    const bundle = loadBundle()
    expect(typeof bundle.apply).toBe('function')
    expect(bundle.inject).toEqual(['slots', 'locale', 'documentPreviews'])
    const fake = context([markdown, { id: 'plain', extensions: [], loading: 'text-pages' }])
    ;(bundle.apply as (ctx: unknown) => void)(fake.ctx)
    expect([...fake.registrations.keys()]).toEqual(['markdown', 'plain'])
    expect(fake.registrations.get('markdown')!.options).toMatchObject({ key: 'markdown', priority: 100 })
    expect(fake.dictionaries[0]?.namespace).toBe('previewFind')
    expect(Object.keys(fake.dictionaries[0]?.locales ?? {})).toEqual(['en', 'zh'])
  })

  it('leaves a renderer’s own toolbar cell in place', () => {
    const code: FakeImplementation = { id: 'code', extensions: ['ts'], loading: 'text-pages' }
    const fake = context([code], ['code'])
    expect(() => { (loadBundle().apply as (ctx: unknown) => void)(fake.ctx) }).not.toThrow()
    expect(fake.registrations.get('code')!.options).toMatchObject({ priority: 100 })
  })

  it('registers only implementations whose preview holds text', () => {
    const fake = context([
      markdown,
      { id: 'image', extensions: ['png', 'jpg', 'svg'], loading: 'bytes-complete' },
      { id: 'html', extensions: ['html', 'htm'], loading: 'bytes-complete' },
      { id: 'excel', extensions: ['xlsx'], loading: 'bytes-complete' },
      { id: 'office', extensions: ['docx'], loading: 'renderer' },
      { id: 'pdf', extensions: ['pdf'], loading: 'bytes-complete' },
    ])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    // PDF keeps a text layer, so its button stays; the canvas and frame bodies get none.
    expect([...fake.registrations.keys()]).toEqual(['markdown', 'pdf'])
    fake.add({ id: 'gallery', extensions: ['webp', 'gif'], loading: 'bytes-complete' })
    expect([...fake.registrations.keys()]).toEqual(['markdown', 'pdf'])
    fake.add({ id: 'python', extensions: ['py'], loading: 'text-pages' })
    expect([...fake.registrations.keys()]).toEqual(['markdown', 'pdf', 'python'])
  })

  it('follows implementations registered and removed later', () => {
    const fake = context([markdown])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    fake.add({ id: 'python', extensions: ['py'], loading: 'text-pages' })
    expect([...fake.registrations.keys()]).toEqual(['markdown', 'python'])
    fake.remove('markdown')
    expect([...fake.registrations.keys()]).toEqual(['python'])
  })

  it('opens a panel and counts the matches it finds in the preview body', async () => {
    const fake = context([markdown])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    const control = fake.registrations.get('markdown')!.component
    const { root } = await mount(control, key => key)

    const toggle = document.querySelector<HTMLButtonElement>('[data-preview-find-toggle]')!
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await act(async () => { toggle.click() })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')

    const input = document.querySelector<HTMLInputElement>('[data-preview-find-input]')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      setter.call(input, 'beta')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle()

    expect(document.querySelector('[data-preview-find-count]')?.textContent).toBe('1/2')
    expect(vi.mocked(CSS.highlights.set)).toHaveBeenCalled()

    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-preview-find-step="next"]')!.click()
    })
    expect(document.querySelector('[data-preview-find-count]')?.textContent).toBe('2/2')

    await act(async () => { root.unmount() })
    expect(vi.mocked(CSS.highlights.delete)).toHaveBeenCalled()
  })

  it('narrows a search to whole words', async () => {
    const fake = context([markdown])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    const { root } = await mount(fake.registrations.get('markdown')!.component, key => key)
    document.querySelector<HTMLElement>('[data-textpreview-body]')!.innerHTML = '<p>cat concat</p>'
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-preview-find-toggle]')!.click() })
    const input = document.querySelector<HTMLInputElement>('[data-preview-find-input]')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      setter.call(input, 'cat')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle()
    expect(document.querySelector('[data-preview-find-count]')?.textContent).toBe('1/2')

    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-preview-find-option="word"]')!.click()
    })
    await settle()
    expect(document.querySelector('[data-preview-find-option="word"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector('[data-preview-find-count]')?.textContent).toBe('1/1')
    await act(async () => { root.unmount() })
  })

  it('reports a pattern that does not compile', async () => {
    const fake = context([markdown])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    const { root } = await mount(fake.registrations.get('markdown')!.component, key => key)
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-preview-find-toggle]')!.click() })
    await act(async () => {
      document.querySelector<HTMLButtonElement>('[data-preview-find-option="regex"]')!.click()
    })
    const input = document.querySelector<HTMLInputElement>('[data-preview-find-input]')!
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      setter.call(input, '[')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await settle()
    expect(document.querySelector('[data-preview-find-input]')?.hasAttribute('data-invalid')).toBe(true)
    expect(document.querySelector('[data-preview-find-hint]')?.textContent).toBe('find.invalidRegex')
    await act(async () => { root.unmount() })
  })

  it('closes on Escape', async () => {
    const fake = context([markdown])
    ;(loadBundle().apply as (ctx: unknown) => void)(fake.ctx)
    const { root } = await mount(fake.registrations.get('markdown')!.component, key => key)
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-preview-find-toggle]')!.click() })
    const panel = document.querySelector('[data-preview-find-panel]')!
    await act(async () => {
      panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(document.querySelector('[data-preview-find-panel]')).toBeNull()
    await act(async () => { root.unmount() })
  })
})
