// A portable local inspector. No server, game-entry import, PWA cache, or public deployment.
import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { compactRawJson } from './compact-raw-json.mjs';

const path = process.argv[2] ?? 'artifacts/destruction/Inspector.html';
const bundle = await build({
  configFile: false, publicDir: false, plugins: [compactRawJson()],
  build: {
    target: 'es2022', write: false, modulePreload: false, chunkSizeWarningLimit: 10000,
    rollupOptions: { input: 'src/destruction/main.ts', output: { format: 'iife', inlineDynamicImports: true } },
  },
});
const code = bundle.output.find(o => o.type === 'chunk' && o.isEntry).code;
const css = await readFile('src/destruction/style.css', 'utf8');
const page = (await readFile('destruction/index.html', 'utf8'))
  .replace('<link rel="stylesheet" href="/src/destruction/style.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="/src/destruction/main.ts"></script>',
    () => `<script>${code.replace(/<\/script/gi, '<\\/script')}</script>`);
await mkdir(dirname(path), { recursive: true });
await writeFile(path, page);
console.log('Portable inspector written to', path);
