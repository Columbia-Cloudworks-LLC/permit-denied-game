import { digits, lengthBase } from "./building-archive.mjs";
import { packContent } from "./content-keys.mjs";
import { glob, readFile } from "node:fs/promises";

/** Authored content that ships as raw JSON text: building packages and regional landmark packages. */
const CONTENT_JSON = /\/src\/world\/(?:data|landmarkData)\/.+\.json$/;

/**
 * The same JSON without indentation. Text that does not parse is returned untouched, so the
 * runtime still reports the malformed file by its path.
 * @param {string} text
 */
export function compactJsonText(text) {
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return text;
  }
}

/**
 * A `?raw` import of authored content JSON, as its file path; anything else is null.
 * @param {string} id
 */
export function rawContentJsonPath(id) {
  const [file, query] = id.split("?");
  return query === "raw" && file && CONTENT_JSON.test(file.replaceAll("\\", "/")) ? file : null;
}

/**
 * Authored content JSON is imported as raw text and pretty-printed for review. Production builds
 * ship it compacted, which keeps the `buildings` chunk and the initial payload inside their budgets.
 * @returns {import("vite").Plugin}
 */
export function compactRawJson() {
  // Definitions are imported eagerly by *path* for validation and diagnostics.
  // Share just the immutable string when two files have identical contents.
  // Sort before choosing the owner so loading order cannot change the output.
  const owners = new Map();
  return {
    name: "compact-raw-json",
    apply: "build",
    enforce: "pre",
    async buildStart() {
      owners.clear();
      const paths = [];
      for await (const file of glob("src/world/{data,landmarkData}/**/*.json")) paths.push(file.replaceAll("\\", "/"));
      for (const file of paths.sort()) {
        const text = compactJsonText(await readFile(file, "utf8"));
        if (!owners.has(text)) owners.set(text, "/" + file);
      }
    },
    async load(id) {
      // In production, share repeated runs across the entire eager catalog.
      // Dev still uses Vite's file glob and its per-file hot reload.
      if (id.replaceAll("\\", "/").endsWith("/src/world/data/buildings/packages.ts")) {
        const files = await buildingArchive();
        for (const path of files.paths) this.addWatchFile(path);
        return `import { unpackBuildings } from "/scripts/building-archive.mjs";
          export const buildingPackages = unpackBuildings(${JSON.stringify(files.archive)});`;
      }
      const file = rawContentJsonPath(id);
      if (!file) return null;
      const text = compactJsonText(await readFile(file, "utf8"));
      const owner = owners.get(text);
      if (owner && !file.replaceAll("\\", "/").endsWith(owner)) {
        return `export { default } from ${JSON.stringify(owner + "?raw")}`;
      }
      const packed = packContent(text);
      // Small shared definitions cost more to unpack than they save.
      if (packed.length + 32 >= text.length) return `export default ${JSON.stringify(text)}`;
      return `import { expandContent } from "/scripts/content-keys.mjs"; export default expandContent(${JSON.stringify(packed)})`;
    },
  };
}

/** A single sorted stream lets layouts reuse earlier names and coordinate sequences. */
export async function buildingArchive() {
  const paths = [];
  for await (const path of glob("src/world/data/buildings/**/*.{building,layout}.json")) paths.push(path.replaceAll("\\", "/"));
  const rows = [];
  for (const path of paths.sort()) {
    const text = compactJsonText(await readFile(path, "utf8"));
    const packed = packContent(text);
    rows.push([path.slice("src/world/".length), packed, packed !== text]);
  }
  return { paths, archive: encodeRuns(JSON.stringify(rows)) };
}

/** Pick the cheapest sequence of literals and back-references. Greedy
 * longest-match encoding can hide a longer match starting one byte later.
 * The runtime decoder and its archive format are unchanged. */
function encodeRuns(text) {
  const min = 6, last = new Map();
  const n = text.length;
  const cost = new Uint32Array(n + 1).fill(0xffffffff);
  const offset = new Uint32Array(n + 1), span = new Uint8Array(n + 1);
  cost[0] = 0;
  for (let i = 0; i < n; i++) {
    // These literals take two characters in the generated JavaScript string.
    const literal = cost[i] + ('@"\\'.includes(text[i]) ? 2 : 1);
    if (literal < cost[i + 1]) {
      cost[i + 1] = literal;
      span[i + 1] = 1;
    }
    const key = text.slice(i, i + min);
    const entries = last.get(key) ?? [];
    let covered = min - 1;
    for (const prev of entries) {
      const distance = i - prev;
      if (distance >= 64 ** 4 / lengthBase) break;
      if (distance < min) continue;
      const end = Math.min(lengthBase - 1, distance, n - i);
      if (end <= covered || text[prev + covered] !== text[i + covered]) continue;
      let length = min;
      while (length < end && text[prev + length] === text[i + length]) length++;
      // All copies cost five characters regardless of distance. Only consider
      // lengths that haven't already been offered by a nearer prefix.
      for (let j = covered + 1; j <= length; j++) {
        if (cost[i] + 5 < cost[i + j]) {
          cost[i + j] = cost[i] + 5;
          offset[i + j] = distance;
          span[i + j] = j;
        }
      }
      covered = Math.max(covered, length);
      if (covered === lengthBase - 1) break;
    }
    entries.unshift(i);
    if (entries.length > 128) entries.pop();
    last.set(key, entries);
  }
  const result = [];
  for (let end = n; end > 0; end -= span[end]) {
    if (span[end] === 1) result.push(text[end - 1] === "@" ? "@@" : text[end - 1]);
    else {
      const token = offset[end] * lengthBase + span[end];
      result.push("@" + digits[token >> 18] + digits[(token >> 12) & 63] + digits[(token >> 6) & 63] + digits[token & 63]);
    }
  }
  return result.reverse().join("");
}

/**
 * Share region and feature codes in the generated atlas. Emit ordinary array
 * literals so the browser does no unpacking when the map opens.
 * @param {unknown[][]} rows
 */
export function placeRowsModule(rows) {
  const codes = new Map();
  const records = rows.map(row => {
    const values = row.map((value, column) => {
      if ((column !== 2 && column !== 9) || typeof value !== "string") return JSON.stringify(value);
      if (!codes.has(value)) codes.set(value, "code" + codes.size);
      return codes.get(value);
    });
    return "[" + values.join(",") + "]";
  });
  const declarations = Array.from(codes, ([code, name]) => "const " + name + "=" + JSON.stringify(code) + ";");
  return declarations.join("\n") + "\nexport const PLACES=[" + records.join(",") + "];";
}
