// This table is shared by the build and its generated modules. Codes never
// reach disk as authored content, player storage, or the content validator.
const keys = "rotation kind floor id width contents x y w d connections finish partitions at floors h layout a b rooms construction windowStride residential commercial industrial role urbanBands side campaign version openings features parapet chimney sections levels garage awning label traits zones theme porch roof form building style asset facadeDetails township use family".split(" ");
// Digit and punctuation codes cover repeated string literals in building and facade packages.
// Keep quoting in the token so expansion is lossless for both values and keys.
const literals = "shell.layout.json south concrete-bearing city-downtown landmarkOnly downtown-core brick-mixed-use lobby.layout.json roll-up-door faceColor stair-hall/1/hall stair-hall/2/hall stair-hall/3/hall stair-hall/4/hall stair-hall/5/hall stair-hall/0/hall landmark wallColor door weight signboard service-industrial scale flat civic downtown-transition floor.layout.json warningDuration ############ office.layout.json concrete village-main-street stair-hall/6/hall borough-mixed loading shop governors-mansion city-borough text warehouse entry-steps production suburban stair-hall/7/hall shared-circulation shared-hall/1/hall capacityThreshold storefront industrial stair-hall.layout.json living monument gx gy display-glazing east rooftop-sign trimColor textColor interior bathroom kitchen living-room hall storage office bedroom apartment retail stairs windows room layout.json parking garage shed public front rear".split(" ");
const codes = "0123456789!#$%&()*+,-./:;<=>?@[]^"; // Reserve ~_ for a second bank of literal codes.
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** @param {string} text */
export function packKeys(text) {
  // Leave literal tildes alone, even in malformed files and escaped strings.
  if (text.includes("~")) return text;
  return text.replace(/"([a-zA-Z]+)":/g, (match, key) => {
    const index = keys.indexOf(key);
    return index < 0 ? match : "~" + alphabet[index];
  }).replace(/"([^"]+)"/g, (match, value) => {
    const index = literals.indexOf(value);
    if (index < 0 || index >= codes.length + alphabet.length) return match;
    return index < codes.length ? "~" + codes[index] : "~_" + alphabet[index - codes.length];
  });
}

/** @param {string} text */
export function expandKeys(text) {
  return text.replace(/~_(.)|~(.)/g, (match, extra, code) => {
    const index = alphabet.indexOf(extra ?? code);
    if (!extra && index >= 0) return '"' + keys[index] + '":';
    if (extra && index < 0) return match;
    const literal = literals[extra ? codes.length + index : codes.indexOf(code)];
    return literal === undefined ? match : '"' + literal + '"';
  });
}

// Outside a quoted JSON string neither numbers (including exponents) nor
// true, false or null contain these letters. Use each letter for a comma
// followed by its key. Skip existing tokens whole, including extended codes.
const pairs = /"(?:\\.|[^"\\])*"|~_.|~.|,~([A-DF-Zbcdghijkmopqvwxyz])/g;
const singles = /"(?:\\.|[^"\\])*"|~_.|~.|([A-DF-Zbcdghijkmopqvwxyz])/g;

/** @param {string} text */
export function packContent(text) {
  if (text.includes("~")) return text;
  return packKeys(text).replace(pairs, (match, key) => key ?? match);
}

/** @param {string} text */
export function expandContent(text) {
  return expandKeys(text.replace(singles, (match, key) => key ? ",~" + key : match));
}
