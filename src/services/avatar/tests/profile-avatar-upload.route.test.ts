import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const initialize = jest.fn<() => Promise<SuccessDataAny>>();
const issue =
  jest.fn<(ownerId: string, body: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/avatar/avatar-upload/index.ts", () => ({
  getAvatarUploadService: () => ({ initialize, issue }),
}));

const { profileAvatarUploadRoute } =
  await import("@/routes/profile/avatar/upload/profile-avatar-upload.route.ts");
const { buildRouteApp } = await import("../../crud/profile/tests/route-app.ts");

const issued = {
  uploadId: "upload-1",
  uploadUrl: "https://storage.example.com/upload",
  expiresAt: "2026-12-06T12:15:00.000Z",
};
const body = { contentType: "image/png", byteSize: 2048 };
const send = (app: Awaited<ReturnType<typeof buildRouteApp>>, payload = body) =>
  app.inject({ method: "POST", url: "/profile/avatar/upload", payload });

describe("POST /profile/avatar/upload", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    initialize.mockResolvedValue({ success: true, data: { ready: true } });
    issue.mockResolvedValue({ success: true, data: issued });
  });

  it("issues an upload for the signed-in user without caching", async () => {
    const app = await buildRouteApp(profileAvatarUploadRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(issued);
    expect(issue).toHaveBeenCalledWith("user-1", body);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("refuses other image types and files over 5,000,000 bytes", async () => {
    const app = await buildRouteApp(profileAvatarUploadRoute, "user-1");

    const gif = await send(app, { contentType: "image/gif", byteSize: 10 });
    const large = await send(app, {
      contentType: "image/png",
      byteSize: 5_000_001,
    });

    expect(gif.statusCode).toBe(400);
    expect(large.statusCode).toBe(400);
    expect(issue).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileAvatarUploadRoute, null);

    expect((await send(app)).statusCode).toBe(401);
  });

  it("passes the service error status on", async () => {
    issue.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 429, message: "Too many uploads" })],
    });
    const app = await buildRouteApp(profileAvatarUploadRoute, "user-1");

    expect((await send(app)).statusCode).toBe(429);
  });

  it("answers 500 when the service returns no data", async () => {
    issue.mockResolvedValue({ success: true });
    const app = await buildRouteApp(profileAvatarUploadRoute, "user-1");

    expect((await send(app)).statusCode).toBe(500);
  });

  it("stops the start when upload storage cannot be prepared", async () => {
    initialize.mockResolvedValue({ success: false, errors: [] });
    const app = await buildRouteApp(profileAvatarUploadRoute, "user-1");

    await expect(app.ready()).rejects.toThrow(
      "Avatar upload persistence could not initialize",
    );
  });
});
