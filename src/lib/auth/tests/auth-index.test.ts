import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

const createAuthInstance = jest.fn<() => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@lib/auth/auth.ts", () => ({ createAuthInstance }));

const { getAuthService } = await import("../index.ts");

const globalWithAuth = globalThis as unknown as {
  authInstancePromise: unknown;
};

describe("getAuthService", () => {
  beforeEach(() => {
    createAuthInstance.mockReset();
    createAuthInstance.mockResolvedValue({ success: true, data: {} });
    globalWithAuth.authInstancePromise = undefined;
  });

  it("creates the auth instance on the first call", async () => {
    await expect(getAuthService()).resolves.toEqual({
      success: true,
      data: {},
    });
    expect(createAuthInstance).toHaveBeenCalledTimes(1);
  });

  it("returns the same promise on later calls", () => {
    const first = getAuthService();
    const second = getAuthService();

    expect(second).toBe(first);
    expect(createAuthInstance).toHaveBeenCalledTimes(1);
  });

  it("keeps a failed result and does not try again", async () => {
    createAuthInstance.mockResolvedValue({ success: false, errors: [] });

    await getAuthService();
    await getAuthService();

    expect(createAuthInstance).toHaveBeenCalledTimes(1);
  });
});
