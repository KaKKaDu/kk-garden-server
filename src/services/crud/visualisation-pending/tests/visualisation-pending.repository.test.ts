import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";

const consume = jest.fn<(key: string) => Promise<unknown>>();
const limiterOptions: object[] = [];
class RateLimiterRes {}
class RateLimiterMongo {
  constructor(options: object) {
    limiterOptions.push(options);
  }
  consume = consume;
  createIndexes = async () => undefined;
}
jest.unstable_mockModule("rate-limiter-flexible", () => ({
  RateLimiterMongo,
  RateLimiterRes,
}));

const { MongoService } = await import("@/services/mongo/mongo.service.ts");
const { VisualisationPendingRepository } =
  await import("../visualisation-pending.repository.ts");
const { pending } = await import("./visualisation-fixtures.ts");

type Query = {
  select: jest.Mock;
  session: jest.Mock;
  exec: () => Promise<unknown>;
};
const query = (result: unknown): Query => {
  const chain = {
    select: jest.fn(),
    session: jest.fn(),
    exec: async () => result,
  };
  chain.select.mockReturnValue(chain);
  return chain;
};
const asDocument = (raw: object) => ({ toObject: () => raw });

const save = jest.fn<(options?: object) => Promise<unknown>>();
class VisualisationPendingDto {
  save = save;
  static createIndexes = jest.fn(async () => undefined);
  static findOne = jest.fn<(filter: object) => Query>();
  static find = jest.fn<(filter: object) => Query>();
  static deleteMany = jest.fn<(filter: object) => Query>();
}
const db = {};
const createRepository = () =>
  new VisualisationPendingRepository(
    new MongoService({
      getConnection: async () => ({
        success: true,
        data: {
          models: { VisualisationPendingDto },
          connection: { db },
        } as unknown as Mongoose,
      }),
    } as never),
  );
const session = { id: "session" } as never;
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("VisualisationPendingRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    limiterOptions.length = 0;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("refuses generations with 503 before it is initialized", async () => {
    const result = await createRepository().consumeGenerationLimit("user-1");

    expect(errorOf(result)).toMatchObject({
      status: 503,
      message: "Garden generation is not ready",
    });
  });

  it("allows 10 generations per minute per user after initializing", async () => {
    const repository = createRepository();
    consume.mockResolvedValue({});

    await repository.initialize();
    const result = await repository.consumeGenerationLimit("user-1");

    expect(VisualisationPendingDto.createIndexes).toHaveBeenCalled();
    expect(limiterOptions[0]).toMatchObject({
      storeClient: db,
      tableName: "garden_generation_limits",
      keyPrefix: "garden-generation",
      points: 10,
      duration: 60,
    });
    expect(consume).toHaveBeenCalledWith("user-1");
    expect(result).toEqual({ success: true, data: { consumed: true } });
  });

  it("answers 429 when the limit is used up and 503 when the limiter fails", async () => {
    const repository = createRepository();
    await repository.initialize();

    consume.mockRejectedValueOnce(new RateLimiterRes());
    const limited = await repository.consumeGenerationLimit("user-1");
    consume.mockRejectedValueOnce(new Error("db down"));
    const broken = await repository.consumeGenerationLimit("user-1");

    expect(errorOf(limited)).toMatchObject({ status: 429 });
    expect(errorOf(broken)).toMatchObject({ status: 503 });
  });

  it("finds a pending garden of the owner, and 404 when missing", async () => {
    const repository = createRepository();
    const found = query(asDocument(pending));
    VisualisationPendingDto.findOne.mockReturnValueOnce(found);
    VisualisationPendingDto.findOne.mockReturnValueOnce(query(null));

    const result = await repository.getByPendingIdAndVisualisationId(
      "user-1",
      "pending-1",
      pending._id,
      session,
    );
    const missing = await repository.getByPendingIdAndVisualisationId.direct(
      "user-2",
      "pending-1",
      pending._id,
    );

    expect(VisualisationPendingDto.findOne.mock.calls[0][0]).toEqual({
      ownerId: "user-1",
      pendingId: "pending-1",
      _id: pending._id,
    });
    expect(found.session).toHaveBeenCalledWith(session);
    expect(result.data).toEqual(pending);
    expect(errorOf(missing)).toMatchObject({ status: 404 });
  });

  it("checks for an existing pending garden by reading only its id", async () => {
    const repository = createRepository();
    const found = query(null);
    VisualisationPendingDto.findOne.mockReturnValue(found);

    const result = await repository.existsByPendingIdAndVisualisationId.direct(
      "user-1",
      "pending-1",
      pending._id,
    );

    expect(found.select).toHaveBeenCalledWith({ _id: 1 });
    expect(result.data).toEqual({ exists: false });
  });

  it("creates a pending garden inside the session", async () => {
    save.mockResolvedValue(asDocument(pending));

    const result = await createRepository().create(pending, session);

    expect(save).toHaveBeenCalledWith({ session });
    expect(result.data).toEqual(pending);
  });

  it("returns and deletes all pending gardens of a selection", async () => {
    const repository = createRepository();
    VisualisationPendingDto.find.mockReturnValue(query([asDocument(pending)]));
    const removal = query({});
    VisualisationPendingDto.deleteMany.mockReturnValue(removal);

    const result = await repository.deleteByPendingId(
      "user-1",
      "pending-1",
      session,
    );

    expect(VisualisationPendingDto.deleteMany).toHaveBeenCalledWith({
      ownerId: "user-1",
      pendingId: "pending-1",
    });
    expect(removal.session).toHaveBeenCalledWith(session);
    expect(result.data).toEqual([pending]);
  });

  it("skips the delete when the selection is empty", async () => {
    VisualisationPendingDto.find.mockReturnValue(query([]));

    const result = await createRepository().deleteByPendingId.direct(
      "user-1",
      "pending-9",
    );

    expect(result.data).toEqual([]);
    expect(VisualisationPendingDto.deleteMany).not.toHaveBeenCalled();
  });
});
