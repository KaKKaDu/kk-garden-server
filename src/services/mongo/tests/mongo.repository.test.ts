import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";

const connect = jest.fn<(uri: string, options: object) => Promise<unknown>>();
const fakeMongoose = { connect, connection: { readyState: 0 } };

jest.unstable_mockModule("mongoose", () => ({
  default: fakeMongoose,
  Mongoose: class {},
}));

const { MongoRepository, getConfiguredMongoDatabase } =
  await import("../mongo.repository.ts");

describe("MongoRepository", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    connect.mockReset();
    connect.mockImplementation(async () => {
      fakeMongoose.connection.readyState = 1;
      return fakeMongoose;
    });
    fakeMongoose.connection.readyState = 0;
    process.env = {
      ...originalEnv,
      MONGODB_URI: "mongodb://localhost:27017",
      MONGODB_DB_NAME: "garden-test",
    };
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("connects with the URI and the database name", async () => {
    const result = await new MongoRepository().getConnection();

    expect(result.success).toBe(true);
    expect(connect).toHaveBeenCalledWith("mongodb://localhost:27017", {
      dbName: "garden-test",
    });
  });

  it("reuses an open connection", async () => {
    const repository = new MongoRepository();
    await repository.getConnection();
    await repository.getConnection();

    expect(connect).toHaveBeenCalledTimes(1);
  });

  it("connects again when the connection was lost", async () => {
    const repository = new MongoRepository();
    await repository.getConnection();
    fakeMongoose.connection.readyState = 0;
    await repository.getConnection();

    expect(connect).toHaveBeenCalledTimes(2);
  });

  it("fails without the URI or the database name", async () => {
    delete process.env.MONGODB_URI;
    const withoutUri = await new MongoRepository().getConnection();
    process.env.MONGODB_URI = "mongodb://localhost:27017";
    delete process.env.MONGODB_DB_NAME;
    const withoutName = await new MongoRepository().getConnection();

    expect(!withoutUri.success && withoutUri.errors[0]?.message).toContain(
      "MONGODB_URI",
    );
    expect(!withoutName.success && withoutName.errors[0]?.message).toContain(
      "MONGODB_DB_NAME",
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("returns a failed result when connecting fails", async () => {
    connect.mockRejectedValue(new Error("ECONNREFUSED"));

    const result = await new MongoRepository().getConnection();

    expect(!result.success && result.errors[0]?.message).toBe("ECONNREFUSED");
  });

  it("reads the configured database, and throws without one", () => {
    const db = { databaseName: "garden-test" };

    expect(getConfiguredMongoDatabase({ connection: { db } } as never)).toBe(
      db,
    );
    expect(() =>
      getConfiguredMongoDatabase({ connection: {} } as never),
    ).toThrow("no configured database");
  });
});
