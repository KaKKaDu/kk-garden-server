import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";

const deleteAccount =
  jest.fn<(userId: string) => Promise<SuccessDataAny<{ deleted: true }>>>();

jest.unstable_mockModule("@/services/account-deletion/index.ts", () => ({
  getAccountDeletionService: () => ({ deleteAccount }),
}));

const { accountDeleteRoute } =
  await import("@/routes/account/account-delete.route.ts");

type SignedIn = { userId: string | null; sessionAgeSeconds: number | null };

// The route reads both request.user and request.session, so this app sets both.
const buildApp = async ({
  userId,
  sessionAgeSeconds,
}: SignedIn): Promise<FastifyInstance> => {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest("user", null);
  app.decorateRequest("session", null);
  app.addHook("preHandler", async (request): Promise<void> => {
    request.user = (userId ? { id: userId } : null) as never;
    request.session = (
      sessionAgeSeconds === null
        ? null
        : { createdAt: new Date(Date.now() - sessionAgeSeconds * 1_000) }
    ) as never;
  });
  await app.register(
    async (instance: FastifyInstance): Promise<void> => {
      await accountDeleteRoute(instance);
    },
    { prefix: "/account" },
  );
  return app;
};

const send = (
  app: FastifyInstance,
  payload: object = { confirmation: "DELETE" },
) => app.inject({ method: "DELETE", url: "/account", payload });

describe("DELETE /account", () => {
  beforeEach(() => {
    deleteAccount.mockReset();
    deleteAccount.mockResolvedValue({ success: true, data: { deleted: true } });
  });

  it("deletes the account of a freshly signed-in user", async () => {
    const app = await buildApp({ userId: "user-1", sessionAgeSeconds: 10 });

    const response = await send(app);

    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ success: true });
    expect(deleteAccount).toHaveBeenCalledWith("user-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a user or without a session", async () => {
    for (const signedIn of [
      { userId: null, sessionAgeSeconds: 10 },
      { userId: "user-1", sessionAgeSeconds: null },
    ]) {
      const response = await send(await buildApp(signedIn));

      expect(response.statusCode).toBe(401);
    }
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("asks for a new sign-in when the session is older than five minutes", async () => {
    const app = await buildApp({ userId: "user-1", sessionAgeSeconds: 301 });

    const response = await send(app);

    expect(response.statusCode).toBe(403);
    expect(response.json().message).toBe(
      "Sign in again to delete your account",
    );
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("needs the exact DELETE confirmation", async () => {
    const app = await buildApp({ userId: "user-1", sessionAgeSeconds: 10 });

    for (const payload of [
      {},
      { confirmation: "delete" },
      { confirmation: "DELETE", extra: 1 },
    ]) {
      expect((await send(app, payload)).statusCode).toBe(400);
    }
    expect(deleteAccount).not.toHaveBeenCalled();
  });

  it("passes the service error status on", async () => {
    deleteAccount.mockResolvedValue({
      success: false,
      errors: [
        new AppError({
          status: 409,
          message: "Account changed during deletion",
        }),
      ],
    });
    const app = await buildApp({ userId: "user-1", sessionAgeSeconds: 10 });

    const response = await send(app);

    expect(response.statusCode).toBe(409);
    expect(response.json().message).toBe("Account changed during deletion");
  });

  it("answers 500 when the service throws", async () => {
    deleteAccount.mockRejectedValue(new Error("boom"));
    const app = await buildApp({ userId: "user-1", sessionAgeSeconds: 10 });

    const response = await send(app);

    expect(response.statusCode).toBe(500);
  });
});
