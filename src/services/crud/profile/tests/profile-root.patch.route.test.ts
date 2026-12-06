import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const updateProfile =
  jest.fn<(userId: string, fields: object) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/profile/index.ts", () => ({
  getProfileService: () => ({ updateProfile }),
}));

const { profileRootPatchRoute } =
  await import("@/routes/profile/profile-root.patch.route.ts");
const { buildRouteApp, ownerResponse } = await import("./route-app.ts");

describe("PATCH /profile", () => {
  beforeEach(() => {
    updateProfile.mockReset();
    updateProfile.mockResolvedValue({ success: true, data: ownerResponse });
  });

  it("updates the profile and returns it without caching", async () => {
    const app = await buildRouteApp(profileRootPatchRoute, "user-1");

    const response = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { displayName: "  Rose Gardener  ", accentHex: "#AABBCC" },
    });

    expect(response.statusCode).toBe(200);
    expect(updateProfile).toHaveBeenCalledWith("user-1", {
      displayName: "Rose Gardener",
      accentHex: "#aabbcc",
    });
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("accepts null to clear the bio", async () => {
    const app = await buildRouteApp(profileRootPatchRoute, "user-1");

    await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { bio: null },
    });

    expect(updateProfile).toHaveBeenCalledWith("user-1", { bio: null });
  });

  it("refuses an empty body and unknown fields with 400", async () => {
    const app = await buildRouteApp(profileRootPatchRoute, "user-1");

    const empty = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: {},
    });
    const unknown = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { role: "admin" },
    });

    expect(empty.statusCode).toBe(400);
    expect(unknown.statusCode).toBe(400);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it("refuses an invalid accent colour with 400", async () => {
    const app = await buildRouteApp(profileRootPatchRoute, "user-1");

    const response = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { accentHex: "green" },
    });

    expect(response.statusCode).toBe(400);
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileRootPatchRoute, null);

    const response = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { displayName: "Rose" },
    });

    expect(response.statusCode).toBe(401);
  });

  it("passes the service error status on", async () => {
    updateProfile.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Inactive account" })],
    });
    const app = await buildRouteApp(profileRootPatchRoute, "user-1");

    const response = await app.inject({
      method: "PATCH",
      url: "/profile",
      payload: { displayName: "Rose" },
    });

    expect(response.statusCode).toBe(403);
  });
});
