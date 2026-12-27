// Bundle the Worker (worker/index.js) with @freebuff/auth into freebuff-sites-build/worker.js.
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync('freebuff-sites-build', { recursive: true });

await build({
  entryPoints: ['worker/index.js'],
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  conditions: ['worker', 'browser'],
  target: 'es2022',
  outfile: 'freebuff-sites-build/worker.js',
  logLevel: 'info',
});
