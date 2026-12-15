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
