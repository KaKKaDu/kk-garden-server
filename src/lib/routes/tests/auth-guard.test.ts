import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import type { FastifyRequest } from "fastify";
import { createFakeReply } from "./fake-reply.ts";

const getSession = jest.fn<(options: object) => Promise<unknown>>();
const getAuthService = jest.fn<() => Promise<unknown>>();
const assertNotDeleted = jest.fn<(userId: string) => Promise<void>>();

jest.unstable_mockModule("@lib/auth/index.ts", () => ({ getAuthService }));
jest.unstable_mockModule("@/services/account-deletion/index.ts", () => ({
  getAccountDeletionTombstoneService: () => ({ assertNotDeleted }),
}));

const { authGuard } = await import("../auth-guard/auth-guard.ts");

const session = {
  user: { id: "user-1", email: "reader@example.com" },
  session: { id: "session-1" },
};
const createRequest = (): FastifyRequest =>
  ({ headers: { cookie: "session=abc" } }) as unknown as FastifyRequest;

describe("authGuard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    getAuthService.mockResolvedValue({
      success: true,
      data: { api: { getSession } },
    });
    getSession.mockResolvedValue(session);
    assertNotDeleted.mockResolvedValue(undefined);
  });

  it("puts the user and the session on the request", async () => {
    const request = createRequest();
    const reply = createFakeReply();

    await authGuard(request, reply);

    expect(request.user).toEqual(session.user);
    expect(request.session).toEqual(session.session);
    expect(reply.status).not.toHaveBeenCalled();
  });

  it("asks for a fresh session, without the cookie cache", async () => {
    await authGuard(createRequest(), createFakeReply());

    expect(getSession).toHaveBeenCalledWith(
      expect.objectContaining({ query: { disableCookieCache: true } }),
    );
  });

  it("answers 401 without a session", async () => {
    getSession.mockResolvedValue(null);
    const reply = createFakeReply();

    await authGuard(createRequest(), reply);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith({
      statusCode: 401,
      message: "Authentication required",
    });
  });

  it("refuses a deleted account with the tombstone's status", async () => {
    assertNotDeleted.mockRejectedValue(
      new AppError({ status: 403, message: "Account was deleted" }),
    );
    const request = createRequest();
    const reply = createFakeReply();

    await authGuard(request, reply);

    expect(assertNotDeleted).toHaveBeenCalledWith("user-1");
    expect(reply.status).toHaveBeenCalledWith(403);
    expect(request.user).toBeUndefined();
  });

  it("answers with the auth error when sign-in cannot start", async () => {
    getAuthService.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "Auth unavailable" })],
    });
    const reply = createFakeReply();

    await authGuard(createRequest(), reply);

    expect(reply.status).toHaveBeenCalledWith(503);
    expect(getSession).not.toHaveBeenCalled();
  });

  it("answers 500 when the session check fails unexpectedly", async () => {
    getSession.mockRejectedValue(new Error("Database down"));
    const reply = createFakeReply();

    await authGuard(createRequest(), reply);

    expect(reply.status).toHaveBeenCalledWith(500);
  });
});
