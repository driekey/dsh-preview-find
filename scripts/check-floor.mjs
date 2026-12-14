#!/usr/bin/env node
/**
 * Compile `src` against the client package types of the DSH release that
 * `engines.dsh` names as its lower bound.
 *
 * `devDependencies` track the newest DSH, so `pnpm typecheck` catches a surface
 * that changed there; this check is the other half of the range. It installs the
 * floor versions of the same packages into a scratch directory, copies `src`,
 * and runs this repo's `tsc` over it, so the lower bound is verified instead of
 * asserted. The floor schema is DSH 0.2.x, whose shell runs React 18, which is
 * why the scratch install pins React 18 types even though the newest one is 19.
 *
 * Usage: node scripts/check-floor.mjs [--floor <version>]
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const manifest = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

/** `@types/react` line of the floor shell: DSH 0.2.x runs React 18. */
const FLOOR_REACT_TYPES = '~18.3.3'

/**
 * Read the lower bound out of a `>=` range.
 * @param range - `engines.dsh` as declared.
 * @returns the exact floor version.
 */
function floorVersionOf(range) {
  const token = String(range).trim().split(/\s+/).find(part => part.startsWith('>='))
  if (token === undefined) {
    throw new Error(`engines.dsh must state a lower bound as ">=x.y.z", got ${JSON.stringify(range)}`)
  }
  return token.slice(2)
}

/** Run one command in a directory, returning its combined output. */
function run(command, args, cwd) {
  try {
    return { ok: true, output: execFileSync(command, args, { cwd, encoding: 'utf8', stdio: 'pipe' }) }
  } catch (error) {
    return { ok: false, output: `${error.stdout ?? ''}${error.stderr ?? ''}${error.message}` }
  }
}

const override = process.argv.indexOf('--floor')
const floor = override === -1 ? floorVersionOf(manifest.engines.dsh) : process.argv[override + 1]
const scratch = join(tmpdir(), `dsh-floor-${manifest.name}`)

/** Every client package the plugin compiles against, pinned to the floor. */
function floorDependencies() {
  const pinned = Object.fromEntries(Object.entries(manifest.devDependencies)
    .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
    .map(([name]) => [name, floor]))
  return {
    ...pinned,
    '@types/node': manifest.devDependencies['@types/node'],
    '@types/react': FLOOR_REACT_TYPES,
  }
}

/** Write the scratch manifest and tsconfig, then install the floor versions. */
async function prepare(dependencies) {
  await mkdir(scratch, { recursive: true })
  await writeFile(join(scratch, 'package.json'), `${JSON.stringify({
    name: `${manifest.name}-floor-check`,
    private: true,
    type: 'module',
    dependencies,
  }, null, 2)}\n`)
  const tsconfig = JSON.parse(await readFile(join(root, 'tsconfig.json'), 'utf8'))
  tsconfig.include = ['src']
  await writeFile(join(scratch, 'tsconfig.json'), `${JSON.stringify(tsconfig, null, 2)}\n`)
  await rm(join(scratch, 'src'), { recursive: true, force: true })
  await cp(join(root, 'src'), join(scratch, 'src'), { recursive: true })
  const install = run('pnpm', ['install', '--prefer-offline'], scratch)
  if (!install.ok) {
    process.stderr.write(`[check:floor] pnpm install failed for DSH ${floor}\n${install.output}\n`)
    process.exit(1)
  }
}

const dependencies = floorDependencies()
await prepare(dependencies)
// A floor release that keeps cordis out of range would leave the type the source
// imports unresolved; install whatever the floor's own client packages ask for.
if (!existsSync(join(scratch, 'node_modules/@deepseek-ai/cordis'))) {
  const owner = join(scratch, 'node_modules/@deepseek-ai/dsh-client-ui-slots/package.json')
  const range = existsSync(owner)
    ? JSON.parse(await readFile(owner, 'utf8')).peerDependencies?.['@deepseek-ai/cordis']
    : undefined
  dependencies['@deepseek-ai/cordis'] = range ?? manifest.peerDependencies['@deepseek-ai/cordis']
  await prepare(dependencies)
}

const tsc = run(process.execPath,
  [join(root, 'node_modules/typescript/bin/tsc'), '-p', join(scratch, 'tsconfig.json'), '--noEmit'],
  scratch)
if (!tsc.ok) {
  process.stderr.write(`[check:floor] src does not compile against DSH ${floor} types.\n`
    + 'Either the floor still runs the plugin (fix the code) or it no longer can (raise the lower bound in engines.dsh).\n'
    + `${tsc.output}\n`)
  process.exit(1)
}
process.stdout.write(`[check:floor] src compiles against DSH ${floor} types\n`)
