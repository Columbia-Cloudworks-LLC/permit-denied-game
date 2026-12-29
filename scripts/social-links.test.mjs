import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import test from 'node:test';
import archive from '../marketing/social/archive.json' with { type: 'json' };

function links(...clips) {
  return execFileSync(process.execPath, ['scripts/social-links.mjs', ...clips], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

test('generates public post, gameplay and card links without the local videos or Git history', () => {
  const root = 'https://github.com/Columbia-Cloudworks-LLC/permit-denied-game';
  const base = root + '/blob/' + archive.revision + '/marketing/social/';
  assert.match(archive.revision, /^[0-9a-f]{40}$/);
  assert.equal(new Set(archive.clips).size, 66);
  const lines = links(...archive.clips).trim().split('\n');
  assert.equal(lines.length, archive.clips.length + 1);
  for (const [i, clip] of archive.clips.entries()) {
    assert.ok(lines[i].includes(base + clip + '.mp4?raw=true'));
    assert.ok(lines[i].includes(base + clip + '-gameplay.mp4?raw=true'));
  }
  const kit = lines.at(-1);
  assert.ok(kit.includes(root + '/tree/' + archive.revision + '/marketing/social'));
  assert.ok(kit.includes(base + 'cards/open.mp4?raw=true'));
  assert.ok(kit.includes(base + 'cards/close.mp4?raw=true'));
});

test('rejects malformed and unknown clip names instead of publishing broken links', () => {
  assert.throws(() => links('../unknown'), /Expected folder/);
  assert.throws(() => links('unknown/clip'), /not in the public archive/);
});

test('tracked MP4s need a game asset exception in .gitignore', { skip: !existsSync('.git') }, () => {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const sample = 'marketing/social/example/clip.Mp4';
  assert.equal(git('check-ignore', '--no-index', sample), sample);
  // Catch forced additions and files brought back by merging older branches.
  assert.equal(git('ls-files', '--cached', '--ignored', '--exclude-per-directory=.gitignore',
    '--', ':(icase)*.mp4'), '');
});
