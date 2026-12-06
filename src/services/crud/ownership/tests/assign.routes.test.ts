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
jest.unstable_mockModule("@/routes/assign/assign-root.route.ts", () => ({
  assignRootRoute: "assign-root",
}));
jest.unstable_mockModule("@/routes/assign/assign-cancel.route.ts", () => ({
  assignCancelRoute: "assign-cancel",
}));

const { assignRoutes } = await import("@/routes/assign/assign.routes.ts");

describe("assignRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await assignRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers assign and cancel under the Assignment name", async () => {
    await assignRoutes(fastify);

    expect(handleRoutes).toHaveBeenCalledWith(
      ["assign-root", "assign-cancel"],
      fastify,
      "Assignment",
    );
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(assignRoutes(fastify)).rejects.toThrow("registration failed");
  });
});
