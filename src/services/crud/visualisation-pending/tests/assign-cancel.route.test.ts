import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const deleteByPendingId =
  jest.fn<(ownerId: string, pendingId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule(
  "@/services/crud/visualisation-pending/index.ts",
  () => ({
    getVisualisationPendingService: () => ({
      deleteByPendingId: { direct: deleteByPendingId },
    }),
  }),
);

const { assignCancelRoute } =
  await import("@/routes/assign/assign-cancel.route.ts");
// The shared test app mounts the route under /profile.
const { buildRouteApp } = await import("../../profile/tests/route-app.ts");

const cancel = (
  app: Awaited<ReturnType<typeof buildRouteApp>>,
  payload: object = { pendingId: "pending-1" },
) => app.inject({ method: "DELETE", url: "/profile", payload });

describe("DELETE /assign", () => {
  beforeEach(() => {
    deleteByPendingId.mockReset();
    deleteByPendingId.mockResolvedValue({ success: true, data: [] });
  });

  it("deletes the pending gardens of the signed-in user", async () => {
    const app = await buildRouteApp(assignCancelRoute, "user-1");

    const response = await cancel(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(deleteByPendingId).toHaveBeenCalledWith("user-1", "pending-1");
  });

  it("answers 200 even when nothing was pending", async () => {
    deleteByPendingId.mockResolvedValue({ success: true, data: [] });
    const app = await buildRouteApp(assignCancelRoute, "user-1");

    expect((await cancel(app, { pendingId: "pending-9" })).statusCode).toBe(
      200,
    );
  });

  it("refuses a missing or empty pending id with 400", async () => {
    const app = await buildRouteApp(assignCancelRoute, "user-1");

    expect((await cancel(app, {})).statusCode).toBe(400);
    expect((await cancel(app, { pendingId: "" })).statusCode).toBe(400);
    expect(deleteByPendingId).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(assignCancelRoute, null);

    expect((await cancel(app)).statusCode).toBe(401);
  });

  it("passes a service error on", async () => {
    deleteByPendingId.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "Database down" })],
    });
    const app = await buildRouteApp(assignCancelRoute, "user-1");

    expect((await cancel(app)).statusCode).toBe(503);
  });
});
