/**
 * Host half. The plugin is browser-only: its behavior arrives over
 * `exports["./client"]` because `package.json` declares `dsh.client.platform:
 * "web"`. This empty apply exists so the bundle entry the loader patch inserts
 * activates cleanly.
 */

/** Host plugin body — no host-side behavior for this surface plugin. */
export function apply(): void {}
