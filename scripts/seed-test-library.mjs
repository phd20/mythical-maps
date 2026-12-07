// Writes the preset library of the test vault (spec pin-presets, bead 3.6) into the plugin's
// data.json, with the ids that `Maps/presets.map` names in `from`. Other settings stay as they are.
// Usage: npm run fixtures:library   (then reload the plugin or restart Obsidian)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** libtown1 differs from the map's Town (colour); libdung1 matches the map's Dungeon; libgone1 is absent. */
export const TEST_LIBRARY = [
  { id: "libtown1", name: "Town", style: { iconGlyph: "castle", iconColor: "#1F77B4" } },
  { id: "libdung1", name: "Dungeon", style: { iconGlyph: "skull", iconColor: "#4A4A4A", iconShape: "shield" } },
  { id: "libinn01", name: "Inn", style: { iconGlyph: "beer", iconColor: "#B8860B", iconSize: "small" } },
];

/** `data` with the test library set. Pure. */
export function withTestLibrary(data) {
  return { ...data, presetLibrary: TEST_LIBRARY.map((p) => ({ ...p, style: { ...p.style } })) };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "test-vault", ".obsidian", "plugins", "mythical-maps");
  const file = resolve(root, "data.json");
  const current = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  mkdirSync(root, { recursive: true });
  writeFileSync(file, JSON.stringify(withTestLibrary(current), null, 2) + "\n");
  console.log(`wrote the test library (${TEST_LIBRARY.length} presets) to ${file}`);
}
