import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { FastifyInstance } from "fastify";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

const registerAuthGuard = jest.fn<(fastify: unknown) => void>();
const handleRoutes = jest.fn<
  (routes: unknown[], fastify: unknown, name: string) => Promise<void>
>(async () => undefined);
const initialize = jest.fn<() => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@lib/routes/auth-guard/auth-guard.ts", () => ({
  registerAuthGuard,
}));
jest.unstable_mockModule("@lib/routes/handle-routes/handle-routes.ts", () => ({
  handleRoutes,
}));
jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ initialize }),
}));

const { sharingRoutes } = await import("@/routes/sharing/sharing.routes.ts");
const { sharingLookupRoute } =
  await import("@/routes/sharing/lookup/sharing-lookup.route.ts");
const { sharingGrantRevokeRoute } =
  await import("@/routes/sharing/grants/grantId/sharing-grant-revoke.route.ts");

type Hook = () => Promise<void>;
const addHook = jest.fn<(name: string, hook: Hook) => void>();
const fastify = { addHook } as unknown as FastifyInstance;

describe("sharingRoutes", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("adds the auth guard before the routes", async () => {
    await sharingRoutes(fastify);

    expect(registerAuthGuard).toHaveBeenCalledWith(fastify);
    expect(registerAuthGuard.mock.invocationCallOrder[0]).toBeLessThan(
      handleRoutes.mock.invocationCallOrder[0],
    );
  });

  it("registers the eight sharing routes under the Sharing name", async () => {
    await sharingRoutes(fastify);

    const [routes, , name] = handleRoutes.mock.calls[0];
    expect(routes).toHaveLength(8);
    expect(routes).toEqual(
      expect.arrayContaining([sharingLookupRoute, sharingGrantRevokeRoute]),
    );
    expect(name).toBe("Sharing");
  });

  it("initializes the sharing indexes when the server is ready", async () => {
    initialize.mockResolvedValue({ success: true, data: { ready: true } });
    await sharingRoutes(fastify);

    expect(addHook.mock.calls[0][0]).toBe("onReady");
    await addHook.mock.calls[0][1]();
    expect(initialize).toHaveBeenCalled();
  });

  it("stops the start when the indexes cannot be initialized", async () => {
    initialize.mockResolvedValue({ success: false, errors: [] });
    await sharingRoutes(fastify);

    await expect(addHook.mock.calls[0][1]()).rejects.toThrow(
      "Garden sharing indexes could not be initialized",
    );
  });
});
