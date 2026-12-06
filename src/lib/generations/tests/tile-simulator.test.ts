import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { GridConstants } from "@kk-garden/shared/constants";
import { TileSimulator } from "../tile-simulator/tile-simulator.ts";

const cell = (size: number) => new GridConstants(size, 1, 1);

describe("TileSimulator", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("places a small figure inside the cell, away from its border", () => {
    const tile = new TileSimulator(cell(32));

    const spot = tile.placeFigure({ width: 4, height: 4 });

    expect(spot).not.toBeNull();
    expect(spot!.x).toBeGreaterThanOrEqual(3);
    expect(spot!.y).toBeGreaterThanOrEqual(3);
    expect(spot!.y + 4).toBeLessThanOrEqual(32 - 3);
  });

  it("returns null when the figure does not fit with its padding", () => {
    const tile = new TileSimulator(cell(10));

    expect(tile.placeFigure({ width: 5, height: 5 })).toBeNull();
  });

  it("picks the fit chosen by Math.random", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    const tile = new TileSimulator(cell(16), 0);

    expect(tile.placeFigure({ width: 2, height: 2 })).toEqual({ x: 1, y: 1 });
  });

  it("does not place two figures on top of each other", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    const tile = new TileSimulator(cell(8), 0);

    const first = tile.placeFigure({ width: 3, height: 3 });
    const second = tile.placeFigure({ width: 3, height: 3 });

    expect(first).toEqual({ x: 1, y: 1 });
    expect(second).not.toEqual(first);
    expect(second!.x >= 4 || second!.y >= 4).toBe(true);
  });

  it("fills the cell until nothing fits", () => {
    const tile = new TileSimulator(cell(8), 1);
    const placed = [];
    for (let i = 0; i < 20; i++) {
      const spot = tile.placeFigure({ width: 1, height: 1 });
      if (!spot) break;
      placed.push(spot);
    }

    expect(placed.length).toBeGreaterThan(0);
    expect(placed.length).toBeLessThan(20);
    expect(tile.placeFigure({ width: 1, height: 1 })).toBeNull();
  });

  it("keeps the right border column as blocked as the left one", () => {
    const tile = new TileSimulator(cell(8), 0);

    expect(tile.placeFigure({ width: 7, height: 6 })).toBeNull();
    expect(tile.placeFigure({ width: 6, height: 6 })).toEqual({ x: 1, y: 1 });
  });
});
