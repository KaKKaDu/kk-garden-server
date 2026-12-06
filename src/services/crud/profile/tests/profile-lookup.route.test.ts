import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const initialize = jest.fn<() => Promise<SuccessDataAny>>();
const resolveCard =
  jest.fn<(requesterId: string, code: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule("@/services/crud/profile-lookup/index.ts", () => ({
  getProfileLookupService: () => ({ initialize, resolveCard }),
}));

const { profileLookupRoute } =
  await import("@/routes/profile/lookup/profile-lookup.route.ts");
const { buildRouteApp } = await import("./route-app.ts");

const code = "ABCDEFGHJKMNPQRS";
const card = { displayName: "Rose Gardener", avatar: null };

describe("POST /profile/lookup", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    initialize.mockResolvedValue({ success: true, data: { ready: true } });
    resolveCard.mockResolvedValue({ success: true, data: card });
  });

  it("returns the card for a normalised code without caching", async () => {
    const app = await buildRouteApp(profileLookupRoute, "user-1");

    const response = await app.inject({
      method: "POST",
      url: "/profile/lookup",
      payload: { lookupCode: ` ${code.toLowerCase()} ` },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(card);
    expect(resolveCard).toHaveBeenCalledWith("user-1", code);
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });

  it("refuses a malformed code with 400", async () => {
    const app = await buildRouteApp(profileLookupRoute, "user-1");

    const response = await app.inject({
      method: "POST",
      url: "/profile/lookup",
      payload: { lookupCode: "SHORT" },
    });

    expect(response.statusCode).toBe(400);
    expect(resolveCard).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(profileLookupRoute, null);

    const response = await app.inject({
      method: "POST",
      url: "/profile/lookup",
      payload: { lookupCode: code },
    });

    expect(response.statusCode).toBe(401);
  });

  it("passes not found and rate limit answers on", async () => {
    resolveCard.mockResolvedValueOnce({
      success: false,
      errors: [new AppError({ status: 404, message: "Profile not found" })],
    });
    resolveCard.mockResolvedValueOnce({
      success: false,
      errors: [new AppError({ status: 429, message: "Limit reached" })],
    });
    const app = await buildRouteApp(profileLookupRoute, "user-1");
    const send = () =>
      app.inject({
        method: "POST",
        url: "/profile/lookup",
        payload: { lookupCode: code },
      });

    expect((await send()).statusCode).toBe(404);
    expect((await send()).statusCode).toBe(429);
  });

  it("prepares the lookup service when the app is ready", async () => {
    const app = await buildRouteApp(profileLookupRoute, "user-1");

    await app.ready();

    expect(initialize).toHaveBeenCalledTimes(1);
  });

  it("stops the start when the lookup service cannot be prepared", async () => {
    initialize.mockResolvedValue({ success: false, errors: [] });
    const app = await buildRouteApp(profileLookupRoute, "user-1");

    await expect(app.ready()).rejects.toThrow(
      "Profile lookup could not be initialized",
    );
  });
});
