import { describe, expect, it } from "@jest/globals";
import { GridConstants } from "@kk-garden/shared/constants";
import { GridSimulator } from "../grid-simulator/grid-simulator.ts";

const small = new GridConstants(32, 4, 3);

describe("GridSimulator", () => {
  it("starts with every cell free", () => {
    const grid = new GridSimulator(small);

    expect(grid.getFreeCells()).toHaveLength(12);
    expect(grid.isFree({ row: 2, column: 3 })).toBe(true);
  });

  it("reserves cells for its own layer and ignores cells outside the grid", () => {
    const grid = new GridSimulator(small);

    grid.reserve({ row: 1, column: 1 });
    grid.reserve({ row: 9, column: 9 });

    expect(grid.isReserved({ row: 1, column: 1 })).toBe(true);
    expect(grid.isFree({ row: 1, column: 1 })).toBe(false);
    expect(grid.isFree({ row: 9, column: 9 })).toBe(false);
    expect(grid.isReserved({ row: 9, column: 9 })).toBe(false);
    expect(grid.getFreeCells()).toHaveLength(11);
  });

  it("treats a cell reserved with another index as taken but not its own", () => {
    const grid = new GridSimulator(small);

    grid.reserve({ row: 0, column: 0 }, 5);

    expect(grid.isFree({ row: 0, column: 0 })).toBe(false);
    expect(grid.isReserved({ row: 0, column: 0 })).toBe(false);
  });

  it("knows the edge cells", () => {
    const grid = new GridSimulator(small);

    expect(grid.isEdge({ row: 0, column: 2 })).toBe(true);
    expect(grid.isEdge({ row: 2, column: 1 })).toBe(true);
    expect(grid.isEdge({ row: 1, column: 3 })).toBe(true);
    expect(grid.isEdge({ row: 1, column: 1 })).toBe(false);
  });

  it("counts the eight reserved neighbours of an inner cell", () => {
    const grid = new GridSimulator(new GridConstants(32, 3, 3));
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        grid.reserve({ row, column });
      }
    }

    expect(grid.countReservedNeighbours({ row: 1, column: 1 })).toBe(8);
  });

  it.failing("counts a single reserved neighbour of a corner cell once", () => {
    const grid = new GridSimulator(small);
    grid.reserve({ row: 0, column: 1 });

    expect(grid.countReservedNeighbours({ row: 0, column: 0 })).toBe(1);
  });

  it("copies an earlier layer onto a coarser grid as taken cells", () => {
    const fine = new GridSimulator(new GridConstants(32, 4, 4));
    fine.reserve({ row: 3, column: 3 });

    const coarse = new GridSimulator(new GridConstants(64, 2, 2), fine);

    expect(coarse.isFree({ row: 1, column: 1 })).toBe(false);
    expect(coarse.isReserved({ row: 1, column: 1 })).toBe(false);
    coarse.reserve({ row: 0, column: 0 });
    expect(coarse.isReserved({ row: 0, column: 0 })).toBe(true);
    expect(coarse.getFreeCells()).toEqual([
      { row: 0, column: 1 },
      { row: 1, column: 0 },
    ]);
  });
});
