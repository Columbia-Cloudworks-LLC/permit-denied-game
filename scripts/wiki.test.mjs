import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { missionLines } from './wiki-dialogue.mjs';
import { buildPages, catalogs, render, table, validatePages } from './wiki.mjs';

test('index fixed choices and notices without evaluating game code or partial phrases', () => {
  const result = missionLines('exampleMission.ts', [
    'class Sample extends CityProjects {',
    '  readonly districts = [[3, 7, "Welcome."]];',
    '  open() {',
    '    this.notices.push("Closed today.");',
    '    project("Booth", "Try again.", () => saved ? "Approved." : "Denied.", this.site("booth-id"));',
    '    this.notices.push("Not until " + date);',
    '  }',
    '}',
  ].join('\n'));
  assert.deepEqual(result.map(row => [row.line, row.text]), [
    [2, 'Welcome.'], [4, 'Closed today.'], [5, 'Try again.'], [5, 'Approved.'], [5, 'Denied.'],
  ]);
});

test('index both county outcomes without sound cues or incomplete phrases', () => {
  const source = "this.report(hit ? 'Complete' : 'Missed', 'dispatch'); this.report('No. ' + id, 'alert');";
  assert.deepEqual(missionLines('countyWorks.ts', source).map(row => row.text), ['Complete', 'Missed']);
});

test('escape table cells and stop on missing fields, files, pages and headings', () => {
  assert.ok(table(['Sign'], [['Tea | coffee\nopen']]).includes('Tea \\| coffee open'));
  assert.throws(() => render('{{unknownField}}', {}), /Missing wiki field/);
  assert.throws(() => render('[lost](../does-not-exist.md)', {}), /Broken link/);
  assert.throws(() => validatePages(new Map([['Home.md', '[lost](#gone)']])), /missing section/);
  const bad = render('[Assets](./The-Asset-Design-Bible.md)', {});
  assert.throws(() => validatePages(new Map([['Home.md', bad]])), /Missing wiki page/);
});

test('the seven published files cover the current game and produce stable checksums', async () => {
  const data = await catalogs();
  const pages = buildPages(data);
  assert.equal(pages.size, 7);
  assert.deepEqual(pages, buildPages(data));
  for (const [name, content] of pages) {
    const [header, ...body] = content.split('\n');
    const hash = createHash('sha256').update(body.join('\n')).digest('hex');
    assert.equal(header, '<!-- Managed by docs/wiki. Body SHA256 ' + hash + ' -->', name);
    if (name !== '_Sidebar.md' && name !== 'Home.md') {
      assert.ok(pages.get('Home.md').includes('/wiki/' + name.slice(0, -3)));
      assert.ok(pages.get('_Sidebar.md').includes('/wiki/' + name.slice(0, -3)));
    }
  }
  const directory = pages.get('The-Master-City-Directory.md').split('## Source and coverage')[1];
  const ids = [...directory.matchAll(/&destination=(gn-\d+)\)/g)].map(m => m[1]);
  assert.deepEqual(ids.sort(), data.cities.map(city => city.id).sort());
  const assets = pages.get('The-Asset-Design-Bible.md');
  for (const item of [...data.buildings, ...data.props, ...data.sites, ...data.vehicles]) {
    assert.ok(assets.includes('| ' + item.id + ' |'), item.id);
  }
  const jokes = pages.get('The-Big-List-of-Jokes.md');
  assert.ok(data.missions.length > 0);
  for (const mission of data.missions) {
    for (const line of mission.lines) assert.ok(jokes.includes(mission.path + '#L' + line.line + ')'));
  }
  assert.match(jokes, /11:59 AM · LATE FEE REVERSED/);
  assert.match(jokes, /12:01 PM · APPEAL DISMISSED/);
  assert.match(jokes, /We have footage of the entire incident/);
  assert.match(jokes, /Sweep intercepted/);
  const reply = '“Good. Keep the part where you did it.”';
  assert.ok(jokes.includes(reply) && readFileSync('src/render/publicWorks.ts', 'utf8').includes(reply));
  assert.ok(jokes.includes('https://www.cityofdubuque.org/1596/Town-Clock'));
});
