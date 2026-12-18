# sf-clean-retrieve-vscode

VS Code extension that adds "SF: Clean Retrieve" to the explorer's right-click menu on folders, files and manifests (any `.xml` with a `<Package>` root). It runs the `sf clean retrieve` CLI plugin (github.com/mcarvin8/sf-clean-retrieve): a `--dry-run` first, a confirmation when anything would be removed, then the real run.

- Logic in `src/core` (arguments, running `sf`, reading its `--json` output), unit-tested without VS Code. `src/extension.ts` is only VS Code glue: menus, progress, the confirmation dialog, the output panel.
- Keep the retrieve and cleanup logic in the CLI plugin. This extension only builds arguments and shows results; don't reimplement plugin behavior here.
- Tooling: npm, TypeScript (CommonJS output to `out/`), Biome, Vitest (100% coverage of `src/core`, 95% threshold), husky + commitlint, release-please. Package with `vsce`.
- Never add Claude/AI attribution (Co-Authored-By trailers, "Generated with Claude Code") to commits or PRs.

Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`); release-please uses them to version releases. Never pass `--no-verify`.

Verify with `npm run lint`, `npm run build`, `npm test`, and `npx vsce package`. Try it with F5 ("Run Extension"), which opens a VS Code window with the extension loaded.
