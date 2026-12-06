import { describe, expect, it } from "@jest/globals";
import { PathSimulator } from "../path-simulator/path-simulator.ts";

const start = { row: 5, column: 5 };
const byCell = (path: PathSimulator) =>
  Object.fromEntries(
    path
      .getFinalPathSegments()
      .map((segment) => [
        `${segment.cell.row}|${segment.cell.column}`,
        segment.directions,
      ]),
  );

describe("PathSimulator", () => {
  it("starts with one segment open towards the entrance", () => {
    const path = new PathSimulator(start, "top", 2);

    expect(path.getFinalPathSegments()).toEqual([
      { cell: start, directions: ["bottom"], index: 2 },
    ]);
  });

  it("goes straight in the facing direction and joins the segments", () => {
    const path = new PathSimulator(start, "top", 0);

    const next = path.go("straight");

    expect(next).toEqual({ row: 4, column: 5 });
    expect(byCell(path)).toEqual({
      "5|5": ["top", "bottom"],
      "4|5": ["bottom"],
    });
  });

  it("turns relative to the current direction", () => {
    const path = new PathSimulator(start, "right", 0);

    expect(path.go("straight")).toEqual({ row: 5, column: 6 });
    expect(path.go("right")).toEqual({ row: 6, column: 6 });
    expect(path.go("left")).toEqual({ row: 6, column: 7 });
    expect(byCell(path)["5|6"]).toEqual(["left", "bottom"]);
  });

  it("simulates a move without changing the path", () => {
    const path = new PathSimulator(start, "top", 0);

    expect(path.simulate("left")).toEqual({ row: 5, column: 4 });
    expect(path.simulate("right")).toEqual({ row: 5, column: 6 });
    expect(path.simulate("straight")).toEqual({ row: 4, column: 5 });
    expect(path.getFinalPathSegments()).toHaveLength(1);
  });

  it("removes the current segment when going back", () => {
    const path = new PathSimulator(start, "top", 0);
    path.go("straight");

    const back = path.go("back");

    expect(back).toEqual(start);
    expect(byCell(path)).toEqual({ "5|5": ["bottom"] });
  });

  it("links a new segment to every path neighbour it touches", () => {
    const path = new PathSimulator(start, "top", 0);
    path.go("straight");
    path.go("right");
    path.go("right");

    const segments = byCell(path);

    expect(segments["4|6"]).toEqual(["left", "bottom"]);
    expect(segments["5|6"]).toEqual(["left", "top"]);
    expect(segments["5|5"]).toEqual(["right", "top", "bottom"]);
  });
});
