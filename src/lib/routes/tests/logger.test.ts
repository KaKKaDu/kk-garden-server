import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { Logger } from "../../logs/logger.ts";

describe("Logger", () => {
  let output: jest.SpiedFunction<typeof console.log>;

  beforeEach(() => {
    output = jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    output.mockRestore();
  });

  it("labels each level", () => {
    Logger.info("started");
    Logger.warn("slow");
    Logger.error("failed");

    expect(output.mock.calls.map(([text]) => String(text))).toEqual([
      expect.stringContaining("App Info: started"),
      expect.stringContaining("App Warning: slow"),
      expect.stringContaining("App Error: failed"),
    ]);
  });

  it("reports a successful operation as info", () => {
    Logger.report("profile.update", { success: true });

    expect(String(output.mock.calls[0]?.[0])).toContain(
      "Operation successful: profile.update",
    );
  });

  it("reports every error of a failed operation with its status", () => {
    Logger.report("profile.update", {
      success: false,
      errors: [
        new AppError({ status: 404, message: "Not found" }),
        new AppError({ message: "No status" }),
      ],
    });

    const text = String(output.mock.calls[0]?.[0]);
    expect(text).toContain("Operation failed: profile.update");
    expect(text).toContain("- 404: Not found");
    expect(text).toContain("- : No status");
  });

  it("throws for an unknown level", () => {
    expect(() => Logger.log("debug" as "info", "x")).toThrow(
      "Unknown log level: debug",
    );
  });
});
