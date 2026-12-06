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
jest.unstable_mockModule("@/routes/generate/generate-root.route.ts", () => ({
  generateRootRoute: "generate-root",
}));

const { generateRoutes } = await import("@/routes/generate/generate.routes.ts");

describe("generateRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await generateRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the one generation route", async () => {
    await generateRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      ["generate-root"],
      fastify,
      "Generation",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(generateRoutes(fastify)).rejects.toThrow(
      "registration failed",
    );
  });
});
