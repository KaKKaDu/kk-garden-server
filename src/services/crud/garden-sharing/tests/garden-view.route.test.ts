import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const getGardenForViewer =
  jest.fn<(userId: string, grantId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ getGardenForViewer }),
}));

const { gardenViewRoute } =
  await import("@/routes/garden/grantId/garden-view.route.ts");
const { buildApp } = await import("./sharing-fixtures.ts");
const { visualisation } =
  await import("../../visualisation-pending/tests/visualisation-fixtures.ts");

const view = {
  constants: {
    gridConstants: { size: 32, columns: 17, rows: 17 },
    largeGridConstants: { size: 68, columns: 8, rows: 8 },
  },
  garden: visualisation,
  profile: {
    displayName: "Rose Gardener",
    accent: { effectiveHex: "#336633" },
    avatar: null,
  },
};
const get = (app: Awaited<ReturnType<typeof buildApp>>, grantId = "grant-1") =>
  app.inject({ method: "GET", url: `/garden/${grantId}` });

describe("GET /garden/:grantId", () => {
  beforeEach(() => {
    getGardenForViewer.mockReset();
    getGardenForViewer.mockResolvedValue({ success: true, data: view });
  });

  it("returns the shared garden and its owner profile", async () => {
    const app = await buildApp(gardenViewRoute, "user-2", "/garden");

    const response = await get(app);

    expect(response.statusCode).toBe(200);
    expect(response.json().profile.displayName).toBe("Rose Gardener");
    expect(getGardenForViewer).toHaveBeenCalledWith("user-2", "grant-1");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(gardenViewRoute, null, "/garden");

    expect((await get(app)).statusCode).toBe(401);
    expect(getGardenForViewer).not.toHaveBeenCalled();
  });

  it("passes 404 for a grant of someone else on", async () => {
    getGardenForViewer.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Garden not found" })],
    });
    const app = await buildApp(gardenViewRoute, "user-3", "/garden");

    expect((await get(app)).statusCode).toBe(404);
  });

  it("answers 500 when the view returns no data", async () => {
    getGardenForViewer.mockResolvedValue({ success: true });
    const app = await buildApp(gardenViewRoute, "user-2", "/garden");

    expect((await get(app)).statusCode).toBe(500);
  });
});
