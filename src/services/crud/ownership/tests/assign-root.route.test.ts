import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";

const createOwnershipTransaction =
  jest.fn<
    (
      ownerId: string,
      visualisationId: string,
      pendingId?: string,
    ) => Promise<SuccessDataAny>
  >();

jest.unstable_mockModule(
  "@/services/transactions/ownership-creation/index.ts",
  () => ({
    getOwnershipCreationService: () => ({ createOwnershipTransaction }),
  }),
);

const { assignRootRoute } =
  await import("@/routes/assign/assign-root.route.ts");
// The shared test app mounts the route under /profile.
const { buildRouteApp } = await import("../../profile/tests/route-app.ts");
const { ownership } = await import("./ownership-fixtures.ts");

const assign = (
  app: Awaited<ReturnType<typeof buildRouteApp>>,
  payload: object,
) => app.inject({ method: "POST", url: "/profile", payload });

describe("POST /assign", () => {
  beforeEach(() => {
    createOwnershipTransaction.mockReset();
    createOwnershipTransaction.mockResolvedValue({
      success: true,
      data: ownership,
    });
  });

  it("assigns the chosen pending garden to the signed-in user", async () => {
    const app = await buildRouteApp(assignRootRoute, "user-1");

    const response = await assign(app, {
      visualisationId: "v-1",
      pendingId: "pending-1",
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: true });
    expect(createOwnershipTransaction).toHaveBeenCalledWith(
      "user-1",
      "v-1",
      "pending-1",
    );
  });

  it("allows assigning a saved garden without a pending id", async () => {
    const app = await buildRouteApp(assignRootRoute, "user-1");

    await assign(app, { visualisationId: "v-1" });

    expect(createOwnershipTransaction).toHaveBeenCalledWith(
      "user-1",
      "v-1",
      undefined,
    );
  });

  it("refuses a missing garden id or extra fields with 400", async () => {
    const app = await buildRouteApp(assignRootRoute, "user-1");

    expect((await assign(app, {})).statusCode).toBe(400);
    expect(
      (await assign(app, { visualisationId: "v-1", userId: "user-2" }))
        .statusCode,
    ).toBe(400);
    expect(createOwnershipTransaction).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(assignRootRoute, null);

    expect((await assign(app, { visualisationId: "v-1" })).statusCode).toBe(
      401,
    );
  });

  it("passes 403 without a paid payment on", async () => {
    createOwnershipTransaction.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 403, message: "Payment required" })],
    });
    const app = await buildRouteApp(assignRootRoute, "user-1");

    const response = await assign(app, { visualisationId: "v-1" });

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ message: "Payment required" });
  });
});
