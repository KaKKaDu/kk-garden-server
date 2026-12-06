import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { SuccessDataAny } from "@kk-garden/shared/errors";

type Execute = (
  callback: (connection: unknown) => Promise<unknown>,
  context: string,
) => Promise<SuccessDataAny>;

const execute = jest.fn<Execute>();

jest.unstable_mockModule("@/services/mongo/index.ts", () => ({
  getMongoService: () => ({ execute }),
}));

const { getAuthDb } = await import("../auth-db.ts");

const client = { name: "client" };
const db = { name: "garden-test" };
const connection = { connection: { getClient: () => client, db } };

describe("getAuthDb", () => {
  beforeEach(() => {
    execute.mockReset();
    execute.mockImplementation(async (callback) => ({
      success: true,
      data: (await callback(connection)) as object,
    }));
  });

  it("returns the configured database and the Mongo client", async () => {
    const result = await getAuthDb();

    expect(result).toEqual({ success: true, data: { db, client } });
  });

  it("runs through the Mongo service with its own report name", async () => {
    await getAuthDb();

    expect(execute).toHaveBeenCalledWith(
      expect.any(Function),
      "auth-db.getAuthDb",
    );
  });

  it("passes a failed connection through", async () => {
    const failure = { success: false as const, errors: [] };
    execute.mockResolvedValue(failure);

    await expect(getAuthDb()).resolves.toBe(failure);
  });

  it("fails when the connection has no database", async () => {
    let thrown: unknown;
    execute.mockImplementationOnce(async (callback) => {
      try {
        await callback({ connection: { getClient: () => client, db: null } });
      } catch (error: unknown) {
        thrown = error;
      }
      return { success: false, errors: [] };
    });

    const result = await getAuthDb();

    expect(result.success).toBe(false);
    expect(thrown).toEqual(
      new Error("MongoDB connection has no configured database"),
    );
  });
});
