import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const revokeGrant =
  jest.fn<(userId: string, id: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ revokeGrant }),
}));

const { sharingGrantRevokeRoute } =
  await import("@/routes/sharing/grants/grantId/sharing-grant-revoke.route.ts");
const { buildApp } = await import("./sharing-fixtures.ts");

const send = (app: Awaited<ReturnType<typeof buildApp>>, id = "grant-1") =>
  app.inject({ method: "DELETE", url: `/sharing/grants/${id}` });

describe("DELETE /sharing/grants/:grantId", () => {
  beforeEach(() => {
    revokeGrant.mockReset();
    revokeGrant.mockResolvedValue({ success: true, data: { success: true } });
  });

  it("passes the signed-in user and the id to the service", async () => {
    const app = await buildApp(sharingGrantRevokeRoute, "user-1", "/sharing");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(revokeGrant).toHaveBeenCalledWith("user-1", "grant-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(sharingGrantRevokeRoute, null, "/sharing");

    expect((await send(app)).statusCode).toBe(401);
    expect(revokeGrant).not.toHaveBeenCalled();
  });

  it("passes 404 for an id of someone else on", async () => {
    revokeGrant.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Not found" })],
    });
    const app = await buildApp(sharingGrantRevokeRoute, "user-1", "/sharing");

    expect((await send(app, "grant-9")).statusCode).toBe(404);
  });

  it("passes 403 for an inactive account on", async () => {
    revokeGrant.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Inactive" })],
    });
    const app = await buildApp(sharingGrantRevokeRoute, "user-1", "/sharing");

    expect((await send(app)).statusCode).toBe(403);
  });
});
