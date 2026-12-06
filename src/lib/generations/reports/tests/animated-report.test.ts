import { describe, expect, it } from "@jest/globals";
import { TreesAnimatedSpriteSet } from "@kk-garden/shared/sets";
import type { SpriteData } from "@kk-garden/shared/types";
import {
  animatedReportElementsFromSpriteData,
  combineAnimatedReports,
  generateAnimatedReport,
} from "../animated-report.ts";

const tree = TreesAnimatedSpriteSet.getRandomSprite().sprite;
const sprite = (row: number, column: number): SpriteData => ({
  sprite: tree,
  cell: { row, column },
});
const report = (sprites: SpriteData[]) =>
  generateAnimatedReport(animatedReportElementsFromSpriteData(sprites));

describe("animated reports", () => {
  it("turns sprite data into report elements", () => {
    const [element] = animatedReportElementsFromSpriteData([sprite(1, 2)]);

    expect(element).toMatchObject({
      id: tree.key,
      spriteSetKey: tree.frames.id,
      animation: tree.animation,
      fps: tree.fps,
      cell: { row: 1, column: 2 },
    });
    expect(element.frames).toEqual(tree.frames.toDto());
  });

  it("does not depend on the order and writes duplicates once", () => {
    const sprites = [sprite(2, 0), sprite(0, 1), sprite(0, 1)];

    const result = report(sprites);

    expect(result).toBe(report([...sprites].reverse()));
    expect(result.split("--")).toHaveLength(2);
  });

  it("starts each signature with column, row and the inner spot", () => {
    expect(
      report([sprite(3, 5)])
        .split("|")
        .slice(0, 4),
    ).toEqual(["5", "3", "0", "0"]);
  });

  it("combines reports into the report of all sprites", () => {
    const first = [sprite(0, 0)];
    const second = [sprite(1, 1), sprite(0, 2)];

    expect(combineAnimatedReports([report(first), report(second)])).toBe(
      report([...first, ...second]),
    );
  });

  it("drops signatures with a bad set key, frame count or repeated frame", () => {
    const valid = report([sprite(0, 0)]);
    const parts = valid.split("|");
    const badKey = [...parts.slice(0, 4), "trees", ...parts.slice(5)].join("|");
    const badCount = [...parts.slice(0, 9), "99", ...parts.slice(10)].join("|");

    expect(combineAnimatedReports([valid, badKey, badCount, "1|2"])).toBe(
      valid,
    );
  });

  it("returns an empty report for no sprites", () => {
    expect(report([])).toBe("");
    expect(combineAnimatedReports([""])).toBe("");
  });
});
