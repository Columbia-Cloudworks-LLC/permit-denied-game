import archive from '../marketing/social/archive.json' with { type: 'json' };

const clips = process.argv.slice(2);
if (!clips.length) throw new Error('Pass one or more clip paths, e.g. heavy-metal/duck');
// The public gallery lives at its original revision, including in shallow checkouts.
const sha = archive.revision;
const root = 'https://github.com/Columbia-Cloudworks-LLC/permit-denied-game';

function link(label, file) {
  const path = 'marketing/social/' + file;
  return `[${label}](${root}/blob/${sha}/${path}?raw=true)`;
}

const lines = clips.map(clip => {
  if (!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(clip)) throw new Error('Expected folder/clip using lowercase letters, numbers and hyphens');
  if (!archive.clips.includes(clip)) throw new Error('Clip is not in the public archive: ' + clip);
  return `- ${link(clip, clip + '.mp4')} · ${link('Gameplay only', clip + '-gameplay.mp4')}`;
});
lines.push(`- [Social kit](${root}/tree/${sha}/marketing/social) · ${link('Opening stamp', 'cards/open.mp4')} · ${link('Standard ending', 'cards/close.mp4')}`);
console.log(lines.join('\n'));
