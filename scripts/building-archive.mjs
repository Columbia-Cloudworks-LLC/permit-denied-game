import { expandContent } from "./content-keys.mjs";

// A four-character copy contains a 17-bit backward offset and a 7-bit length.
// Reusing layouts farther back saves more than copying runs longer than 127 characters.
// Keep the alphabet printable and safe inside a JSON string. @@ escapes a literal @.
export const digits = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
export const lengthBase = 128;

/** Restore the raw glob map before the normal package validator runs. */
export function unpackBuildings(archive) {
  let text = "", start = 0;
  for (const match of archive.matchAll(/@@|@([\w-]{4})/g)) {
    text += archive.slice(start, match.index);
    start = match.index + match[0].length;
    if (match[0] === "@@") text += "@";
    else {
      let token = 0;
      for (const c of match[1]) token = token * 64 + digits.indexOf(c);
      const offset = text.length - Math.floor(token / lengthBase);
      text += text.slice(offset, offset + token % lengthBase);
    }
  }
  const rows = JSON.parse(text + archive.slice(start));
  return Object.fromEntries(rows.map(([path, packed, encoded]) =>
    ["./"+path, encoded ? expandContent(packed) : packed]));
}
