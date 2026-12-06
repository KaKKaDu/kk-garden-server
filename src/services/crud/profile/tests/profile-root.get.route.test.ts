import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const getProfile = jest.fn<(userId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/profile/index.ts", () => ({
  getProfileService: () => ({ getProfile }),
}));

const { profileRootGetRoute } =
  await import("@/routes/profile/profile-root.get.route.ts");
const { buildRouteApp, ownerResponse } = await import("./route-app.ts");

describe("GET /profile", () => {
  beforeEach(() => {
    getProfile.mockReset();
  });

  it("returns the owner's profile and forbids caching", async () => {
    getProfile.mockResolvedValue({ success: true, data: ownerResponse });
    const app = await buildRouteApp(profileRootGetRoute, "user-1");

    const response = await app.inject({ method: "GET", url: "/profile" });

    expect(getProfile).toHaveBeenCalledWith("user-1");
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(ownerResponse);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("returns an unconfigured profile", async () => {
    const unconfigured = {
      configured: false,
      accent: { effectiveHex: "#336633" },
      avatar: null,
      lookupCode: null,
    };
    getProfile.mockResolvedValue({ success: true, data: unconfigured });
    const app = await buildRouteApp(profileRootGetRoute, "user-1");

    const response = await app.inject({ method: "GET", url: "/profile" });

    expect(response.json()).toEqual(unconfigured);
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileRootGetRoute, null);

    const response = await app.inject({ method: "GET", url: "/profile" });

    expect(response.statusCode).toBe(401);
    expect(getProfile).not.toHaveBeenCalled();
  });

  it("passes the service error status on", async () => {
    getProfile.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Deleted account" })],
    });
    const app = await buildRouteApp(profileRootGetRoute, "user-1");

    const response = await app.inject({ method: "GET", url: "/profile" });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ message: "Deleted account" });
  });

  it("answers 500 when the service throws", async () => {
    getProfile.mockRejectedValue(new Error("unexpected"));
    const app = await buildRouteApp(profileRootGetRoute, "user-1");

    const response = await app.inject({ method: "GET", url: "/profile" });

    expect(response.statusCode).toBe(500);
  });
});
