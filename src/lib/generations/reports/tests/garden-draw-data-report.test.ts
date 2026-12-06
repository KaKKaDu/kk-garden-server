import { describe, expect, it } from "@jest/globals";
import type { GardenDrawData } from "@kk-garden/shared/types";
import { GardenGenerator } from "../../generate/generate-garden.ts";
import { generateGardenDrawDataReport } from "../garden-draw-data-report.ts";
import { generateStaticReport } from "../static-report.ts";

const garden: GardenDrawData = GardenGenerator.generate();

describe("generateGardenDrawDataReport", () => {
  it("writes the static and the animated part in brackets", () => {
    const report = generateGardenDrawDataReport(garden);

    expect(report).toMatch(/^\[[^\]]*\]\[[^\]]*\]$/);
  });

  it("does not depend on the order of the elements", () => {
    const shuffled: GardenDrawData = {
      tile: [...garden.tile].reverse(),
      stones: [...garden.stones].reverse(),
      trees: [...garden.trees].reverse(),
      bushes: [...garden.bushes].reverse(),
    };

    expect(generateGardenDrawDataReport(shuffled)).toBe(
      generateGardenDrawDataReport(garden),
    );
  });

  it("puts tiles and stones into one static report", () => {
    const report = generateGardenDrawDataReport(garden);
    const staticPart = report.slice(1, report.indexOf("]"));

    expect(staticPart).toBe(
      generateStaticReport([...garden.tile, ...garden.stones]),
    );
  });

  it("changes when a tree moves", () => {
    const [first, ...rest] = garden.trees;
    const moved: GardenDrawData = {
      ...garden,
      trees: [{ ...first, cell: { row: 99, column: 99 } }, ...rest],
    };

    expect(generateGardenDrawDataReport(moved)).not.toBe(
      generateGardenDrawDataReport(garden),
    );
  });

  it("writes empty brackets for an empty garden", () => {
    expect(
      generateGardenDrawDataReport({
        tile: [],
        stones: [],
        trees: [],
        bushes: [],
      }),
    ).toBe("[][]");
  });
});
