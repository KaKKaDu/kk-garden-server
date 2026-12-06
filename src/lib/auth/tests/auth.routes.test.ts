import { describe, expect, it, jest } from "@jest/globals";
import type { FastifyInstance } from "fastify";

const handleRoutes = jest.fn<
  (routes: unknown[], fastify: unknown, name: string) => Promise<void>
>(async () => undefined);
const authCatchAllRoute = jest.fn();

jest.unstable_mockModule("@lib/routes/handle-routes/handle-routes.ts", () => ({
  handleRoutes,
}));
jest.unstable_mockModule("@/routes/auth/auth-catch-all.route.ts", () => ({
  authCatchAllRoute,
}));

const { authRoutes } = await import("@/routes/auth/auth.routes.ts");

describe("authRoutes", () => {
  it("registers the catch-all route under the Authentication name", async () => {
    const fastify = {} as FastifyInstance;

    await authRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      [authCatchAllRoute],
      fastify,
      "Authentication",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(
      new Error("registration failed") as never,
    );

    await expect(authRoutes({} as FastifyInstance)).rejects.toThrow(
      "registration failed",
    );
  });
});
