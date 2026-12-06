import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";

type Fn = (...args: unknown[]) => Promise<unknown>;

const consume = jest.fn<Fn>();
const createIndexes = jest.fn<Fn>(async () => undefined);
const limiterOptions: object[] = [];

class FakeRateLimiterRes {}

jest.unstable_mockModule("rate-limiter-flexible", () => ({
  RateLimiterRes: FakeRateLimiterRes,
  RateLimiterMongo: class {
    consume = consume;
    createIndexes = createIndexes;
    constructor(options: object) {
      limiterOptions.push(options);
    }
  },
}));

const { MongoService } = await import("@/services/mongo/mongo.service.ts");
const { ProfileLookupRepository } =
  await import("@/services/crud/profile-lookup/profile-lookup.repository.ts");

const code = "ABCDEFGHJKMNPQRS";
const stored = {
  _id: "user-1",
  displayName: "Rose Gardener",
  lookupCode: code,
};
const createIndex = jest.fn<Fn>(async () => "index");
const findOne = jest.fn<Fn>();
const updateOne = jest.fn<Fn>(async () => ({ modifiedCount: 1 }));
const collection = jest.fn<(name: string) => object>(() => ({
  createIndex,
  findOne,
  updateOne,
}));
const connection = {
  connection: { db: { collection } },
} as unknown as Mongoose;

const createRepository = () =>
  new ProfileLookupRepository(
    new MongoService({
      getConnection: async () => ({ success: true, data: connection }),
    } as never),
  );

describe("ProfileLookupRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("creates the unique code index and the rate limiter", async () => {
    const result = await createRepository().initialize();

    expect(result).toEqual({ success: true, data: { ready: true } });
    expect(collection).toHaveBeenCalledWith("profiles");
    expect(createIndex).toHaveBeenCalledWith(
      { lookupCode: 1 },
      { name: "profile_lookup_code_unique", unique: true, sparse: true },
    );
    expect(limiterOptions.at(-1)).toMatchObject({ points: 30, duration: 60 });
    expect(createIndexes).toHaveBeenCalled();
  });

  it("refuses lookups before it is ready", async () => {
    const result = await createRepository().consumeLimit("user-1");

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 503,
      message: "Profile lookup is not ready",
    });
  });

  it("counts lookups per requester and answers 429 at the limit", async () => {
    const repository = createRepository();
    await repository.initialize();
    consume.mockResolvedValueOnce({});
    consume.mockRejectedValueOnce(new FakeRateLimiterRes());

    const first = await repository.consumeLimit("user-1");
    const second = await repository.consumeLimit("user-1");

    expect(consume).toHaveBeenCalledWith("user-1");
    expect(first).toEqual({ success: true, data: { consumed: true } });
    expect(second.success ? null : second.errors[0].status).toBe(429);
  });

  it("reads a profile by id, or null", async () => {
    findOne.mockResolvedValueOnce(stored).mockResolvedValueOnce(null);
    const repository = createRepository();

    const found = await repository.getProfileById("user-1", null);
    const missing = await repository.getProfileById("user-2", null);

    expect(found.data).toEqual({ profile: stored });
    expect(missing.data).toEqual({ profile: null });
  });

  it("sets a code only when the profile has none", async () => {
    findOne.mockResolvedValue(stored);

    const result = await createRepository().setCodeIfMissing(
      "user-1",
      code,
      null,
    );

    expect(updateOne.mock.calls[0].slice(0, 2)).toEqual([
      { _id: "user-1", lookupCode: { $exists: false } },
      { $set: { lookupCode: code } },
    ]);
    expect(result.data).toEqual({ profile: stored });
  });

  it("refuses to store an invalid code", async () => {
    const result = await createRepository().setCodeIfMissing(
      "user-1",
      "bad",
      null,
    );

    expect(result.success).toBe(false);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it("removes the code and says whether one was removed", async () => {
    updateOne.mockResolvedValueOnce({ modifiedCount: 0 });

    const result = await createRepository().invalidateLookupCode(
      "user-1",
      null,
    );

    expect(updateOne.mock.calls[0][1]).toEqual({ $unset: { lookupCode: "" } });
    expect(result.data).toEqual({ invalidated: false });
  });

  it("finds a profile by a normalised code", async () => {
    findOne.mockResolvedValue(stored);

    await createRepository().findByLookupCode(` ${code.toLowerCase()} `);

    expect(findOne).toHaveBeenCalledWith({ lookupCode: code });
  });
});
