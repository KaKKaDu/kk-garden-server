import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { GridConstants, PathConstants } from "@kk-garden/shared/constants";
import { TilesSpritesheetSet } from "@kk-garden/shared/sets";
import { PathsLayerGenerator } from "../generate/segment-generators/generate-paths.ts";

const grid = new GridConstants(32, 17, 17);
const pathConstants = (paths = 1, minLength = 15, maxLength = 40) =>
  new PathConstants(
    { turn: 0.05, accuracy: 0.9 },
    { paths, minLength, maxLength },
  );
const isEdge = ({ row, column }: { row: number; column: number }) =>
  row === 0 || column === 0 || row === 16 || column === 16;

describe("PathsLayerGenerator", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("draws one path on layer 3 with path tiles", () => {
    const result = new PathsLayerGenerator(
      grid,
      pathConstants(),
    ).generatePaths();

    expect(result.pathElements.length).toBeGreaterThan(0);
    for (const element of result.pathElements) {
      expect(element.index).toBe(3);
      expect(element.spritesheetPath).toBe(TilesSpritesheetSet.path);
      expect(String(element.id)).toEqual(expect.any(String));
    }
  });

  it("starts and ends on the edge, never in a corner", () => {
    const { pathElements } = new PathsLayerGenerator(
      grid,
      pathConstants(),
    ).generatePaths();
    const edgeCells = pathElements.filter(({ cell }) => isEdge(cell));

    expect(edgeCells.length).toBeGreaterThanOrEqual(2);
    for (const { cell } of edgeCells) {
      const corner =
        (cell.row === 0 || cell.row === 16) &&
        (cell.column === 0 || cell.column === 16);
      expect(corner).toBe(false);
    }
  });

  it("builds a path where every cell touches another path cell", () => {
    const { pathElements } = new PathsLayerGenerator(
      grid,
      pathConstants(),
    ).generatePaths();
    const cells = new Set(
      pathElements.map(({ cell }) => `${cell.row}|${cell.column}`),
    );

    for (const { cell } of pathElements) {
      const touches = [
        [cell.row - 1, cell.column],
        [cell.row + 1, cell.column],
        [cell.row, cell.column - 1],
        [cell.row, cell.column + 1],
      ].some(([row, column]) => cells.has(`${row}|${column}`));
      expect(touches).toBe(true);
    }
  });

  it("is at least as long as the minimum length", () => {
    const { pathElements } = new PathsLayerGenerator(
      grid,
      pathConstants(1, 15, 40),
    ).generatePaths();

    expect(pathElements.length).toBeGreaterThanOrEqual(15);
  });

  it("reserves the path cells on the returned grid", () => {
    const result = new PathsLayerGenerator(
      grid,
      pathConstants(),
    ).generatePaths();

    expect(result.grid.getFreeCells().length).toBeLessThan(17 * 17);
    expect(typeof result.report).toBe("string");
  });

  it("numbers several paths from layer 3 upwards", () => {
    const { pathElements } = new PathsLayerGenerator(
      grid,
      pathConstants(2, 3, 6),
    ).generatePaths();

    const layers = new Set(pathElements.map(({ index }) => index));
    expect([...layers].every((index) => index === 3 || index === 4)).toBe(true);
    expect(layers.has(3)).toBe(true);
  });

  it("draws no path when asked for none", () => {
    const result = new PathsLayerGenerator(
      grid,
      pathConstants(0),
    ).generatePaths();

    expect(result.pathElements).toEqual([]);
  });
});
