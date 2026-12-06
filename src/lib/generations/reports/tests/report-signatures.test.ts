import { describe, expect, it } from "@jest/globals";
import { joinUniqueSignatures, parseReports } from "../report-signatures.ts";

const byNumber = (a: number, b: number) => a - b;

describe("joinUniqueSignatures", () => {
  it("sorts the elements and joins their signatures with --", () => {
    expect(joinUniqueSignatures([3, 1, 2], byNumber, String)).toBe("1--2--3");
  });

  it("writes repeated signatures once", () => {
    expect(joinUniqueSignatures([2, 1, 2, 1], byNumber, String)).toBe("1--2");
  });

  it("does not change the given list", () => {
    const elements = [3, 1, 2];

    joinUniqueSignatures(elements, byNumber, String);

    expect(elements).toEqual([3, 1, 2]);
  });

  it("returns an empty string for no elements", () => {
    expect(joinUniqueSignatures([], byNumber, String)).toBe("");
  });
});

describe("parseReports", () => {
  const parse = (signature: string) =>
    /^\d+$/.test(signature) ? Number(signature) : null;

  it("reads every signature of every report", () => {
    expect(parseReports(["1--2", "3"], parse)).toEqual([1, 2, 3]);
  });

  it("skips signatures that cannot be read", () => {
    expect(parseReports(["1--x--2", ""], parse)).toEqual([1, 2]);
  });
});
