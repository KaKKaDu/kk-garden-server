import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FastifyInstance } from "fastify";

const registerAuthGuard = jest.fn<(fastify: unknown) => void>();
const handleRoutes = jest.fn<
  (routes: unknown[], fastify: unknown, name: string) => Promise<void>
>(async () => undefined);

jest.unstable_mockModule("@lib/routes/auth-guard/auth-guard.ts", () => ({
  registerAuthGuard,
}));
jest.unstable_mockModule("@lib/routes/handle-routes/handle-routes.ts", () => ({
  handleRoutes,
}));
jest.unstable_mockModule("@/routes/account/account-delete.route.ts", () => ({
  accountDeleteRoute: "account-delete",
}));

const { accountRoutes } = await import("@/routes/account/account.routes.ts");

describe("accountRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await accountRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the delete route under the Account name", async () => {
    await accountRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      ["account-delete"],
      fastify,
      "Account",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(accountRoutes(fastify)).rejects.toThrow("registration failed");
  });
});
