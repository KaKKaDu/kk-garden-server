import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const verifyOwnership = jest.fn<(userId: string) => Promise<SuccessDataAny>>();

jest.unstable_mockModule(
  "@/services/transactions/ownership-verification/index.ts",
  async () => {
    const { OwnershipVerificationService } =
      await import("@/services/transactions/ownership-verification/ownership-verification.service.ts");
    const service = Object.assign(
      Object.create(OwnershipVerificationService.prototype),
      { verifyOwnership },
    );
    return { getOwnershipVerificationService: () => service };
  },
);

const { verifyRootRoute } =
  await import("@/routes/verify/verify-root.route.ts");
// The shared test app mounts the route under /profile.
const { buildRouteApp } =
  await import("../../../crud/profile/tests/route-app.ts");
const { allVerified } = await import("./verification-fixtures.ts");

const verify = (app: Awaited<ReturnType<typeof buildRouteApp>>) =>
  app.inject({ method: "POST", url: "/profile" });

describe("POST /verify", () => {
  beforeEach(() => {
    verifyOwnership.mockReset();
  });

  it("answers success and 100 percent when every point passes", async () => {
    verifyOwnership.mockResolvedValue({ success: true, data: allVerified() });
    const app = await buildRouteApp(verifyRootRoute, "user-1");

    const response = await verify(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      success: true,
      percentage: 100,
      data: allVerified(),
    });
    expect(verifyOwnership).toHaveBeenCalledWith("user-1");
  });

  it("answers 200 with a partial percentage when some points fail", async () => {
    const result = allVerified();
    result.ownershipProofVerified = { status: "failed", error: "Bad proof" };
    verifyOwnership.mockResolvedValue({ success: true, data: result });
    const app = await buildRouteApp(verifyRootRoute, "user-1");

    const body = (await verify(app)).json();

    expect(body.success).toBe(false);
    expect(body.percentage).toBe(86);
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(verifyRootRoute, null);

    expect((await verify(app)).statusCode).toBe(401);
    expect(verifyOwnership).not.toHaveBeenCalled();
  });

  it("passes a failed verification run on", async () => {
    verifyOwnership.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 503, message: "Database down" })],
    });
    const app = await buildRouteApp(verifyRootRoute, "user-1");

    expect((await verify(app)).statusCode).toBe(503);
  });

  it("answers 500 when the run returns no data", async () => {
    verifyOwnership.mockResolvedValue({ success: true });
    const app = await buildRouteApp(verifyRootRoute, "user-1");

    expect((await verify(app)).statusCode).toBe(500);
  });
});
