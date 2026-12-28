// Bundles the extension and its dependencies (sf-clean-retrieve, @salesforce/core, source-deploy-retrieve) into
// dist/extension.js, so users don't install the plugin and the package ships no node_modules. Salesforce bundles
// its own VS Code extensions, @salesforce/core included, the same way.
import { rmSync } from 'node:fs';
import { build } from 'esbuild';

rmSync('dist', { recursive: true, force: true });

await build({
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.js',
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['vscode'],
  // Not minified, so a stack trace in the output panel names real functions at readable lines (~0.4 MB more).
  minify: false,
  keepNames: true,
  sourcemap: true,
  logLevel: 'warning',
  define: {
    // @salesforce/core writes its log file through a pino worker thread, which loads files by path that a bundle
    // doesn't have. Without the log file, it logs to memory instead.
    'process.env.SF_DISABLE_LOG_FILE': "'true'",
  },
});
