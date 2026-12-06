import { afterEach, describe, expect, it, jest } from "@jest/globals";
import {
  DecorationConstants,
  GridConstants,
} from "@kk-garden/shared/constants";
import { DecorationsSpritesheetSet } from "@kk-garden/shared/sets";
import { DecorationsLayerGenerator } from "../generate/segment-generators/generate-decorations.ts";

const grid = new GridConstants(32, 4, 4);
const generate = (density: number, frequency: number, padding = 2) =>
  new DecorationsLayerGenerator(
    grid,
    new DecorationConstants({ density, frequency }, { padding }),
  ).generateDecorations();

describe("DecorationsLayerGenerator", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("adds nothing when the frequency is 0", () => {
    expect(generate(3, 0).elements).toEqual([]);
  });

  it("adds fewer decorations per cell than the density", () => {
    const { elements } = generate(3, 1);
    const perCell = new Map<string, number>();
    for (const { cell } of elements) {
      const key = `${cell.row}|${cell.column}`;
      perCell.set(key, (perCell.get(key) ?? 0) + 1);
    }

    for (const count of perCell.values()) {
      expect(count).toBeLessThanOrEqual(2);
    }
  });

  it("places decorations on layer 2 inside their cell", () => {
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    const { elements } = generate(5, 1);

    expect(elements.length).toBeGreaterThan(0);
    for (const element of elements) {
      expect(element.index).toBe(2);
      expect(element.spritesheetPath).toBe(DecorationsSpritesheetSet.path);
      expect(element.innerCoordinates!.x).toBeGreaterThanOrEqual(0);
      expect(
        element.innerCoordinates!.x + element.sizes!.width,
      ).toBeLessThanOrEqual(32);
      expect(
        element.innerCoordinates!.y + element.sizes!.height,
      ).toBeLessThanOrEqual(32);
    }
  });

  it("skips decorations that do not fit with a large padding", () => {
    expect(generate(3, 1, 20).elements).toEqual([]);
  });

  it("adds nothing when the random count rounds down to 0", () => {
    jest.spyOn(Math, "random").mockReturnValue(0);

    expect(generate(3, 1).elements).toEqual([]);
  });
});
