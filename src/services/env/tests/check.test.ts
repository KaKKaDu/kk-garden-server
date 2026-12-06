import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { ExitCalled } from "./fake-env.ts";

const execSync = jest.fn<(command: string, options: object) => Buffer>();

jest.unstable_mockModule("node:child_process", () => ({ execSync }));

const runScript = async (): Promise<number | string | null | undefined> => {
  try {
    await jest.isolateModulesAsync(async () => {
      await import("@/../scripts/check.ts");
    });
    return undefined;
  } catch (error: unknown) {
    if (error instanceof ExitCalled) {
      return error.code;
    }
    throw error;
  }
};

describe("check script", () => {
  beforeEach(() => {
    execSync.mockReset();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(process.stderr, "write").mockImplementation(() => true);
    jest.spyOn(process, "exit").mockImplementation((code) => {
      throw new ExitCalled(code);
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("runs Prettier, ESLint and TypeScript in that order", async () => {
    execSync.mockReturnValue(Buffer.from(""));

    await expect(runScript()).resolves.toBeUndefined();
    expect(execSync.mock.calls.map(([command]) => command)).toEqual([
      "npx prettier --write .",
      "npx eslint .",
      "npx tsc --noEmit",
    ]);
  });

  it("stops at the first failing step with exit code 1", async () => {
    execSync.mockImplementation((command: string): Buffer => {
      if (command === "npx eslint .") {
        throw new Error("lint errors");
      }
      return Buffer.from("");
    });

    await expect(runScript()).resolves.toBe(1);
    expect(execSync).toHaveBeenCalledTimes(2);
  });

  it("exits with 1 when type checking fails", async () => {
    execSync.mockImplementation((command: string): Buffer => {
      if (command === "npx tsc --noEmit") {
        throw new Error("type errors");
      }
      return Buffer.from("");
    });

    await expect(runScript()).resolves.toBe(1);
    expect(execSync).toHaveBeenCalledTimes(3);
  });
});
