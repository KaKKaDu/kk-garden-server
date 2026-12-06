import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import { createFakeEnv, ExitCalled } from "./fake-env.ts";

jest.unstable_mockModule("dotenv", () => ({ default: { config: jest.fn() } }));

const runScript = async (): Promise<number | string | null | undefined> => {
  try {
    await jest.isolateModulesAsync(async () => {
      await import("@/../scripts/env-validate.ts");
    });
    return undefined;
  } catch (error: unknown) {
    if (error instanceof ExitCalled) {
      return error.code;
    }
    throw error;
  }
};

describe("env-validate script", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(process.stderr, "write").mockImplementation(() => true);
    jest.spyOn(process, "exit").mockImplementation((code) => {
      throw new ExitCalled(code);
    });
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  it("finishes without exiting when every setting is valid", async () => {
    process.env = { ...createFakeEnv() };

    await expect(runScript()).resolves.toBeUndefined();
  });

  it("exits with 1 when a setting is missing", async () => {
    const { RESEND_API_KEY: _key, ...env } = createFakeEnv();
    process.env = env;

    await expect(runScript()).resolves.toBe(1);
  });

  it("exits with 1 when a setting is invalid", async () => {
    process.env = { ...createFakeEnv(), R2_BUCKET_NAME: "Bad_Name" };

    await expect(runScript()).resolves.toBe(1);
  });
});
