import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const removeAvatar = jest.fn<(userId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/profile/index.ts", () => ({
  getProfileService: () => ({ removeAvatar }),
}));

const { profileAvatarDeleteRoute } =
  await import("@/routes/profile/avatar/profile-avatar-delete.route.ts");
const { buildRouteApp } = await import("../../crud/profile/tests/route-app.ts");

describe("DELETE /profile/avatar", () => {
  beforeEach(() => {
    removeAvatar.mockReset();
    removeAvatar.mockResolvedValue({ success: true, data: { success: true } });
  });

  it("removes the avatar of the signed-in user", async () => {
    const app = await buildRouteApp(profileAvatarDeleteRoute, "user-1");

    const response = await app.inject({
      method: "DELETE",
      url: "/profile/avatar",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(removeAvatar).toHaveBeenCalledWith("user-1");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileAvatarDeleteRoute, null);

    const response = await app.inject({
      method: "DELETE",
      url: "/profile/avatar",
    });

    expect(response.statusCode).toBe(401);
    expect(removeAvatar).not.toHaveBeenCalled();
  });

  it("passes the service error status on", async () => {
    removeAvatar.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Inactive account" })],
    });
    const app = await buildRouteApp(profileAvatarDeleteRoute, "user-1");

    const response = await app.inject({
      method: "DELETE",
      url: "/profile/avatar",
    });

    expect(response.statusCode).toBe(403);
  });

  it("answers 500 when the service throws", async () => {
    removeAvatar.mockRejectedValue(new Error("crash"));
    const app = await buildRouteApp(profileAvatarDeleteRoute, "user-1");

    const response = await app.inject({
      method: "DELETE",
      url: "/profile/avatar",
    });

    expect(response.statusCode).toBe(500);
  });
});
