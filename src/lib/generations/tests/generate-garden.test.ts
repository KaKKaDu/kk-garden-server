import { describe, expect, it } from "@jest/globals";
import { GardenGenerator } from "../generate/generate-garden.ts";
import { generationsConfig } from "../generations-config.ts";

describe("GardenGenerator", () => {
  const garden = GardenGenerator.generate();

  it("returns tiles, trees, bushes and stones", () => {
    expect(Object.keys(garden).sort()).toEqual([
      "bushes",
      "stones",
      "tile",
      "trees",
    ]);
  });

  it("covers the whole grid with grass and adds path tiles on top", () => {
    const grass = garden.tile.filter(({ index }) => index === 1);
    const paths = garden.tile.filter(({ index }) => index === 3);

    expect(grass).toHaveLength(17 * 17);
    expect(paths.length).toBeGreaterThan(0);
  });

  it("keeps trees and bushes within their limits", () => {
    const { treeConstants, bushConstants } = generationsConfig;

    expect(garden.trees.length).toBeGreaterThanOrEqual(
      treeConstants.minObjectsCount,
    );
    expect(garden.trees.length).toBeLessThanOrEqual(
      treeConstants.maxObjectsCount,
    );
    expect(garden.bushes.length).toBeLessThanOrEqual(
      bushConstants.maxObjectsCount,
    );
  });

  it("keeps bushes off the path cells", () => {
    const pathCells = new Set(
      garden.tile
        .filter(({ index }) => index === 3)
        .map(({ cell }) => `${cell.row}|${cell.column}`),
    );

    for (const { cell } of garden.bushes) {
      expect(pathCells.has(`${cell.row}|${cell.column}`)).toBe(false);
    }
  });

  it("puts stones on layer 4", () => {
    for (const stone of garden.stones) {
      expect(stone.index).toBe(4);
    }
  });

  it("returns both grid sizes as plain objects", () => {
    expect(GardenGenerator.getGridConstantsDto()).toEqual({
      gridConstants: { size: 32, columns: 17, rows: 17 },
      largeGridConstants: { size: 68, columns: 8, rows: 8 },
    });
  });
});
