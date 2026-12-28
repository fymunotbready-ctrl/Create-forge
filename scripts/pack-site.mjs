// Copy the built app into the Sites bundle folder and write its manifest.
import { cpSync, rmSync, writeFileSync, existsSync } from 'node:fs';

if (!existsSync('dist')) {
  console.error('dist/ is missing. Run vite build first.');
  process.exit(1);
}

rmSync('freebuff-sites-build/assets', { recursive: true, force: true });
cpSync('dist', 'freebuff-sites-build/assets', { recursive: true });

const manifest = {
  entrypoint: 'worker.js',
  compatibilityDate: '2026-10-01',
  compatibilityFlags: [],
  modules: [{ name: 'worker.js', type: 'esm', path: 'worker.js' }],
  assetsDirectory: 'assets',
  spa: true,
};
writeFileSync('freebuff-sites-build/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('Packed dist/ -> freebuff-sites-build/assets');
