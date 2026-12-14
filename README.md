# dsh-preview-find

Search inside a file preview. The preview toolbar gets a search button that
opens a small panel, like an editor's find widget: it highlights every match in
the text the preview shows and steps through them.

## Install

Needs DSH `>=0.2.2-rc.5 <=0.3.0`.

```sh
dsh plugin --profile web add \
  https://github.com/driekey/dsh-preview-find/releases/download/v0.1.1/dsh-preview-find-0.1.1.tgz
```

From a local checkout, build it first (`pnpm install && pnpm run build`) and
install the directory instead of the package name.

Reload the page; the button appears on previews that render text.

## Use

| Control | Does |
| --- | --- |
| search button | opens and closes the panel |
| input | searches as you type |
| `Enter` / `Shift+Enter` | next / previous match |
| `Esc` | closes the panel |
| `Aa` | match case |
| `ab\|` | match whole words only |
| `.*` | treat the input as a regular expression |

The panel shows the position and total (`3/17`), `no results`, or that the
pattern does not compile. Every match gets one colour and the current match
another, and the current one scrolls into view.

It searches the text a preview renders: Markdown, code, plain text, and PDF's
text layer. Images, Office, Excel, and HTML get no button. A paged file is
searched as far as it is loaded. Highlighting needs the CSS Custom Highlight
API (Chromium 105+, Safari 17.2+, Firefox 140+); older browsers still count and
scroll to matches without painting them.
