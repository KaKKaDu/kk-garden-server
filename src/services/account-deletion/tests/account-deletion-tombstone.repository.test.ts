import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ObjectId } from "mongodb";
import { AccountDeletionTombstoneRepository } from "../tombstone/account-deletion-tombstone.repository.ts";
import { createMongoService } from "../../avatar/tests/upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const tombstones = {
  createIndex: jest.fn<Fn>(async () => "index"),
  findOne: jest.fn<Fn>(async () => null),
  insertOne: jest.fn<Fn>(async () => ({ acknowledged: true })),
};
const users = {
  findOne: jest.fn<Fn>(async () => null),
  updateOne: jest.fn<Fn>(async () => ({ matchedCount: 1 })),
};
const collection = jest.fn<(name: string) => object>((name) =>
  name === "user" ? users : tombstones,
);
const createRepository = () =>
  new AccountDeletionTombstoneRepository(
    createMongoService({ connection: { db: { collection } } }),
  );
const session = { id: "session" } as never;
const objectIdText = "64b7f0c2a1b2c3d4e5f60718";
const messageOf = (result: { success: boolean; errors?: Error[] }) =>
  result.success ? null : result.errors?.[0].message;

describe("AccountDeletionTombstoneRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a unique index on the user id", async () => {
    const result = await createRepository().initialize();

    expect(collection).toHaveBeenCalledWith("account_deletion_tombstones");
    expect(tombstones.createIndex).toHaveBeenCalledWith(
      { userId: 1 },
      { name: "unique_account_deletion_tombstone_user_id", unique: true },
    );
    expect(result).toEqual({ success: true, data: { ready: true } });
  });

  it("tells whether a tombstone exists", async () => {
    const repository = createRepository();
    tombstones.findOne.mockResolvedValueOnce({
      userId: "user-1",
      deletedAt: new Date(),
    });

    expect((await repository.isDeleted.direct("user-1")).data).toEqual({
      deleted: true,
    });
    expect((await repository.isDeleted("user-2", session)).data).toEqual({
      deleted: false,
    });
    expect(tombstones.findOne.mock.calls[0][1]).toMatchObject({
      session: undefined,
    });
    expect(tombstones.findOne.mock.calls[1][1]).toMatchObject({ session });
  });

  it("fails on a stored tombstone with a bad shape", async () => {
    tombstones.findOne.mockResolvedValueOnce({
      userId: "user-1",
      deletedAt: "yesterday",
    });

    const result = await createRepository().isDeleted.direct("user-1");

    expect(result.success).toBe(false);
  });

  it("needs a transaction for the fence and for creating", async () => {
    const repository = createRepository();

    expect(messageOf(await repository.fenceMutation.direct("user-1"))).toBe(
      "Account mutation fence requires a Mongo transaction",
    );
    expect(
      messageOf(
        await repository.create.direct({
          userId: "user-1",
          deletedAt: new Date(),
        }),
      ),
    ).toBe("Account deletion tombstones require a Mongo transaction");
    expect(collection).not.toHaveBeenCalled();
  });

  it("blocks the mutation of a deleted or missing account", async () => {
    const repository = createRepository();
    tombstones.findOne.mockResolvedValueOnce({ _id: "tombstone" });

    expect((await repository.fenceMutation("user-1", session)).data).toEqual({
      allowed: false,
    });
    expect(users.findOne).not.toHaveBeenCalled();

    expect((await repository.fenceMutation("user-1", session)).data).toEqual({
      allowed: false,
    });
    expect(users.updateOne).not.toHaveBeenCalled();
  });

  it("moves updatedAt forward only if nobody changed it meanwhile", async () => {
    jest.spyOn(Date, "now").mockReturnValue(1_000);
    const updatedAt = new Date(5_000);
    users.findOne.mockResolvedValueOnce({ _id: "x", updatedAt });
    users.findOne.mockResolvedValueOnce({ _id: "x" });
    const repository = createRepository();

    expect(
      (await repository.fenceMutation(objectIdText, session)).data,
    ).toEqual({
      allowed: true,
    });
    await repository.fenceMutation("plain-id", session);

    const [firstFilter, firstUpdate] = users.updateOne.mock.calls[0];
    expect(firstFilter).toEqual({ _id: new ObjectId(objectIdText), updatedAt });
    expect(firstUpdate).toEqual({ $set: { updatedAt: new Date(5_001) } });
    expect(users.updateOne.mock.calls[1][0]).toEqual({
      _id: "plain-id",
      updatedAt: { $exists: false },
    });
    expect(users.updateOne.mock.calls[1][1]).toEqual({
      $set: { updatedAt: new Date(1_000) },
    });
    jest.restoreAllMocks();
  });

  it("answers 409 when the user changed during the fence", async () => {
    users.findOne.mockResolvedValueOnce({ _id: "x", updatedAt: new Date() });
    users.updateOne.mockResolvedValueOnce({ matchedCount: 0 });

    const result = await createRepository().fenceMutation("user-1", session);

    expect(result.success ? null : result.errors[0].status).toBe(409);
    expect(messageOf(result)).toBe(
      "Account changed while applying the mutation fence",
    );
  });

  it("inserts a checked tombstone in the transaction", async () => {
    const repository = createRepository();
    const tombstone = { userId: "user-1", deletedAt: new Date() };

    const result = await repository.create(tombstone, session);
    const bad = await repository.create(
      { ...tombstone, extra: true } as never,
      session,
    );

    expect(result).toEqual({ success: true, data: tombstone });
    expect(tombstones.insertOne).toHaveBeenCalledTimes(1);
    expect(tombstones.insertOne).toHaveBeenCalledWith(tombstone, { session });
    expect(bad.success).toBe(false);
  });
});
