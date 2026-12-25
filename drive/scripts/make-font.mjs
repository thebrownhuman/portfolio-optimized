// Extracts the few Baloo 2 glyphs used as 3D letters into src/glyphs.json.
// Run again (npm run font) only when CHARS changes.
import { readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";

const CHARS = "SHIVANMR";
const file = "node_modules/@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff";
const buf = readFileSync(file);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

const glyphs = {};
for (const ch of new Set(CHARS)) {
  const glyph = font.charToGlyph(ch);
  const commands = glyph.path.commands.map((c) =>
    [c.type, c.x1, c.y1, c.x2, c.y2, c.x, c.y].filter((v) => v !== undefined)
  );
  glyphs[ch] = { advance: glyph.advanceWidth, commands };
}
writeFileSync("src/glyphs.json", JSON.stringify({ unitsPerEm: font.unitsPerEm, glyphs }));
console.log(`${Object.keys(glyphs).length} glyphs, unitsPerEm ${font.unitsPerEm}`);
