// This table is shared by the build and its generated modules. Codes never
// reach disk as authored content, player storage, or the content validator.
const keys = "rotation kind floor id width contents x y w d connections finish partitions at floors h layout a b rooms construction windowStride residential commercial industrial role urbanBands side campaign version openings features parapet chimney sections levels garage awning label traits zones theme porch roof form building style asset facadeDetails township use family".split(" ");
// Digit and punctuation codes cover repeated string literals in building and facade packages.
// Keep quoting in the token so expansion is lossless for both values and keys.
const literals = "shell.layout.json south concrete-bearing city-downtown landmarkOnly downtown-core brick-mixed-use lobby.layout.json roll-up-door faceColor stair-hall/1/hall stair-hall/2/hall stair-hall/3/hall stair-hall/4/hall stair-hall/5/hall stair-hall/0/hall landmark wallColor door weight signboard service-industrial scale flat civic downtown-transition floor.layout.json warningDuration".split(" ");
const codes = "0123456789!#$%&()*+,-./:;<=>?@[]^_";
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
    return index < 0 ? match : "~" + codes[index];
  });
}

/** @param {string} text */
export function expandKeys(text) {
  return text.replace(/~(.)/g, (match, code) => {
    const index = alphabet.indexOf(code);
    if (index >= 0) return '"' + keys[index] + '":';
    const literal = literals[codes.indexOf(code)];
    return literal === undefined ? match : '"' + literal + '"';
  });
}
