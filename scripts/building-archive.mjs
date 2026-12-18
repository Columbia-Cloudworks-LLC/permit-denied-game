import { expandContent } from "./content-keys.mjs";

/** Restore the raw glob map before the normal package validator runs. */
export function unpackBuildings(archive) {
  let text = "", start = 0;
  for (const match of archive.matchAll(/@@|@([0-9a-z]{3})([0-9a-z]{2})/g)) {
    text += archive.slice(start, match.index);
    start = match.index + match[0].length;
    if (match[0] === "@@") text += "@";
    else {
      const offset = text.length - parseInt(match[1],36);
      text += text.slice(offset, offset + parseInt(match[2],36));
    }
  }
  const rows = JSON.parse(text + archive.slice(start));
  return Object.fromEntries(rows.map(([path, packed, encoded]) =>
    ["./"+path, encoded ? expandContent(packed) : packed]));
}
