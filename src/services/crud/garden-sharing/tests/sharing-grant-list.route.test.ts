import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

const listGrants =
  jest.fn<(userId: string, query: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ listGrants }),
}));

const { sharingGrantListRoute } =
  await import("@/routes/sharing/grants/sharing-grant-list.route.ts");
const { buildApp, listResponse } = await import("./sharing-fixtures.ts");

const get = (app: Awaited<ReturnType<typeof buildApp>>, query: string) =>
  app.inject({ method: "GET", url: `/sharing/grants${query}` });

describe("GET /sharing/grants", () => {
  beforeEach(() => {
    listGrants.mockReset();
    listGrants.mockResolvedValue({ success: true, data: listResponse });
  });

  it("lists entries for the given direction with default paging", async () => {
    const app = await buildApp(sharingGrantListRoute, "user-1", "/sharing");

    const response = await get(app, "?direction=incoming");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(listResponse);
    expect(listGrants).toHaveBeenCalledWith("user-1", {
      direction: "incoming",
      page: 1,
      pageSize: 50,
    });
  });

  it("passes the page and page size on", async () => {
    const app = await buildApp(sharingGrantListRoute, "user-1", "/sharing");

    await get(app, "?direction=outgoing&page=3&pageSize=5");

    expect(listGrants).toHaveBeenCalledWith("user-1", {
      direction: "outgoing",
      page: 3,
      pageSize: 5,
    });
  });

  it("needs a known direction (400)", async () => {
    const app = await buildApp(sharingGrantListRoute, "user-1", "/sharing");

    expect((await get(app, "")).statusCode).toBe(400);
    expect((await get(app, "?direction=both")).statusCode).toBe(400);
    expect(listGrants).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(sharingGrantListRoute, null, "/sharing");

    expect((await get(app, "?direction=incoming")).statusCode).toBe(401);
  });
});
