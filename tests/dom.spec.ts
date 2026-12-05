/**
 * Behavior of the two DOM-facing helpers: locating the preview body a toolbar
 * control belongs to, and revealing a match inside its scrollport.
 */
import { describe, expect, it, vi } from 'vitest'
import { previewBodyOf, revealRange, scrollportOf } from '../src/client/dom.ts'

/** Mount two previews, each with its own header control and body. */
function twoPreviews(): { first: HTMLElement; second: HTMLElement } {
  document.body.innerHTML = `
    <div data-textpreview-state="text">
      <div class="header"><span data-preview-find><button type="button">find</button></span></div>
      <div data-textpreview-body=""><p>first body</p></div>
    </div>
    <div data-textpreview-state="text">
      <div class="header"><span data-preview-find><button type="button">find</button></span></div>
      <div data-textpreview-body=""><p>second body</p></div>
    </div>`
  const buttons = document.querySelectorAll('button')
  return { first: buttons[0]!, second: buttons[1]! }
}

describe('previewBodyOf', () => {
  it('finds the body of the preview that holds the control', () => {
    const { first, second } = twoPreviews()
    expect(previewBodyOf(first)?.textContent).toBe('first body')
    expect(previewBodyOf(second)?.textContent).toBe('second body')
  })

  it('reports nothing without a preview', () => {
    document.body.innerHTML = '<button type="button">find</button>'
    expect(previewBodyOf(document.querySelector('button'))).toBeNull()
    expect(previewBodyOf(null)).toBeNull()
  })
})

describe('scrollportOf', () => {
  it('returns the nearest overflowing ancestor', () => {
    document.body.innerHTML = '<div id="outer"><div id="inner"><p id="text">x</p></div></div>'
    const outer = document.getElementById('outer')!
    const inner = document.getElementById('inner')!
    Object.defineProperty(outer, 'scrollHeight', { value: 500, configurable: true })
    Object.defineProperty(outer, 'clientHeight', { value: 200, configurable: true })
    Object.defineProperty(inner, 'scrollHeight', { value: 100, configurable: true })
    Object.defineProperty(inner, 'clientHeight', { value: 200, configurable: true })
    expect(scrollportOf(document.getElementById('text'))).toBe(outer)
  })

  it('reports nothing when no ancestor scrolls', () => {
    document.body.innerHTML = '<div><p id="text">x</p></div>'
    expect(scrollportOf(document.getElementById('text'))).toBeNull()
    expect(scrollportOf(null)).toBeNull()
  })
})

describe('revealRange', () => {
  /** Arrange one scrollport and one match rect inside it. */
  function fixture(top: number, bottom: number): { range: Range; port: HTMLElement } {
    document.body.innerHTML = '<div id="port"><p id="text">needle</p></div>'
    const port = document.getElementById('port')!
    Object.defineProperty(port, 'scrollHeight', { value: 1000, configurable: true })
    Object.defineProperty(port, 'clientHeight', { value: 400, configurable: true })
    port.getBoundingClientRect = () => ({ top: 100, bottom: 500, height: 400 } as DOMRect)
    const range = document.createRange()
    range.selectNodeContents(document.getElementById('text')!)
    range.getBoundingClientRect = () => ({ top, bottom, height: bottom - top } as DOMRect)
    port.scrollTop = 200
    return { range, port }
  }

  it('scrolls a match below the fold to the upper third', () => {
    const { range, port } = fixture(900, 920)
    revealRange(range, port)
    expect(port.scrollTop).toBe(952)
  })

  it('scrolls a match above the fold back into view', () => {
    const { range, port } = fixture(-100, -80)
    revealRange(range, port)
    expect(port.scrollTop).toBe(-48)
  })

  it('leaves a visible match where the reader put it', () => {
    const { range, port } = fixture(300, 320)
    revealRange(range, port)
    expect(port.scrollTop).toBe(200)
  })

  it('does nothing without a match', () => {
    const port = fixture(900, 920).port
    expect(() => { revealRange(undefined, port) }).not.toThrow()
    expect(port.scrollTop).toBe(200)
  })

  it('does nothing when nothing scrolls', () => {
    document.body.innerHTML = '<p id="text">needle</p>'
    const range = document.createRange()
    range.selectNodeContents(document.getElementById('text')!)
    expect(() => { revealRange(range, null) }).not.toThrow()
  })

  it('falls back to the preview body when the match does not overflow', () => {
    document.body.innerHTML = '<div id="port"><p id="text">needle</p></div>'
    const port = document.getElementById('port')!
    Object.defineProperty(port, 'scrollHeight', { value: 1000, configurable: true })
    Object.defineProperty(port, 'clientHeight', { value: 400, configurable: true })
    port.getBoundingClientRect = () => ({ top: 0, bottom: 400, height: 400 } as DOMRect)
    const range = document.createRange()
    range.getBoundingClientRect = vi.fn(() => ({ top: 900, bottom: 920, height: 20 } as DOMRect))
    revealRange(range, port)
    expect(port.scrollTop).toBe(852)
  })
})
