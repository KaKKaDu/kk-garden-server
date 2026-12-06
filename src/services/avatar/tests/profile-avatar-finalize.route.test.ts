import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const finalize =
  jest.fn<(userId: string, body: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/avatar/avatar-upload/index.ts", () => ({
  getAvatarUploadService: () => ({ finalize }),
}));

const { profileAvatarFinalizeRoute } =
  await import("@/routes/profile/avatar/finalize/profile-avatar-finalize.route.ts");
const { buildRouteApp } = await import("../../crud/profile/tests/route-app.ts");

const avatar = {
  url: "https://storage.example.com/a.webp",
  expiresAt: "2026-12-06T12:00:00.000Z",
};
const send = (
  app: Awaited<ReturnType<typeof buildRouteApp>>,
  payload: object = { uploadId: "upload-1" },
) => app.inject({ method: "POST", url: "/profile/avatar/finalize", payload });

describe("POST /profile/avatar/finalize", () => {
  beforeEach(() => {
    finalize.mockReset();
    finalize.mockResolvedValue({ success: true, data: { avatar } });
  });

  it("finalizes the upload and returns the avatar without caching", async () => {
    const app = await buildRouteApp(profileAvatarFinalizeRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ avatar });
    expect(finalize).toHaveBeenCalledWith("user-1", { uploadId: "upload-1" });
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("refuses an empty upload id or extra fields with 400", async () => {
    const app = await buildRouteApp(profileAvatarFinalizeRoute, "user-1");

    expect((await send(app, { uploadId: "" })).statusCode).toBe(400);
    expect(
      (await send(app, { uploadId: "upload-1", width: 10 })).statusCode,
    ).toBe(400);
    expect(finalize).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileAvatarFinalizeRoute, null);

    expect((await send(app)).statusCode).toBe(401);
  });

  it("passes conflicts and other service errors on", async () => {
    finalize.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 409, message: "Avatar changed" })],
    });
    const app = await buildRouteApp(profileAvatarFinalizeRoute, "user-1");

    const response = await send(app);

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ message: "Avatar changed" });
  });

  it("answers 500 when the service throws", async () => {
    finalize.mockRejectedValue(new Error("crash"));
    const app = await buildRouteApp(profileAvatarFinalizeRoute, "user-1");

    expect((await send(app)).statusCode).toBe(500);
  });
});
