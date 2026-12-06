import { afterEach, describe, expect, it, jest } from "@jest/globals";

const runScript = async (): Promise<string> => {
  const write = jest
    .spyOn(process.stdout, "write")
    .mockImplementation(() => true);
  await jest.isolateModulesAsync(async () => {
    await import("@/../scripts/generate-visualisation-hash-secret.ts");
  });
  return String(write.mock.calls.at(-1)?.[0]);
};

describe("generate-visualisation-hash-secret script", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("prints 64 hex characters, which pass the 32-character minimum", async () => {
    expect(await runScript()).toMatch(/^[0-9a-f]{64}\n$/);
  });

  it("prints a different secret each time", async () => {
    const first = await runScript();
    const second = await runScript();

    expect(first).not.toBe(second);
  });
});
