import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { GardenDrawDataDto } from "@kk-garden/shared/types";

const consumeGenerationLimit =
  jest.fn<(ownerId: string) => Promise<SuccessDataAny>>();
const createPendingVisualisationsTransaction =
  jest.fn<
    (
      ownerId: string,
      pendingId: string,
      generations: GardenDrawDataDto[],
    ) => Promise<SuccessDataAny>
  >();

jest.unstable_mockModule(
  "@/services/crud/visualisation-pending/index.ts",
  () => ({
    getVisualisationPendingService: () => ({ consumeGenerationLimit }),
  }),
);
jest.unstable_mockModule(
  "@/services/transactions/pending-visualisation-creation/index.ts",
  () => ({
    getPendingVisualisationCreationService: () => ({
      createPendingVisualisationsTransaction,
    }),
  }),
);

const { generateRootRoute } =
  await import("@/routes/generate/generate-root.route.ts");
// The shared test app mounts the route under /profile.
const { buildRouteApp } = await import("../../profile/tests/route-app.ts");

const get = (app: Awaited<ReturnType<typeof buildRouteApp>>, query = "") =>
  app.inject({ method: "GET", url: `/profile${query}` });

describe("GET /generate", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    consumeGenerationLimit.mockResolvedValue({
      success: true,
      data: { consumed: true },
    });
    createPendingVisualisationsTransaction.mockImplementation(
      async (ownerId, pendingId, generations) => ({
        success: true,
        data: generations.map((data, index) => ({
          _id: `v2_${String(index).repeat(64)}`,
          ownerId,
          pendingId,
          data,
          createdAt: new Date(),
        })),
      }),
    );
  });

  it("generates three gardens by default under a new pending id", async () => {
    const app = await buildRouteApp(generateRootRoute, "user-1");

    const response = await get(app);
    const body = response.json();

    expect(response.statusCode).toBe(200);
    expect(body.generations).toHaveLength(3);
    expect(body.pendingId).toMatch(/^[0-9a-f-]{36}$/);
    expect(body.generations[0].visualisationId).toBe(`v2_${"0".repeat(64)}`);
    expect(body.constants.gridConstants).toEqual({
      size: 32,
      columns: 17,
      rows: 17,
    });
  });

  it("keeps the given pending id and count", async () => {
    const app = await buildRouteApp(generateRootRoute, "user-1");

    const response = await get(app, "?count=1&pendingId=pending-1");

    expect(response.json().pendingId).toBe("pending-1");
    expect(response.json().generations).toHaveLength(1);
    const [owner, pendingId, generations] =
      createPendingVisualisationsTransaction.mock.calls[0];
    expect([owner, pendingId, generations.length]).toEqual([
      "user-1",
      "pending-1",
      1,
    ]);
  });

  it("refuses a count outside 1 to 10 with 400", async () => {
    const app = await buildRouteApp(generateRootRoute, "user-1");

    expect((await get(app, "?count=0")).statusCode).toBe(400);
    expect((await get(app, "?count=11")).statusCode).toBe(400);
    expect(consumeGenerationLimit).not.toHaveBeenCalled();
  });

  it("answers 401 without a signed-in user", async () => {
    const app = await buildRouteApp(generateRootRoute, null);

    expect((await get(app)).statusCode).toBe(401);
  });

  it("stops with 429 when the generation limit is used up", async () => {
    consumeGenerationLimit.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 429, message: "Too many" })],
    });
    const app = await buildRouteApp(generateRootRoute, "user-1");

    expect((await get(app)).statusCode).toBe(429);
    expect(createPendingVisualisationsTransaction).not.toHaveBeenCalled();
  });

  it("answers 500 when the gardens cannot be saved", async () => {
    createPendingVisualisationsTransaction.mockResolvedValue({
      success: false,
      errors: [],
    });
    const app = await buildRouteApp(generateRootRoute, "user-1");

    const response = await get(app);

    expect(response.statusCode).toBe(500);
  });
});
