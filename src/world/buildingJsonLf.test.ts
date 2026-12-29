import { describe, expect, it } from "vitest";
import { buildingPackages } from "./data/buildings/packages";
import { BUILDING_FILES, parseContentFiles } from "./archetypes";

const RAW_BUILDING_TEXT = import.meta.glob<string>(
  ["./data/**/*.building.json", "./data/**/*.layout.json", "./data/**/*.construction.json"],
  { eager: true, query: "?raw", import: "default" },
);

describe("authored building JSON line endings", () => {
  it("retains every raw building byte and path in Vite order", () => {
    const expected = Object.entries(RAW_BUILDING_TEXT).filter(([file]) => /\.(building|layout)\.json$/.test(file));
    expect(Object.entries(buildingPackages)).toEqual(expected);
  });

  it("preserves every authored path and definition in the runtime catalog", () => {
    expect(BUILDING_FILES).toEqual(parseContentFiles(RAW_BUILDING_TEXT));
  });

  it("stays LF so Windows CI does not inflate the buildings chunk past 650 KiB", () => {
    const crlf = Object.entries(RAW_BUILDING_TEXT)
      .filter(([, text]) => text.includes("\r"))
      .map(([file]) => file);
    expect(crlf).toEqual([]);
  });
});
