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

/** Index the interiors of matches too, so the next building can reuse any
 * part of a repeated layout. Never copy from within the current run. */
function encodeRuns(text) {
  const last = new Map();
  const min = 6;
  let result = "";
  for (let i = 0; i < text.length;) {
    const candidates = last.get(text.slice(i, i + min)) ?? [];
    let distance = 0, length = min - 1;
    for (const prev of candidates) {
      if (i - prev >= 64 ** 4 / lengthBase || i - prev < min) continue;
      let n = min;
      while (n < lengthBase - 1 && prev + n < i && i + n < text.length && text[prev + n] === text[i + n]) n++;
      if (n > length) {
        distance = i - prev;
        length = n;
      }
    }
    if (distance) {
      const token = distance * lengthBase + length;
      result += "@" + digits[token >> 18] + digits[(token >> 12) & 63] + digits[(token >> 6) & 63] + digits[token & 63];
    } else {
      result += text[i] === "@" ? "@@" : text[i];
      length = 1;
    }
    const end = i + length;
    for (; i < end; i++) {
      const key = text.slice(i, i + min);
      const entries = last.get(key) ?? [];
      entries.unshift(i);
      // Common prefixes recur across many layouts in the wider lookback window.
      if (entries.length > 128) entries.pop();
      last.set(key, entries);
    }
  }
  return result;
}
