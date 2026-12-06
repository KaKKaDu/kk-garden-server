import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

type Hook = (input: Record<string, unknown>) => Promise<unknown>;
type Options = {
  hooks: { before: Hook };
  databaseHooks: {
    session: { create: { before: Hook } };
    user: { create: { after: Hook } };
  };
};

const betterAuth = jest.fn((options: Options) => ({ options }));
const freshSessionMiddleware = jest.fn(async () => undefined);
const getAuthDb = jest.fn<() => Promise<SuccessDataAny>>();
const getRawEnvValue = jest.fn<(name: string) => string | null>();
const isDeleted = jest.fn<(userId: string) => Promise<boolean>>();
const linkVerifiedEmail =
  jest.fn<
    (id: string, email: string, verified: boolean) => Promise<SuccessDataAny>
  >();
const passkey = jest.fn((options: object) => ({ id: "passkey", options }));
const createAuthEmailSender = jest.fn(() => ({
  success: true,
  data: jest.fn(),
}));

class FakeAPIError extends Error {
  constructor(
    public status: string,
    body: { message: string },
  ) {
    super(body.message);
  }
}

jest.unstable_mockModule("better-auth", () => ({ betterAuth }));
jest.unstable_mockModule("better-auth/api", () => ({
  APIError: FakeAPIError,
  createAuthMiddleware: (handler: unknown) => handler,
  freshSessionMiddleware,
}));
jest.unstable_mockModule("better-auth/adapters/mongodb", () => ({
  mongodbAdapter: () => "mongo-adapter",
}));
jest.unstable_mockModule("better-auth/plugins", () => ({
  admin: () => ({ id: "admin" }),
  emailOTP: () => ({ id: "email-otp" }),
}));
jest.unstable_mockModule("@better-auth/passkey", () => ({ passkey }));
jest.unstable_mockModule("@lib/auth/auth-db.ts", () => ({ getAuthDb }));
jest.unstable_mockModule("@/services/env/index.ts", () => ({
  getEnvService: () => ({ getRawEnvValue }),
}));
jest.unstable_mockModule("@/services/account-deletion/index.ts", () => ({
  getAccountDeletionTombstoneService: () => ({ isDeleted }),
}));
jest.unstable_mockModule("@/services/crud/garden-payment/index.ts", () => ({
  getGardenPaymentService: () => ({ linkVerifiedEmail }),
}));
jest.unstable_mockModule("@lib/auth/auth-email.ts", () => ({
  authEmailVariables: { get: () => 300 },
  createAuthEmailSender,
  createAuthEmailDelivery: () => ({
    sendVerificationOTP: jest.fn(),
    after: jest.fn(),
  }),
}));

const { createAuthInstance } = await import("../auth.ts");

const env: Record<string, string> = {
  BETTER_AUTH_SECRET: "test-secret",
  BETTER_AUTH_URL: "http://localhost:8090",
  CLIENT_ORIGINS: "http://localhost:3000,http://127.0.0.1:3000",
  GOOGLE_CLIENT_ID: "test-google-id",
  GOOGLE_CLIENT_SECRET: "test-google-secret",
  GITHUB_CLIENT_ID: "test-github-id",
  GITHUB_CLIENT_SECRET: "test-github-secret",
};

const lastOptions = (): Options => betterAuth.mock.calls.at(-1)![0];

describe("createAuthInstance", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    getAuthDb.mockResolvedValue({
      success: true,
      data: { db: {}, client: {} },
    });
    getRawEnvValue.mockImplementation((name) => env[name] ?? null);
  });

  it("passes a failed database bridge through", async () => {
    const failure = { success: false as const, errors: [] };
    getAuthDb.mockResolvedValue(failure);

    await expect(createAuthInstance()).resolves.toBe(failure);
    expect(betterAuth).not.toHaveBeenCalled();
  });

  it("fails when the auth secret is missing", async () => {
    getRawEnvValue.mockImplementation((name) =>
      name === "BETTER_AUTH_SECRET" ? null : env[name],
    );

    const result = await createAuthInstance();

    expect(result.success ? null : result.errors[0].message).toBe(
      "BETTER_AUTH_SECRET is not defined in environment variables",
    );
  });

  it("fails when a social sign-in secret is missing", async () => {
    getRawEnvValue.mockImplementation((name) =>
      name === "GITHUB_CLIENT_SECRET" ? null : env[name],
    );

    const result = await createAuthInstance();

    expect(result.success).toBe(false);
  });

  it("builds better-auth with the URL, origins and passkey settings", async () => {
    const result = await createAuthInstance();

    expect(result.success).toBe(true);
    expect(lastOptions()).toMatchObject({
      secret: "test-secret",
      baseURL: "http://localhost:8090",
      trustedOrigins: ["http://localhost:3000", "http://127.0.0.1:3000"],
    });
    expect(passkey).toHaveBeenCalledWith(
      expect.objectContaining({ rpID: "localhost", rpName: "kk-garden" }),
    );
  });

  it("blocks the admin remove-user route and checks freshness on sensitive routes", async () => {
    await createAuthInstance();
    const before = lastOptions().hooks.before;

    await expect(before({ path: "/admin/remove-user" })).rejects.toThrow(
      "Use the account deletion endpoint",
    );
    await before({ path: "/passkey/delete-passkey" });
    await before({ path: "/get-session" });

    expect(freshSessionMiddleware).toHaveBeenCalledTimes(1);
  });

  it("refuses a new session for a deleted user", async () => {
    await createAuthInstance();
    const beforeSession = lastOptions().databaseHooks.session.create.before;

    isDeleted.mockResolvedValue(true);
    await expect(beforeSession({ userId: "user-1" })).resolves.toBe(false);
    isDeleted.mockResolvedValue(false);
    await expect(beforeSession({ userId: "user-1" })).resolves.toBeUndefined();
  });

  it("links paid gardens only for verified users and fails when linking fails", async () => {
    await createAuthInstance();
    const afterCreate = lastOptions().databaseHooks.user.create.after;
    const user = { id: "user-1", email: "a@example.com" };

    await afterCreate({ ...user, emailVerified: false });
    expect(linkVerifiedEmail).not.toHaveBeenCalled();

    linkVerifiedEmail.mockResolvedValue({ success: false, errors: [] });
    await expect(afterCreate({ ...user, emailVerified: true })).rejects.toThrow(
      "Verified payment entitlements could not be linked",
    );
  });
});
