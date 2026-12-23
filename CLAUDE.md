# sf-clean-retrieve-vscode

VS Code extension that adds "SF: Clean Retrieve" to the explorer's right-click menu on folders, files and manifests (any `.xml` with a `<Package>` root). It calls `cleanRetrieve()` from the sf-clean-retrieve package (github.com/mcarvin8/sf-clean-retrieve), bundled in, so users don't install the CLI plugin: a dry run first, a confirmation when anything would be removed, then the real run.

- Logic in `src/core` (options from the selection, choosing the org, describing results), unit-tested without VS Code. `src/org.ts` finds the org and connects with `@salesforce/core`, and imports the plugin. `src/extension.ts` is only VS Code glue: menus, progress, the confirmation dialog, the output panel.
- Keep the retrieve and cleanup logic in the plugin. This extension only builds options and shows results; add what's missing to the plugin's API first and release it.
- sf-clean-retrieve is ESM-only and this extension is CommonJS: import its values with `await import('sf-clean-retrieve')` and its types with `with { 'resolution-mode': 'import' }`. Keep `@salesforce/core` at the version sf-clean-retrieve uses, so there's one copy (`npm ls @salesforce/core`).
- `esbuild.mjs` bundles `src/extension.ts` and every dependency into `dist/extension.js` (CommonJS); `tsc` only type-checks. The package ships no `node_modules`. `SF_DISABLE_LOG_FILE` is defined as `'true'` so `@salesforce/core` doesn't start pino's file-writing worker thread, which loads files by path the bundle doesn't have. After changing either dependency, check a real retrieve from the bundle (F5).
- Tooling: npm, TypeScript (type-checking), esbuild (bundling to `dist/`), Biome, Vitest (100% coverage of `src/core`, 95% threshold), husky + commitlint, release-please. Package with `vsce`.
- Never add Claude/AI attribution (Co-Authored-By trailers, "Generated with Claude Code") to commits or PRs.

Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`); release-please uses them to version releases. Never pass `--no-verify`.

Verify with `npm run lint`, `npm run build`, `npm test`, and `npx vsce package`. Try it with F5 ("Run Extension"), which opens a VS Code window with the extension loaded.
