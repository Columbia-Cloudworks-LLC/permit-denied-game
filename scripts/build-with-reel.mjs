import { build } from 'vite';
import { readFileSync } from 'node:fs';
import { reelAssets } from './attract/pack.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const { cues, plugin } = reelAssets(version, process.env.DEPLOY_SHA || 'local', 'artifacts/attract-reel');
await build({ define: { __TITLE_CUES__: JSON.stringify(cues) }, plugins: [plugin] });
