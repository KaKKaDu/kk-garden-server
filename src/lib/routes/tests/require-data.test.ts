import { describe, expect, it } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { requireData, toResultError } from "../../../utils/require-data.ts";

describe("requireData", () => {
  it("returns the data of a successful result", () => {
    expect(
      requireData({ success: true, data: { id: "1" } }, "Missing"),
    ).toEqual({ id: "1" });
  });

  it("throws the first error of a failed result with its status", () => {
    const result = {
      success: false as const,
      errors: [new AppError({ status: 404, message: "Not found" })],
    };

    expect(() => requireData(result, "Missing")).toThrow("Not found");
    expect(toResultError(result, "Missing").status).toBe(404);
  });

  it("throws 503 with the fallback text when a success has no data", () => {
    let thrown: unknown;
    try {
      requireData({ success: true }, "Profile missing");
    } catch (error: unknown) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(AppError);
    expect((thrown as AppError).status).toBe(503);
    expect((thrown as AppError).message).toBe("Profile missing");
  });

  it("uses 503 when the error has no status", () => {
    const result = {
      success: false as const,
      errors: [new AppError({ message: "x" })],
    };

    expect(toResultError(result, "Missing").status).toBe(503);
  });

  it("uses the fallback text when there is no error", () => {
    expect(
      toResultError({ success: false, errors: [] }, "Missing").message,
    ).toBe("Missing");
  });
});
