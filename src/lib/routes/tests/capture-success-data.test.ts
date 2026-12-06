import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { captureSuccessData } from "../../../utils/capture-success-data.ts";

describe("captureSuccessData", () => {
  let output: jest.SpiedFunction<typeof console.log>;

  beforeEach(() => {
    output = jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("wraps the result of a successful operation", async () => {
    await expect(
      captureSuccessData("load", async () => ({ id: "1" })),
    ).resolves.toEqual({
      success: true,
      data: { id: "1" },
    });
  });

  it("turns a thrown AppError into a failed result", async () => {
    const error = new AppError({ status: 404, message: "Not found" });

    const result = await captureSuccessData("load", async () => {
      throw error;
    });

    expect(result).toEqual({ success: false, errors: [error] });
  });

  it("turns any other thrown value into a failed result with status 500", async () => {
    const result = await captureSuccessData("load", async () => {
      throw new Error("Boom");
    });

    expect(result.success).toBe(false);
    expect(!result.success && result.errors[0]?.status).toBe(500);
  });

  it("logs the outcome under the given context", async () => {
    await captureSuccessData("profile.load", async () => "ok");

    expect(String(output.mock.calls.at(-1)?.[0])).toContain("profile.load");
  });
});
