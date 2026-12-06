import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { GridConstants, ObjectConstants } from "@kk-garden/shared/constants";
import {
  StonesSpritesheetSet,
  TreesAnimatedSpriteSet,
} from "@kk-garden/shared/sets";
import { GridSimulator } from "../grid-simulator/grid-simulator.ts";
import { ObjectsLayerGenerator } from "../generate/segment-generators/generate-objects.ts";

const grid = new GridConstants(32, 6, 6);
const constants = (minAmount: number, maxAmount: number, density = 0.5) =>
  new ObjectConstants(
    { density, grouping: 0.5, diversity: 1 },
    { minAmount, maxAmount },
  );
const key = ({ row, column }: { row: number; column: number }) =>
  `${row}|${column}`;

describe("ObjectsLayerGenerator", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("places an amount of objects between the limits, each in its own cell", () => {
    const result = new ObjectsLayerGenerator(
      TreesAnimatedSpriteSet,
      grid,
      constants(4, 8),
    ).generateObjects();

    expect(result.data.length).toBeGreaterThanOrEqual(4);
    expect(result.data.length).toBeLessThanOrEqual(8);
    expect(new Set(result.data.map(({ cell }) => key(cell))).size).toBe(
      result.data.length,
    );
  });

  it("reserves the chosen cells on its grid", () => {
    const result = new ObjectsLayerGenerator(
      TreesAnimatedSpriteSet,
      grid,
      constants(3, 3),
    ).generateObjects();

    for (const { cell } of result.data) {
      expect(result.grid.isReserved(cell)).toBe(true);
    }
    expect(result.grid.getFreeCells()).toHaveLength(36 - 3);
  });

  it("avoids cells taken by an earlier layer", () => {
    const earlier = new GridSimulator(grid);
    for (let column = 0; column < 6; column++) {
      for (let row = 0; row < 5; row++) earlier.reserve({ row, column });
    }

    const result = new ObjectsLayerGenerator(
      TreesAnimatedSpriteSet,
      grid,
      constants(6, 6),
      earlier,
    ).generateObjects();

    expect(result.data.map(({ cell }) => cell.row)).toEqual([5, 5, 5, 5, 5, 5]);
  });

  it("places nothing when there are fewer free cells than objects", () => {
    const result = new ObjectsLayerGenerator(
      TreesAnimatedSpriteSet,
      new GridConstants(32, 2, 2),
      constants(5, 5),
    ).generateObjects();

    expect(result.data).toEqual([]);
  });

  it("uses animated sprites of the given set", () => {
    const result = new ObjectsLayerGenerator(
      TreesAnimatedSpriteSet,
      grid,
      constants(2, 2),
    ).generateObjects();

    for (const { sprite } of result.data) {
      expect(sprite.key).toEqual(expect.any(String));
      expect(sprite.animation.length).toBeGreaterThan(0);
    }
    expect(typeof result.report).toBe("string");
  });

  it("places static objects on the given layer with an inner spot when smaller than a cell", () => {
    const result = new ObjectsLayerGenerator<true>(
      StonesSpritesheetSet,
      grid,
      constants(3, 3),
    ).generateStaticObjects(4);

    for (const stone of result.data) {
      expect(stone.index).toBe(4);
      expect(stone.spritesheetPath).toBe(StonesSpritesheetSet.path);
      expect(stone.element.width).toBeLessThanOrEqual(32);
      if (stone.element.width < 32 || stone.element.height < 32) {
        expect(stone.innerCoordinates).toBeDefined();
      }
    }
  });

  it("drops static objects larger than the cell", () => {
    const result = new ObjectsLayerGenerator<true>(
      StonesSpritesheetSet,
      new GridConstants(4, 6, 6),
      constants(3, 3),
    ).generateStaticObjects(4);

    expect(result.data).toEqual([]);
  });
});
