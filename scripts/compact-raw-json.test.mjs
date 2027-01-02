import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { compactJsonText, compactRawJson, rawContentJsonPath } from "./compact-raw-json.mjs";

describe("raw content JSON compaction", () => {
  it("drops indentation and keeps the data", () => {
    const pretty = '{\n  "id": "ranch",\n  "rooms": [\n    { "w": 0.5 }\n  ]\n}\n';
    const compact = compactJsonText(pretty);
    assert.equal(compact, '{"id":"ranch","rooms":[{"w":0.5}]}');
    assert.deepEqual(JSON.parse(compact), JSON.parse(pretty));
  });

  it("passes malformed text through so the runtime can name the file", () => {
    assert.equal(compactJsonText('{ "id": '), '{ "id": ');
  });

  it("only claims raw imports of authored content", () => {
    assert.equal(rawContentJsonPath("/repo/src/world/data/buildings/ranch/main.building.json?raw"), "/repo/src/world/data/buildings/ranch/main.building.json");
    assert.equal(rawContentJsonPath("C:\\repo\\src\\world\\landmarkData\\a\\main.layout.json?raw"), "C:\\repo\\src\\world\\landmarkData\\a\\main.layout.json");
    assert.equal(rawContentJsonPath("/repo/src/world/data/vehicles/dozer.vehicle.json"), null);
    assert.equal(rawContentJsonPath("/repo/public/terrain/ground.json?raw"), null);
    assert.equal(rawContentJsonPath("/repo/src/render/thirdPartyNotices.txt?raw"), null);
  });

  it("is a build-only plugin that loads ahead of the raw loader", async () => {
    const plugin = compactRawJson();
    assert.equal(plugin.apply, "build");
    assert.equal(plugin.enforce, "pre");
    const load = /** @type {(id: string) => Promise<string | null>} */ (plugin.load);
    assert.equal(await load("/repo/src/main.ts"), null);
    const file = fileURLToPath(new URL("../src/world/data/shared/construction/timber-house.construction.json", import.meta.url));
    const source = await load(file + "?raw");
    assert.match(String(source), /^export default "\{/);
    assert.doesNotMatch(String(source), /\\n/);
  });
});

import { packContent, expandContent, packKeys, expandKeys } from "./content-keys.mjs";
import { glob, readFile } from "node:fs/promises";

describe("production key dictionary", () => {
  it("round trips every building and landmark byte for byte after compaction", async () => {
    let saved = 0;
    for await (const path of glob("src/world/{data,landmarkData}/**/*.json")) {
      const text = compactJsonText(await readFile(path, "utf8"));
      const module = packContent(text);
      if (module !== text) assert.equal(expandContent(module), text, path);
      const packed = packKeys(text);
      if (packed === text) continue;
      saved += text.length - packed.length;
      assert.equal(expandKeys(packed), text, path);
    }
    assert.ok(saved > 50000);
  });

  it("expands the last dictionary slot and leaves unknown keys alone", () => {
    const text = '{"family":"home","unlisted":"value"}';
    const packed = packKeys(text);
    assert.equal(packed, '{~z"home","unlisted":"value"}');
    assert.equal(expandKeys(packed), text);
  });

  it("preserves adjacent numeric codes and unrecognized content", () => {
    const text = '{"side":"south","kind":"roll-up-door","faceColor":4321,"other":"southwest"}';
    const packed = packKeys(text);
    assert.ok(packed.includes("~1") && packed.includes("~8"));
    assert.equal(expandKeys(packed), text);
    assert.equal(packKeys('{"id":"~1"}'), '{"id":"~1"}');
  });

  it("distinguishes extended literals from keys and preserves unknown tokens", () => {
    const text = '{"kind":"display-glazing","side":"east","gx":2,"gy":3}';
    const packed = packKeys(text);
    assert.ok(packed.includes("~_"));
    assert.equal(expandKeys(packed), text);
    assert.equal(expandKeys("~_!"), "~_!");
  });

  it("never mistakes literal codes for keys", () => {
    const literal = '{"id":"~A","contents":[]}';
    assert.equal(packKeys(literal), literal);
  });
});

it("links only identical compact content and keeps each original raw path importable", async () => {
  const plugin = compactRawJson();
  await plugin.buildStart();
  let shared = 0;
  for await (const path of glob("src/world/{data,landmarkData}/**/*.json")) {
    const file = fileURLToPath(new URL("../" + path.replaceAll("\\", "/"), import.meta.url));
    const module = await plugin.load(file + "?raw");
    const link = /^export \{ default \} from "(.*)\?raw"$/.exec(module);
    if (!link) continue;
    const owner = fileURLToPath(new URL(".." + link[1], import.meta.url));
    assert.notEqual(owner, file);
    assert.equal(compactJsonText(await readFile(file, "utf8")), compactJsonText(await readFile(owner, "utf8")));
    assert.doesNotMatch(await plugin.load(owner + "?raw"), /export \{/);
    shared++;
  }
  assert.ok(shared > 0);
});

it("keeps key letters inside strings and excludes JSON literals and exponents", () => {
  const text = JSON.stringify({ id: 'A,B"CG', kind: true, floor: 1e-12, x: false, y: null, w: "display-glazing", d: "east" });
  assert.ok(packContent(text).length < packKeys(text).length);
  assert.equal(expandContent(packContent(text)), text);
  assert.equal(packContent('{"id":"~A","width":4}'), '{"id":"~A","width":4}');
});

it("preserves literal pipe codes and restores repeated layout phrases before key expansion", () => {
  const literal = JSON.stringify({ id: "|A", layout: "main.layout.json" });
  assert.equal(packContent(literal), literal);
  const text = JSON.stringify({ layout: "wings.layout.json", room: "filing-cabinet" });
  assert.match(packContent(text), /\|[A-Za-z]/);
  assert.equal(expandContent(packContent(text)), text);
});

it("keeps extended phrase tokens separate from adjacent digits and literals", () => {
  const source = JSON.stringify(["false", "285714285714", "room", '####","###', "88888888", "8888888888888888", "00000000000000000", "G0H0I"]);
  const packed = packContent(source);
  assert.match(packed, /\|[0-9]/);
  assert.doesNotMatch(packed, /\|undefined/);
  assert.equal(expandContent(packed), source);
});

it("restores the complete eager building glob with canonical paths and content", async () => {
  const { buildingArchive } = await import("./compact-raw-json.mjs");
  const { unpackBuildings } = await import("./building-archive.mjs");
  const { archive } = await buildingArchive();
  const files = unpackBuildings(archive);
  const expected = {};
  for await (const path of glob("src/world/data/buildings/**/*.json")) {
    if (!/\.(building|layout)\.json$/.test(path)) continue;
    expected["./"+path.replaceAll("\\","/").slice("src/world/".length)] = compactJsonText(await readFile(path,"utf8"));
  }
  assert.deepEqual(files,expected);
});

it("shares atlas codes without changing any place, alias or coordinate", async () => {
  const { placeRowsModule } = await import("./compact-raw-json.mjs");
  const { PLACES } = await import("../src/world/places.ts");
  const source = placeRowsModule(PLACES);
  const packed = await import("data:text/javascript," + encodeURIComponent(source));
  assert.deepEqual(packed.PLACES, PLACES);
});
