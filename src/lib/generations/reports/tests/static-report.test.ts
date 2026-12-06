import { describe, expect, it } from "@jest/globals";
import { TilesSpritesheetSet } from "@kk-garden/shared/sets";
import type { GridDrawerElement, WithId } from "@kk-garden/shared/types";
import {
  combineStaticReports,
  generateStaticReport,
} from "../static-report.ts";

const grass = TilesSpritesheetSet.getElement("grass-full-tile")!;
const tile = (
  row: number,
  column: number,
  extra: Partial<GridDrawerElement> = {},
): WithId<GridDrawerElement> => ({
  id: grass.id,
  spritesheetPath: TilesSpritesheetSet.path,
  element: grass,
  cell: { row, column },
  index: 1,
  ...extra,
});

describe("generateStaticReport", () => {
  it("does not depend on the order of the elements", () => {
    const elements = [tile(1, 0), tile(0, 1), tile(0, 0)];

    expect(generateStaticReport(elements)).toBe(
      generateStaticReport([...elements].reverse()),
    );
  });

  it("writes 14 parts per element and fills missing inner spots and sizes with 0", () => {
    const report = generateStaticReport([tile(2, 3)]);

    const parts = report.split("|");
    expect(parts).toHaveLength(14);
    expect(parts.slice(0, 7)).toEqual(["1", "2", "3", "0", "0", "0", "0"]);
    expect(parts[7]).toBe(TilesSpritesheetSet.path);
  });

  it("lists lower layers first and writes duplicates once", () => {
    const report = generateStaticReport([
      tile(0, 0, { index: 3 }),
      tile(0, 0),
      tile(0, 0),
    ]);

    const signatures = report.split("--");
    expect(signatures).toHaveLength(2);
    expect(signatures[0].startsWith("1|")).toBe(true);
    expect(signatures[1].startsWith("3|")).toBe(true);
  });

  it("changes when an inner spot changes", () => {
    const plain = generateStaticReport([tile(0, 0)]);
    const moved = generateStaticReport([
      tile(0, 0, { innerCoordinates: { x: 4, y: 0 } }),
    ]);

    expect(moved).not.toBe(plain);
  });
});

describe("combineStaticReports", () => {
  it("gives the same report as generating from all elements together", () => {
    const first = [tile(0, 0), tile(0, 1)];
    const second = [tile(1, 0, { index: 4, innerCoordinates: { x: 2, y: 3 } })];

    const combined = combineStaticReports([
      generateStaticReport(first),
      generateStaticReport(second),
    ]);

    expect(combined).toBe(generateStaticReport([...second, ...first]));
  });

  it("drops signatures with a wrong part count, a non-integer or an unknown spritesheet", () => {
    const valid = generateStaticReport([tile(0, 0)]);
    const unknownPath = valid.replace(
      TilesSpritesheetSet.path,
      "x-spritesheet",
    );
    const decimal = valid.replace(/^1\|/, "1.5|");

    const combined = combineStaticReports([
      valid,
      "1|2|3",
      unknownPath,
      decimal,
    ]);

    expect(combined).toBe(valid);
  });
});
