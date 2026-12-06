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
jest.unstable_mockModule("@/routes/verify/verify-root.route.ts", () => ({
  verifyRootRoute: "verify-root",
}));

const { verifyRoutes } = await import("@/routes/verify/verify.routes.ts");

describe("verifyRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await verifyRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the verify route under the Verification name", async () => {
    await verifyRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      ["verify-root"],
      fastify,
      "Verification",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(verifyRoutes(fastify)).rejects.toThrow("registration failed");
  });
});
