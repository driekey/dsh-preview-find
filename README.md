# dsh-preview-find

Find-in-preview for DeepSeek Harness: a search button on the file preview's
toolbar that opens a small panel, like the editor's find widget. It searches
the text the preview shows, highlights every match, and steps through them.

## Install

Install the packaged release; the tarball already contains the built browser
half, so nothing is compiled on your machine:

```sh
dsh plugin --profile web add \
  https://github.com/driekey/dsh-preview-find/releases/download/v0.1.0/dsh-preview-find-0.1.0.tgz
```

The command forwards to pnpm inside the profile and then registers the package
as a profile layer, because `package.json` declares `dsh.bundle.patch`; no
manual `dsh.profile.bundles` edit is needed. Reload the page and the find button
appears on every preview that renders text; the plugin also shows up on the
Plugins page, where it can be switched off.

Install the bare git spec (`github:driekey/dsh-preview-find`) only when you want
the branch head: the repository does not track build output, and pnpm refuses to
run a git-hosted package's `prepare` script until it is allowlisted, so that
form is not a supported install path.

### Alternative: npm

```sh
dsh plugin --profile web add dsh-preview-find
```

`npm publish` builds the same two files through `prepack`, so the tarball
carries `lib/` as well.

### From a local checkout

```sh
pnpm install
pnpm run build      # lib/index.js (host half) and lib/client.js (browser half)
dsh plugin --profile web add /absolute/path/to/dsh-preview-find
```

Re-run `pnpm run build` after changing the source: the browser artifact is
cached immutably per revision, and a reload picks up the new one.

## Use

The search button sits in the preview's header, between the preview's own
controls and the reload button:

```
path …  [viewer] [wrap] [search] [reload] [handoff] [file tree]
```

Markdown previews have no wrap control, so the button is directly left of
reload; code previews keep it after the wrap control.

| Control | Behavior |
| --- | --- |
| search button | opens and closes the panel |
| input | searches as you type, after 120 ms |
| `Enter` / `Shift+Enter` | next / previous match |
| `Esc` | closes the panel |
| `Aa` | match case |
| `ab\|` | match whole words only |
| `.*` | treat the input as a regular expression |

The panel shows the position and total (`3/17`), `no results`, or that the
regular expression does not compile. All matches get one color and the current
match another; the current match is scrolled into view.

## What it searches

The text the preview renders — Markdown, code, and plain-text bodies — split
into blocks by layout, so a term can cross inline markup inside a paragraph but
never spans two paragraphs. Whole-word matching treats letters, digits, and
underscores in any script as word characters, so `搜索` does not match inside
`搜索引擎`, and a paragraph's own edge counts as a word boundary.

- A paged file is searched as far as it is loaded; the preview reads more pages
  as you scroll.
- The control exists only where the preview puts text in the document: paged-text
  bodies (Markdown, code, plain text) and PDF, whose preview keeps a real text
  layer. Images, Office, Excel, and HTML draw pixels or a frame, so they get no
  control at all — opening one loads nothing.
- A file read as plain text (an SVG, for example) gets the control back, because
  that body renders text.
- Highlighting needs the CSS Custom Highlight API (Chromium 105+, Safari 17.2+,
  Firefox 140+). On older browsers the panel still counts and scrolls to
  matches, without painting them.

## How it plugs in

The plugin is browser-only (`dsh.client.platform: web`) and uses published
surfaces only:

- `documentPreviews` (the document preview registry) lists the live renderer
  implementations; the plugin registers one `sidebar.right.tab.document.action`
  cell per text-bearing implementation id — paged-text bodies, and PDF's text
  layer — and follows implementations added or removed later.
- The panel searches the preview body's rendered text and paints matches with
  `CSS.highlights`, so it never mutates the React-rendered document.
- Copy goes through the `previewFind` locale namespace (English and Chinese;
  other languages fall back through the shared locale chain).

## Development

```sh
pnpm run build      # emit lib/index.js and lib/client.js
pnpm test           # builds, then runs the unit and bundle tests
pnpm run typecheck
```

`tests/bundle.spec.ts` loads the built `lib/client.js` through the same
`window.__ModuleLoader__` contract the web shell uses, with a stand-in module
table, and drives the rendered control. That is the check that catches a bundle
shape or module-request mistake before the plugin reaches a browser.
