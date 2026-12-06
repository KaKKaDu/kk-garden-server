import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const declineRequest =
  jest.fn<(userId: string, id: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/garden-sharing/index.ts", () => ({
  getGardenSharingService: () => ({ declineRequest }),
}));

const { sharingRequestDeclineRoute } =
  await import("@/routes/sharing/requests/requestId/decline/sharing-request-decline.route.ts");
const { buildApp } = await import("./sharing-fixtures.ts");

const send = (app: Awaited<ReturnType<typeof buildApp>>, id = "request-1") =>
  app.inject({ method: "POST", url: `/sharing/requests/${id}/decline` });

describe("POST /sharing/requests/:requestId/decline", () => {
  beforeEach(() => {
    declineRequest.mockReset();
    declineRequest.mockResolvedValue({
      success: true,
      data: { success: true },
    });
  });

  it("passes the signed-in user and the id to the service", async () => {
    const app = await buildApp(
      sharingRequestDeclineRoute,
      "user-1",
      "/sharing",
    );

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(declineRequest).toHaveBeenCalledWith("user-1", "request-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildApp(sharingRequestDeclineRoute, null, "/sharing");

    expect((await send(app)).statusCode).toBe(401);
    expect(declineRequest).not.toHaveBeenCalled();
  });

  it("passes 404 for an id of someone else on", async () => {
    declineRequest.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 404, message: "Not found" })],
    });
    const app = await buildApp(
      sharingRequestDeclineRoute,
      "user-1",
      "/sharing",
    );

    expect((await send(app, "request-9")).statusCode).toBe(404);
  });

  it("passes 403 for an inactive account on", async () => {
    declineRequest.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Inactive" })],
    });
    const app = await buildApp(
      sharingRequestDeclineRoute,
      "user-1",
      "/sharing",
    );

    expect((await send(app)).statusCode).toBe(403);
  });
});
