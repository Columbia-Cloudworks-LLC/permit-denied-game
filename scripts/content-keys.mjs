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

// Common runs in the packed layouts, openings and construction definitions.
// The build and loader share the same table. Pipe is reserved by this pass,
// so a source containing it follows the ordinary verbatim module path.
const phraseCodes = alphabet + "0123456789";
const phrases = [
  ",~f{~qfalse,~lfalsegtruehfalsekfalse}o{~W0X0Y0}",
  ",~f{~qfalse,~lfalsegfalsehfalsekfalse}o{~W0X0Y0}",
  ",~e[{~C0b~1N0.5B~+}]",
  "N0.5,~E0.3},{~R\"east-home/",
  "N0.5,~E0.3},{~R\"west-home/",
  "N0.5,~E0.35},{~R",
  "N0.5,~E0.3},{~R",
  "N0.5,~E0.",
  ",~n{~y[",
  "],~s[",
  "],~u[",
  "],~/:[",
  ".layout.json\"",
  "C0G0H0I1J1L",
  "A0},{~D\"",
  "A0}]}]",
  "},{~C",
  "},{~D\"",
  ",\"coreCollapse\":{\"supports\":[",
  "},{~G",
  ",\"floorVoids\":[",
  "\"office-desk\"",
  "\"filing-cabinet\"",
  "\"counter\"",
  "\"toilet\"",
  "\"cabinet\"",
  "\"shared-hall/",
  "\"stair-hall/",
  "\"west-home/",
  "\"office-skyscraper\"",
  "MtrueT[{~D\"",
  "MfalseT[{~D\"",
  "\"tile\"F[",
  "\"plank\"F[",
  ",\"fallDuration\":",
  ",\"maxRepeats\":1",
  ",~_F:",
  ",~_T:",
  ",~_U:",
  // Recurring room paths and fractional coordinates in the compact layouts.
  '/living"S', "33333333", "66666666", "00000000", "99999999",
  // Repeated room identifiers, coordinates and opening dimensions.
  "285714285714", '/hall"', "22222222", '"G0.', '[{~D"', "b~1,~E",
  "H0.1I0.", "],~e[{~C0b~1N0.", "false", "G0H0I", "]}Mtrue", "room", "},{~",
  '####","###', "88888888", '"B~_', '"guest-hall/', '~d1D"',
];

/** @param {string} text */
export function packContent(text) {
  if (text.includes("~") || text.includes("|")) return text;
  let packed = packKeys(text).replace(pairs, (match, key) => key ?? match);
  for (const [i, phrase] of phrases.entries()) {
    // A phrase can start with the letter or digit of an earlier token.
    packed = packed.replaceAll(phrase, (match, at, source) => source[at - 1] === "|" ? match : "|" + phraseCodes[i]);
  }
  return packed;
}

/** @param {string} text */
export function expandContent(text) {
  const packed = text.replace(/\|([A-Za-z0-9])/g, (match, key) => phrases[phraseCodes.indexOf(key)] ?? match);
  return expandKeys(packed.replace(singles, (match, key) => key ? ",~" + key : match));
}
