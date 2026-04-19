import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const watch = process.argv.includes('--watch');
const outdir = resolve('dist');
rmSync(outdir, { recursive: true, force: true });
mkdirSync(outdir, { recursive: true });

cpSync('public', outdir, { recursive: true });
cpSync('node_modules/pdfjs-dist/build/pdf.worker.mjs', resolve('dist/pdf.worker.mjs'));

const common = {
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  sourcemap: true,
  logLevel: 'info'
};

const entries = [
  { entryPoints: ['src/background/index.ts'], outfile: 'dist/background.js' },
  { entryPoints: ['src/content/index.ts'], outfile: 'dist/content.js' },
  { entryPoints: ['src/sidepanel/index.ts'], outfile: 'dist/sidepanel.js' }
];

if (watch) {
  await Promise.all(entries.map((cfg) => build({ ...common, ...cfg, watch: true })));
  console.log('Watching for changes...');
} else {
  await Promise.all(entries.map((cfg) => build({ ...common, ...cfg })));
}
