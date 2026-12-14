import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const clips = process.argv.slice(2);
if (!clips.length) throw new Error('Pass one or more clip paths, e.g. heavy-metal/duck');
const sha = git('rev-parse', 'HEAD');
const root = 'https://github.com/Columbia-Cloudworks-LLC/permit-denied-game';
const files = new Set(git('ls-tree', '-r', '--name-only', sha, 'marketing/social').split('\n'));

function link(label, file) {
  const path = 'marketing/social/' + file;
  if (!files.has(path)) throw new Error('Missing in HEAD: ' + path);
  return `[${label}](${root}/blob/${sha}/${path}?raw=true)`;
}

const lines = clips.map(clip => {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(clip)) throw new Error('Expected folder/clip using lowercase letters, numbers and hyphens');
  return `- ${link(clip, clip + '.mp4')} · ${link('Gameplay only', clip + '-gameplay.mp4')}`;
});
lines.push(`- [Social kit](${root}/tree/${sha}/marketing/social) · ${link('Opening stamp', 'cards/open.mp4')} · ${link('Standard ending', 'cards/close.mp4')}`);
console.log(lines.join('\n'));
