// This table is shared by the build and its generated modules. Codes never
// reach disk as authored content, player storage, or the content validator.
const keys = "rotation kind floor id width contents x y w d connections finish partitions at floors h layout a b rooms construction windowStride residential commercial industrial role urbanBands side campaign version openings features parapet chimney sections levels garage awning label traits zones theme porch roof form building style asset facadeDetails township use family".split(" ");
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** @param {string} text */
export function packKeys(text) {
  // Leave literal tildes alone, even in malformed files and escaped strings.
  if (text.includes("~")) return text;
  return text.replace(/"([a-zA-Z]+)":/g, (match, key) => {
    const index = keys.indexOf(key);
    return index < 0 ? match : "~" + alphabet[index];
  });
}

/** @param {string} text */
export function expandKeys(text) {
  return text.replace(/~([A-Za-z])/g, (_, code) => '"' + keys[alphabet.indexOf(code)] + '":');
}
