import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";
import { DEFAULT_PROFILE_ACCENT_HEX } from "@kk-garden/shared/constants";
import type { ProfileLookup } from "@/services/crud/profile/types.ts";
import type { AuthOtpContext, AuthOtpPayload } from "../types.ts";
import { createAuthOtpAccentResolver } from "../auth-email-accent.ts";

type ReadProfile = (userId: string) => Promise<SuccessDataAny<ProfileLookup>>;

const findUserByEmail =
  jest.fn<(email: string, options: object) => Promise<unknown>>();

const createContext = (sessionUserId?: string): AuthOtpContext =>
  ({
    context: {
      session: sessionUserId ? { user: { id: sessionUserId } } : null,
      internalAdapter: { findUserByEmail },
    },
  }) as unknown as AuthOtpContext;

const payload = (type: AuthOtpPayload["type"]): AuthOtpPayload => ({
  email: "Gardener@Example.com",
  otp: "123456",
  type,
});

const profileFound = (accentHex?: string): SuccessDataAny<ProfileLookup> =>
  ({
    success: true,
    data: { profile: accentHex ? { accentHex } : null },
  }) as unknown as SuccessDataAny<ProfileLookup>;

describe("createAuthOtpAccentResolver", () => {
  beforeEach(() => {
    findUserByEmail.mockReset();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("looks the user up by the lowercased email and returns their accent", async () => {
    findUserByEmail.mockResolvedValue({ user: { id: "user-1" } });
    const readProfile = jest.fn<ReadProfile>(async () =>
      profileFound("#123456"),
    );

    const result = await createAuthOtpAccentResolver(readProfile)(
      payload("sign-in"),
      createContext(),
    );

    expect(findUserByEmail).toHaveBeenCalledWith("gardener@example.com", {
      includeAccounts: false,
    });
    expect(readProfile).toHaveBeenCalledWith("user-1");
    expect(result).toEqual({ accentHex: "#123456" });
  });

  it("returns the default accent for an unknown email", async () => {
    findUserByEmail.mockResolvedValue(null);
    const readProfile = jest.fn<ReadProfile>();

    const result = await createAuthOtpAccentResolver(readProfile)(
      payload("sign-in"),
      createContext(),
    );

    expect(result).toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
    expect(readProfile).not.toHaveBeenCalled();
  });

  it("uses the session user for an email change", async () => {
    const readProfile = jest.fn<ReadProfile>(async () =>
      profileFound("#abcdef"),
    );

    const result = await createAuthOtpAccentResolver(readProfile)(
      payload("change-email"),
      createContext("session-user"),
    );

    expect(findUserByEmail).not.toHaveBeenCalled();
    expect(readProfile).toHaveBeenCalledWith("session-user");
    expect(result).toEqual({ accentHex: "#abcdef" });
  });

  it("falls back when an email change has no session", async () => {
    const result = await createAuthOtpAccentResolver(jest.fn<ReadProfile>())(
      payload("change-email"),
      createContext(),
    );

    expect(result).toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
  });

  it("falls back when the account lookup throws", async () => {
    findUserByEmail.mockRejectedValue(new Error("db down"));

    const result = await createAuthOtpAccentResolver(jest.fn<ReadProfile>())(
      payload("sign-in"),
      createContext(),
    );

    expect(result).toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
  });

  it("falls back when the profile lookup fails or throws", async () => {
    findUserByEmail.mockResolvedValue({ user: { id: "user-1" } });
    const failed = jest.fn<ReadProfile>(
      async () => ({ success: false, errors: [] }) as never,
    );
    const thrown = jest.fn<ReadProfile>(async () => {
      throw new Error("boom");
    });

    await expect(
      createAuthOtpAccentResolver(failed)(payload("sign-in"), createContext()),
    ).resolves.toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
    await expect(
      createAuthOtpAccentResolver(thrown)(payload("sign-in"), createContext()),
    ).resolves.toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
  });

  it("returns the default accent for a user without a profile", async () => {
    findUserByEmail.mockResolvedValue({ user: { id: "user-1" } });

    const result = await createAuthOtpAccentResolver(
      jest.fn<ReadProfile>(async () => profileFound()),
    )(payload("sign-in"), createContext());

    expect(result).toEqual({ accentHex: DEFAULT_PROFILE_ACCENT_HEX });
  });
});
