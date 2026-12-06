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
jest.unstable_mockModule("@/routes/garden/garden-root.route.ts", () => ({
  gardenRootRoute: "garden-root",
}));
jest.unstable_mockModule(
  "@/routes/garden/grantId/garden-view.route.ts",
  () => ({
    gardenViewRoute: "garden-view",
  }),
);

const { gardenRoutes } = await import("@/routes/garden/garden.routes.ts");

describe("gardenRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await gardenRoutes(fastify);

    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the own and the shared garden routes", async () => {
    await gardenRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      ["garden-root", "garden-view"],
      fastify,
      "Garden",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(gardenRoutes(fastify)).rejects.toThrow("registration failed");
  });
});
