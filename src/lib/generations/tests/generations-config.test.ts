import { describe, expect, it } from "@jest/globals";
import { generationsConfig } from "../generations-config.ts";

describe("generationsConfig", () => {
  it("uses a 17 by 17 grid of 32 pixel cells", () => {
    const grid = generationsConfig.gridConstants;

    expect(grid.cellSize).toBe(32);
    expect(grid.columns).toBe(17);
    expect(grid.rows).toBe(17);
  });

  it("covers about the same canvas with the large 8 by 8 grid", () => {
    const small = generationsConfig.gridConstants;
    const large = generationsConfig.largeGridConstants;

    expect(large.cellSize).toBe(68);
    expect(large.canvasWidth).toBe(544);
    expect(small.canvasWidth).toBe(544);
    expect(large.canvasHeight).toBe(small.canvasHeight);
  });

  it("allows one path between 15 and 40 steps", () => {
    const path = generationsConfig.pathConstants;

    expect(path.pathsCount).toBe(1);
    expect(path.minPathLength).toBe(15);
    expect(path.maxPathLength).toBe(40);
    expect(path.turnWeight).toBe(0.05);
    expect(path.accuracy).toBe(0.9);
  });

  it("keeps every object minimum below its maximum", () => {
    for (const constants of [
      generationsConfig.bushConstants,
      generationsConfig.stoneConstants,
      generationsConfig.treeConstants,
    ]) {
      expect(constants.minObjectsCount).toBeLessThan(constants.maxObjectsCount);
    }
  });

  it("groups trees more strongly than bushes and stones", () => {
    expect(generationsConfig.treeConstants.objectGrouping).toBe(0.9);
    expect(generationsConfig.bushConstants.objectGrouping).toBe(0.4);
    expect(generationsConfig.stoneConstants.objectGrouping).toBe(0.4);
  });
});
