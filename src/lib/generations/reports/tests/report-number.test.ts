import { describe, expect, it } from "@jest/globals";
import { parseReportInteger } from "../report-number.ts";

describe("parseReportInteger", () => {
  it("reads whole numbers, including 0 and negatives", () => {
    expect(parseReportInteger("12", "Row")).toBe(12);
    expect(parseReportInteger("0", "Row")).toBe(0);
    expect(parseReportInteger("-3", "Row")).toBe(-3);
  });

  it("refuses an empty or blank value with the label", () => {
    expect(() => parseReportInteger("", "Row")).toThrow(
      "Row is not an integer",
    );
    expect(() => parseReportInteger("   ", "Column")).toThrow(
      "Column is not an integer",
    );
  });

  it("refuses decimals", () => {
    expect(() => parseReportInteger("1.5", "Width")).toThrow(
      "Width is not an integer",
    );
  });

  it("refuses text", () => {
    expect(() => parseReportInteger("abc", "FPS")).toThrow(
      "FPS is not an integer",
    );
  });

  it("accepts values Number can read, like spaces around or exponents", () => {
    expect(parseReportInteger(" 7 ", "Row")).toBe(7);
    expect(parseReportInteger("1e2", "Row")).toBe(100);
  });
});
