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

const { profileRoutes } = await import("@/routes/profile/profile.routes.ts");
const { profileRootGetRoute } =
  await import("@/routes/profile/profile-root.get.route.ts");
const { profileRootPatchRoute } =
  await import("@/routes/profile/profile-root.patch.route.ts");
const { profileLookupRoute } =
  await import("@/routes/profile/lookup/profile-lookup.route.ts");

describe("profileRoutes", () => {
  const fastify = {} as FastifyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await profileRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the six profile routes under the Profile name", async () => {
    await profileRoutes(fastify);

    const [routes, instance, name] = handleRoutes.mock.calls[0];
    expect(routes).toHaveLength(6);
    expect(routes).toEqual(
      expect.arrayContaining([
        profileRootGetRoute,
        profileRootPatchRoute,
        profileLookupRoute,
      ]),
    );
    expect(instance).toBe(fastify);
    expect(name).toBe("Profile");
  });

  it("passes a registration failure on", async () => {
    handleRoutes.mockRejectedValueOnce(new Error("registration failed"));

    await expect(profileRoutes(fastify)).rejects.toThrow("registration failed");
  });
});
