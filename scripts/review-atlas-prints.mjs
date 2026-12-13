// Builds review-only contact sheets outside the shipped site. Reads offline assets.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createServer } from 'vite';

const out = process.env.OUT || 'artifacts/atlas-photos';
await mkdir(out, {recursive:true});
const server = await createServer({ server: { middlewareMode: true, watch: null, hmr: false, ws: false } });
const items = [];
try {
  const { DESTINATIONS } = await server.ssrLoadModule('/src/world/destinations.ts');
  const { postcard } = await server.ssrLoadModule('/src/render/postcard.ts');
  for (const site of DESTINATIONS) {
    const { src, version } = postcard(site);
    assert.match(version ?? '', /^[a-f0-9]{12}$/, 'Missing photo for ' + site.id);
    items.push({ id: site.id, name: site.name, region: site.regionId, district: site.index,
      primary: site.primary, status: site.status, version, src });
  }
} finally {
  await server.close();
}
items.sort((a,b) => a.region.localeCompare(b.region) || a.district-b.district || +b.primary - +a.primary || a.name.localeCompare(b.name));
const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const digest = new Map();
const caption = (name,region,district) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="26">
  <text x="2" y="17" font-family="DejaVu Sans" font-weight="bold" font-size="12" fill="#222b27">${escape(name.length > 20 ? name.slice(0,19) + '…' : name)}</text>
  <text x="236" y="17" text-anchor="end" font-family="monospace" font-size="11" fill="#853d2e">${region} · ${district}</text>
</svg>`);
const summary = { total: items.length, generated: 0, authored: 0, bytes: 0, generatedBytes: 0, primary: 0, extra: 0, sheets: [] };
for(let offset = 0; offset < items.length; offset += 50) {
  const layers = [];
  const group = items.slice(offset, offset+50);
  for (const [i, item] of group.entries()) {
    const data = await readFile('public' + item.src.split('?')[0]);
    const hash = createHash('sha256').update(data).digest('hex');
    assert.ok(!digest.has(hash), 'Duplicate print: ' + digest.get(hash) + ' and ' + item.id);
    digest.set(hash, item.id);
    item.sha256 = hash;
    const img = sharp(data);
    const { width, height, format } = await img.metadata();
    assert.ok(format === 'webp' && width === 480 && height === 240, item.id);
    item.bytes = data.length;
    summary[item.status]++;
    if (item.status === 'generated') summary.generatedBytes += data.length;
    summary.bytes += data.length;
    summary[item.primary ? 'primary' : 'extra']++;
    const left = i % 5 * 248 + 8, top = Math.floor(i/5) * 150 + 8;
    layers.push({ input: await img.resize(240).toBuffer(), left, top });
    layers.push({ input: caption(item.name,item.region,item.district), left, top:top + 120 });
  }
  const file = 'postcards-' + String(offset/50+1).padStart(2,'0') + '.jpg';
  await sharp({ create: {width:1248, height:Math.ceil(group.length/5)*150 + 8, channels:3, background:'#f4eddc'} })
    .composite(layers).jpeg({quality:91}).toFile(out + '/' + file);
  summary.sheets.push({file, from:group[0].region, to:group.at(-1).region});
}
await writeFile(out + '/photos.json',JSON.stringify({...summary,items},null,2));
await writeFile(out + '/photographs.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Permit Denied · Field photography</title>
<style>body{margin:0;background:#182824;color:#fbf1d8;font:16px system-ui}main{margin:auto;max-width:1248px;padding:2vw}
h1{font:700 clamp(32px,5vw,68px) Georgia;margin:.3em 0}small,a{font:bold 14px monospace;color:#ffd363}a{display:inline-block;padding:10px}
section{margin:2rem 0}h2{font:600 20px Georgia}img{width:100%;height:auto}p{max-width:72ch;line-height:1.55}</style>
<main id="top"><small>COUNTY MOTOR POOL &nbsp; / &nbsp; FIELD PHOTOGRAPHY</small><h1>Summer on the road</h1>
<p>${items.length} unique Pixi photographs cover ${summary.generated} generated destinations and ${summary.authored} authored plans. Each print shows the actual playable layout. GeoNames supplies the locations. The streets and buildings are game interpretations.</p>
<nav>${summary.sheets.map((s,i)=>`<a href="#s${i}">${i+1} · ${s.from}–${s.to}</a>`).join('')}</nav>
${summary.sheets.map((s,i)=>`<section id="s${i}"><h2>Plate ${i+1} &nbsp; ${s.from} to ${s.to} <a href="#top">Index ↑</a></h2><a style="display:block;padding:0" href="${s.file}"><img loading="lazy" src="${s.file}" alt="${escape(items.slice(i*50,i*50+50).map(p=>p.name).join(', ')).replaceAll('"','&quot;')}"></a></section>`).join('')}</main></html>`);
console.log(JSON.stringify(summary));
