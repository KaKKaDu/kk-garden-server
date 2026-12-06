import { describe, expect, it } from "@jest/globals";
import { GridConstants } from "@kk-garden/shared/constants";
import { TilesSpritesheetSet } from "@kk-garden/shared/sets";
import { TilesLayerGenerator } from "../generate/segment-generators/generate-tiles.ts";

const generate = (columns: number, rows: number) =>
  new TilesLayerGenerator(new GridConstants(32, columns, rows)).generateTiles();

describe("TilesLayerGenerator", () => {
  it("puts one tile in every cell", () => {
    const { elements } = generate(4, 3);

    expect(elements).toHaveLength(12);
    const cells = new Set(
      elements.map(({ cell }) => `${cell.row}|${cell.column}`),
    );
    expect(cells.size).toBe(12);
  });

  it("uses the full grass tile on layer 1", () => {
    const grass = TilesSpritesheetSet.getElement("grass-full-tile");
    const { elements } = generate(2, 2);

    for (const element of elements) {
      expect(element.id).toBe(grass?.id);
      expect(element.element).toEqual(grass);
      expect(element.spritesheetPath).toBe(TilesSpritesheetSet.path);
      expect(element.index).toBe(1);
    }
  });

  it("goes row by row", () => {
    const { elements } = generate(2, 2);

    expect(elements.map(({ cell }) => cell)).toEqual([
      { row: 0, column: 0 },
      { row: 0, column: 1 },
      { row: 1, column: 0 },
      { row: 1, column: 1 },
    ]);
  });

  it("returns the same report for the same grid", () => {
    expect(generate(3, 3).report).toBe(generate(3, 3).report);
    expect(generate(3, 3).report).not.toBe(generate(3, 4).report);
  });

  it("returns no tiles for an empty grid", () => {
    expect(generate(0, 0).elements).toEqual([]);
  });
});
