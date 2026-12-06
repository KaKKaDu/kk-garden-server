import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

const listRequests =
  jest.fn<(userId: string, query: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ listRequests }),
}));

const { sharingRequestListRoute } =
  await import("@/routes/sharing/requests/sharing-request-list.route.ts");
const { buildApp, listResponse } = await import("./sharing-fixtures.ts");

const get = (app: Awaited<ReturnType<typeof buildApp>>, query: string) =>
  app.inject({ method: "GET", url: `/sharing/requests${query}` });

describe("GET /sharing/requests", () => {
  beforeEach(() => {
    listRequests.mockReset();
    listRequests.mockResolvedValue({ success: true, data: listResponse });
  });

  it("lists entries for the given direction with default paging", async () => {
    const app = await buildApp(sharingRequestListRoute, "user-1", "/sharing");

    const response = await get(app, "?direction=incoming");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(listResponse);
    expect(listRequests).toHaveBeenCalledWith("user-1", {
      direction: "incoming",
      page: 1,
      pageSize: 50,
    });
  });

  it("passes the page and page size on", async () => {
    const app = await buildApp(sharingRequestListRoute, "user-1", "/sharing");

    await get(app, "?direction=outgoing&page=3&pageSize=5");

    expect(listRequests).toHaveBeenCalledWith("user-1", {
      direction: "outgoing",
      page: 3,
      pageSize: 5,
    });
  });

  it("needs a known direction (400)", async () => {
    const app = await buildApp(sharingRequestListRoute, "user-1", "/sharing");

    expect((await get(app, "")).statusCode).toBe(400);
    expect((await get(app, "?direction=both")).statusCode).toBe(400);
    expect(listRequests).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(sharingRequestListRoute, null, "/sharing");

    expect((await get(app, "?direction=incoming")).statusCode).toBe(401);
  });
});
