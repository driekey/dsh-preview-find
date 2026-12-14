/**
 * Build both halves of the plugin.
 *
 * The node half is an ordinary ESM plugin module (`lib/index.js`) that the
 * Harness Loader imports for the bundle entry.
 *
 * The browser half must be the artifact the web shell's client module system
 * loads: a classic script that registers one lazy CJS factory through
 * `window.__ModuleLoader__.load({ id, factory })`. The shell seeds React and a
 * few shared libraries into its frozen module table, so those specifiers stay
 * external and resolve through the `require` handed to the factory — the same
 * shape the in-repository `clientBundle` preset emits.
 */
import { readFileSync } from 'node:fs'
import { defineConfig } from 'tsdown'

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { name: string }

/**
 * Module specifiers the web shell shares into its frozen module table.
 *
 * The source imports the bare package names: 0.2.2-rc.5 has no `./client`
 * export for ui-slots or ui-primitives, and 0.3.0 resolves either form to one
 * module, so both stay external.
 */
const PLATFORM_MODULES = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  'zod', '@tanstack/react-virtual',
  '@deepseek-ai/dsh-client-store',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-slots/client',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-primitives/client',
  '@deepseek-ai/dsh-client-ui-dockkit',
  '@deepseek-ai/dsh-client-ui-dockkit/client',
]

/** Open the registration closure the shell's loader expects. */
const clientBanner = `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory: (require) => {
var module = { exports: {} };
var exports = module.exports;`

/** Return the factory's exports and close the registration. */
const clientFooter = `return module.exports;
} });`

export default defineConfig([
  {
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    dts: false,
    clean: true,
    outExtensions: () => ({ js: '.js' }),
  },
  {
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    clean: false,
    external: PLATFORM_MODULES,
    banner: clientBanner,
    footer: clientFooter,
    outExtensions: () => ({ js: '.js' }),
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
  },
])
