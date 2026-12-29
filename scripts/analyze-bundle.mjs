import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Keep the title below 150 decimal KB, using uncompressed bytes. */
export const INITIAL_GAME_JS_BUDGET_BYTES = 149_999;
/** Cumulative JS requested by the page. Offline installation is measured separately. */
export const PLAY_BUDGETS = {
  title: INITIAL_GAME_JS_BUDGET_BYTES,
  settings: 150_000,
  atlas: 500_000,
  gameplay: 3_750_000,
};
/** Per-chunk limit in bytes. */
export const APP_CHUNK_BUDGET_BYTES = 650 * 1024;
export const VENDOR_CHUNK_BUDGET_BYTES = 650 * 1024;

/**
 * @param {string} html
 * @returns {string[]}
 */
export function listedJsFromHtml(html) {
  const files = new Set();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc="([^"]+\.js)"/gi)) {
    files.add(decodeURIComponent(match[1]));
  }
  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = match[0];
    if (!/\brel\s*=\s*["']modulepreload["']/i.test(tag)) continue;
    const href = tag.match(/\bhref\s*=\s*["']([^"']+\.js)["']/i);
    if (href) files.add(decodeURIComponent(href[1]));
  }
  return [...files];
}

/**
 * @param {string} filePath
 * @returns {boolean}
 */
export function isVendorChunk(filePath) {
  const name = path.basename(filePath);
  return /(?:^|-)pixi[.-]/.test(name) || /(?:^|-)analytics[.-]/.test(name);
}

/**
 * @param {string} root
 * @param {string} href
 */
export function distFile(root, href) {
  return path.join(root, href.replace(/^\//, ""));
}

/**
 * @param {string} root
 */
export async function analyzeGameBundle(root = "dist") {
  const html = await readFile(path.join(root, "index.html"), "utf8");
  const listed = listedJsFromHtml(html);
  if (listed.length === 0) throw new Error("Game HTML lists no JavaScript modules");
  return measureScripts(root, listed);
}

/**
 * @param {string} root
 * @param {string[]} listed
 */
export async function measureScripts(root, listed) {
  const chunks = [];
  let initialBytes = 0;
  for (const href of listed) {
    const file = distFile(root, href);
    const size = (await stat(file)).size;
    initialBytes += size;
    chunks.push({ href, bytes: size, vendor: isVendorChunk(href) });
  }
  return { listed, chunks, initialBytes };
}

/**
 * @param {{ listed: string[], chunks: { href: string, bytes: number, vendor: boolean }[], initialBytes: number }} report
 * @param {keyof PLAY_BUDGETS} [phase]
 */
export function assertBundleBudget(report, phase) {
  const oversize = [];
  const budget = phase ? PLAY_BUDGETS[phase] : INITIAL_GAME_JS_BUDGET_BYTES;
  if (report.initialBytes > budget) {
    oversize.push(`${phase ?? "initial game"} JS ${report.initialBytes} bytes exceeds ${budget}`);
  }
  for (const chunk of report.chunks) {
    const limit = chunk.vendor ? VENDOR_CHUNK_BUDGET_BYTES : APP_CHUNK_BUDGET_BYTES;
    if (chunk.bytes > limit) {
      oversize.push(`${chunk.href} ${chunk.bytes} bytes exceeds ${limit}${chunk.vendor ? " (vendor)" : ""}`);
    }
  }
  if (oversize.length) throw new Error(`Bundle budget exceeded:\n- ${oversize.join("\n- ")}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = await analyzeGameBundle(process.argv[2] || "dist");
  console.log(JSON.stringify({
    initialBytes: report.initialBytes,
    budgetBytes: INITIAL_GAME_JS_BUDGET_BYTES,
    chunks: report.chunks,
  }, null, 2));
  assertBundleBudget(report);
  console.log(`Initial game JS ${report.initialBytes} bytes within ${INITIAL_GAME_JS_BUDGET_BYTES}`);
}
