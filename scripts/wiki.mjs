import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { dialogue } from './wiki-dialogue.mjs';

const repo = 'https://github.com/Columbia-Cloudworks-LLC/permit-denied-game';
const templates = 'docs/wiki';
const out = 'artifacts/wiki';
const pages = [
  'Home', '_Sidebar', 'The-Permit-Denied-Design-Bible', 'The-Big-List-of-Jokes',
  'The-Master-City-Directory', 'The-Asset-Design-Bible', 'The-Destruction-Design-Bible',
];
const number = n => n.toLocaleString('en-US');
const byId = (a, b) => a.id.localeCompare(b.id, 'en');
const anchor = title => title.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-');
const source = (label, file) => '[' + label + '](' + repo + '/blob/main/' + file + ')';

export function table(headers, rows) {
  assert.ok(rows.length, 'Empty wiki table: ' + headers);
  const row = values => {
    assert.equal(values.length, headers.length);
    return '| ' + values.map(value => {
      assert.ok(value != null && String(value).trim(), 'Empty cell in ' + headers);
      return String(value).replaceAll('|', '\\|').replace(/\r?\n/g, ' ');
    }).join(' | ') + ' |';
  };
  return [row(headers), row(headers.map(() => '---')), ...rows.map(row)].join('\n');
}

function unique(rows, name) {
  const ids = new Set(rows.map(r => r.id));
  assert.ok(ids.size && !ids.has(undefined) && ids.size === rows.length, 'Missing or repeated ' + name + ' ID');
}

export async function catalogs() {
  // Match the in-game City Index. Loading through Vite resolves the same JSON
  // packages, plan imports and generated variants without opening a port.
  const server = await createServer({
    configFile: false, logLevel: 'error', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
  });
  const load = path => server.ssrLoadModule('/src/' + path + '.ts');
  try {
    const { DESTINATIONS } = await load('world/destinations');
    const { regionById } = await load('world/regions');
    const { CAPITOL_COUNTY_INDEX } = await load('world/districtInfo');
    const { cityHistory, compareVersions } = await load('world/cityHistory');
    const { planCards } = await load('world/planCards');
    const { ARCHETYPES } = await load('world/archetypes');
    const { ASSET_CATALOG } = await load('world/catalog');
    const { BUILDING_SITES } = await load('world/buildingSites');
    const { vehicleFiles } = await load('vehicle/definitions');
    const { BRANDS, brandsForRegion } = await load('world/regionalData');
    const { legendJobs, legendFor } = await load('game/legendJobs');
    const { volumes, notices } = await load('game/porvenirPress');
    const { gags, leaving, offended } = await load('game/divineDialogue');
    const { speakers } = await load('game/retribution');
    const cities = DESTINATIONS.map(site => {
      const region = regionById(site.regionId);
      const history = cityHistory(site);
      const authored = site.status === 'authored';
      assert.ok(region && /^gn-\d+$/.test(site.id), 'Unknown atlas entry ' + site.id);
      assert.ok(authored === Boolean(history.firstPlan) && authored === Boolean(planCards[site.id]),
        'Reconcile city history and plan for ' + site.id);
      assert.ok(compareVersions(history.introduced, history.firstPlan ?? history.updated) <= 0 &&
        compareVersions(history.firstPlan ?? history.introduced, history.updated) <= 0, 'Check dates for ' + site.id);
      return {
        ...site, ...history, region, card: planCards[site.id],
        layout: authored ? 'Authored' : site.index === CAPITOL_COUNTY_INDEX ? 'Estate' : 'Procedural',
      };
    });
    const regions = [...new Map(cities.map(c => [c.region.id, c.region])).values()]
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
    const buildings = [...ARCHETYPES].sort(byId);
    const props = [...ASSET_CATALOG].sort(byId);
    const sites = [...BUILDING_SITES].sort(byId);
    const vehicles = Object.values(vehicleFiles).sort(byId);
    for (const [name, rows] of Object.entries({ cities, buildings, props, sites, vehicles })) unique(rows, name);
    return { cities, regions, buildings, props, sites, vehicles, BRANDS, brandsForRegion,
      legendJobs, legendFor, volumes, notices, gags, leaving, offended, speakers, missions: dialogue() };
  } finally {
    await server.close();
  }
}

const cityLink = city => '[' + city.name + '](https://permitdenied.app/?mode=challenge&destination=' + city.id + ')';
const cityOrder = (a, b) => a.name.localeCompare(b.name, 'en') || byId(a, b);

function directory({ cities, regions }) {
  const sections = [];
  for (const [country, title] of [['US', 'United States'], ['CA', 'Canada']]) {
    const group = regions.filter(r => r.country === country);
    sections.push('## ' + title, group.map(r => '[' + r.postal + '](#' + anchor(r.name) + ')').join(' · '));
    for (const region of group) {
      const entries = cities.filter(c => c.regionId === region.id).sort(cityOrder);
      sections.push('### ' + region.name, table(
        ['Destination', 'District', 'Population', 'Layout', 'Playable', 'Authored', 'Updated'],
        entries.map(c => [cityLink(c), region.kind === 'district' ? 'Federal' : c.index,
          c.population === null ? '—' : number(c.population), c.layout, c.introduced, c.firstPlan ?? '—', c.updated]),
      ));
    }
  }
  const plans = cities.filter(c => c.card).sort(cityOrder);
  const counts = ['Authored', 'Procedural', 'Estate'].map(key => cities.filter(c => c.layout === key).length);
  return {
    cityCount: number(cities.length), planCount: plans.length,
    layouts: table(['All stops', 'Authored', 'Procedural', 'Estate'], [[number(cities.length), ...counts.map(number)]]),
    plans: table(['Destination', 'Region', 'Plan ID', 'First landmark on the map card'],
      plans.map(c => [cityLink(c), c.regionId, c.card.id, c.card.landmark])),
    cities: sections.join('\n\n'),
  };
}

function assets({ buildings, props, sites, vehicles }) {
  const profiles = [...new Set(props.map(p => p.destruction))].sort();
  return {
    buildingCount: buildings.length, propCount: props.length, siteCount: sites.length, vehicleCount: vehicles.length,
    buildings: table(['Building ID', 'Width × depth in cells', 'Floors', 'Roof', 'Construction preset'],
      buildings.map(b => [b.id, b.w + ' × ' + b.d, b.floors, b.roof, b.construction.id])),
    sites: table(['Site ID', 'Buildings', 'Equipment'],
      sites.map(s => [s.id, s.buildings.length, s.equipment.length])),
    props: table(['Prop ID', 'Family', 'Material', 'Break behavior', 'Variants'],
      props.map(p => [p.id, p.family, p.material, p.destruction, p.variants])),
    vehicles: table(['Vehicle ID', 'Name', 'Family', 'Body'],
      vehicles.map(v => [v.id, v.name, v.family, v.body])),
    profiles: table(['Profile', 'Props', 'Examples to test'], profiles.map(profile => {
      const group = props.filter(p => p.destruction === profile);
      return [profile, group.length, group.filter(p => !p.immovable).slice(0, 3).map(p => p.id).join(', ') || 'Fixed objects only'];
    })),
  };
}

function humor(data) {
  const { regions, BRANDS, brandsForRegion, legendJobs, legendFor, volumes, notices, gags,
    speakers, offended, leaving, missions } = data;
  const where = match => regions.filter(match).map(r => r.id).sort().join(', ') || 'None';
  const index = missions.map(m => '[' + m.title + '](#' + anchor(m.title) + ')').join(' · ');
  const scripts = missions.map(({ title, path, lines }) => '### ' + title + '\n\n' +
    table(['Cue', 'Game text', 'Source'], lines.map(({ cue, text, line }) =>
      [cue, text, source('L' + line, path + '#L' + line)])));
  return {
    missionCount: missions.length, lineCount: missions.reduce((n, m) => n + m.lines.length, 0),
    dialogue: [index, ...scripts].join('\n\n'),
    brands: table(['Business', 'Sign', 'Eligible regions'], BRANDS.map(b => [
      b.label, b.signText, where(r => brandsForRegion(r).some(candidate => candidate.id === b.id)),
    ])),
    legends: table(['Job', 'What you do', 'Eligible regions'], Object.entries(legendJobs)
      .map(([id, job]) => [job.title, job.tip, where(r => legendFor(r.id) === id)])),
    press: volumes.map(v => '### ' + v.title + '\n\n' + table(['Desk', 'Headline', 'Story'], v.stories)).join('\n\n'),
    board: Object.values(notices).map(n => '- ' + n).join('\n'),
    acts: table(['Act', 'What you do', 'Base line'], Object.values(gags)),
    painted: offended({ speaker: 'Jesus', origin: '[city]', joke: 0 }, true).text,
    reactions: table(['Speaker', 'When you bring down the site', 'When you leave'], speakers.map(speaker => {
      const variations = [0, 5, 10, 15].map(joke => offended({ speaker, origin: '[city]', joke }).text);
      return [speaker, variations.join(' / '), leaving[speaker]];
    })),
  };
}

// Resolve ordinary repository Markdown links for GitHub's separate wiki.
// Fail CI on a moved guide or an unknown insertion instead of publishing a broken page.
export function render(template, values) {
  return template.replace(/\]\((\.{1,2}\/[^)]+)\)/g, (_, target) => {
    const [file, fragment] = target.split('#');
    const path = posix.normalize(posix.join(templates, file));
    assert.ok(!path.startsWith('../') && existsSync(path), 'Broken link ' + target);
    const page = posix.basename(path, '.md');
    const url = path === templates + '/' + page + '.md' && pages.includes(page)
      ? repo + '/wiki/' + page : repo + '/blob/main/' + path;
    return '](' + url + (fragment ? '#' + fragment : '') + ')';
  }).replace(/\{\{(\w+)\}\}/g, (_, key) => {
    assert.ok(Object.hasOwn(values, key), 'Missing wiki field ' + key);
    return String(values[key]);
  }).trim() + '\n';
}

export function buildPages(data) {
  const values = { ...directory(data), ...assets(data), ...humor(data) };
  const output = new Map();
  for (const name of pages) {
    const file = name + '.md';
    const template = readFileSync(templates + '/' + file, 'utf8').replaceAll('\r\n', '\n');
    const body = render(template, values);
    const hash = createHash('sha256').update(body).digest('hex');
    output.set(file, '<!-- Managed by docs/wiki. Body SHA256 ' + hash + ' -->\n' + body);
  }
  validatePages(output);
  return output;
}

export function validatePages(output) {
  const headings = body => new Set([...body.matchAll(/^#{1,6} (.+)$/gm)].map(m => anchor(m[1])));
  const targets = new Map([...output].map(([name, body]) => [repo + '/wiki/' + name.slice(0, -3), headings(body)]));
  for (const [name, body] of output) {
    assert.doesNotMatch(body, /\{\{|\}\}|\bundefined\b/, 'Unresolved content in ' + name);
    for (const [, link] of body.matchAll(/\]\(([^)]+)\)/g)) {
      const [url, section] = link.split('#');
      const dest = url || repo + '/wiki/' + name.slice(0, -3);
      if (dest.startsWith(repo + '/blob/main/') && section && dest.endsWith('.md') && !targets.has(dest)) {
        targets.set(dest, headings(readFileSync(dest.slice((repo + '/blob/main/').length), 'utf8')));
      }
      if (dest.startsWith(repo + '/wiki/')) assert.ok(targets.has(dest), 'Missing wiki page ' + dest);
      if (section && targets.has(dest)) assert.ok(targets.get(dest).has(section), name + ' links to missing section ' + link);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = buildPages(await catalogs());
  mkdirSync(out, { recursive: true });
  for (const [file, body] of output) {
    writeFileSync(out + '/' + file, body);
    console.log(file, Buffer.byteLength(body), 'bytes');
  }
}
