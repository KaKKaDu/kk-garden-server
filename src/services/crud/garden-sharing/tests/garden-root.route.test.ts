import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const getGardenForOwner =
  jest.fn<(userId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ getGardenForOwner }),
}));

const { gardenRootRoute } =
  await import("@/routes/garden/garden-root.route.ts");
const { buildApp } = await import("./sharing-fixtures.ts");
const { visualisation } =
  await import("../../visualisation-pending/tests/visualisation-fixtures.ts");

const get = (app: Awaited<ReturnType<typeof buildApp>>) =>
  app.inject({ method: "GET", url: "/garden" });

describe("GET /garden", () => {
  beforeEach(() => {
    getGardenForOwner.mockReset();
    getGardenForOwner.mockResolvedValue({ success: true, data: visualisation });
  });

  it("returns the own garden as a single generation without caching", async () => {
    const app = await buildApp(gardenRootRoute, "user-1", "/garden");

    const response = await get(app);
    const body = response.json();

    expect(response.statusCode).toBe(200);
    expect(body.generations).toHaveLength(1);
    expect(body.generations[0].visualisationId).toBe(visualisation._id);
    expect(body.constants.largeGridConstants.size).toBe(68);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(gardenRootRoute, null, "/garden");

    const response = await get(app);

    expect(response.statusCode).toBe(401);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("passes 404 when the user has no garden", async () => {
    getGardenForOwner.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Garden not found" })],
    });
    const app = await buildApp(gardenRootRoute, "user-1", "/garden");

    expect((await get(app)).statusCode).toBe(404);
  });

  it("answers 500 when the garden lookup returns no data", async () => {
    getGardenForOwner.mockResolvedValue({ success: true });
    const app = await buildApp(gardenRootRoute, "user-1", "/garden");

    expect((await get(app)).statusCode).toBe(500);
  });
});
