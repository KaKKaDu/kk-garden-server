import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { ProfileRepository } from "../profile.repository.ts";

type Query = { session: jest.Mock; exec: () => Promise<unknown> };

const stored = { _id: "user-1", displayName: "Rose Gardener" };
const asDocument = (raw: object | null) =>
  raw ? { toObject: () => raw } : null;
const query = (raw: object | null): Query => ({
  session: jest.fn(),
  exec: async () => asDocument(raw),
});

const findById = jest.fn<(id: string) => Query>();
const findOneAndUpdate =
  jest.fn<(filter: object, update: object, options: object) => Query>();
const deleteOne = jest.fn<(filter: object, options: object) => Promise<object>>(
  async () => ({}),
);
const collection = jest.fn<(name: string) => { deleteOne: typeof deleteOne }>(
  () => ({ deleteOne }),
);

const connection = {
  models: { Profile: { findById, findOneAndUpdate } },
  connection: { db: { collection } },
} as unknown as Mongoose;
const repository = new ProfileRepository(
  new MongoService({
    getConnection: async () => ({ success: true, data: connection }),
  } as unknown as MongoRepository),
);

describe("ProfileRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("reads a profile by id and uses the session when given", async () => {
    const found = query(stored);
    findById.mockReturnValue(found);
    const session = { id: "session" };

    const result = await repository.getById("user-1", session as never);

    expect(findById).toHaveBeenCalledWith("user-1");
    expect(found.session).toHaveBeenCalledWith(session);
    expect(result).toEqual({ success: true, data: { profile: stored } });
  });

  it("returns a null profile when none is stored", async () => {
    findById.mockReturnValue(query(null));

    const result = await repository.getById.direct("user-1");

    expect(result).toEqual({ success: true, data: { profile: null } });
  });

  it("sets a trimmed display name and may create the profile", async () => {
    findOneAndUpdate.mockReturnValue(query(stored));

    await repository.updateFields.direct("user-1", {
      displayName: "  Rose Gardener ",
    });

    const [filter, update, options] = findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: "user-1" });
    expect(update).toEqual({ $set: { displayName: "Rose Gardener" } });
    expect(options).toMatchObject({ new: true, upsert: true });
  });

  it("unsets a cleared bio and accent without creating a profile", async () => {
    findOneAndUpdate.mockReturnValue(query(null));

    const result = await repository.updateFields.direct("user-1", {
      bio: null,
      accentHex: null,
    });

    const [, update, options] = findOneAndUpdate.mock.calls[0];
    expect(update).toEqual({ $unset: { bio: 1, accentHex: 1 } });
    expect(options).toMatchObject({ upsert: false });
    expect(result).toEqual({ success: true, data: { profile: null } });
  });

  it("fails when no field changes", async () => {
    const result = await repository.updateFields.direct("user-1", {});

    expect(result.success ? null : result.errors[0].message).toBe(
      "At least one profile field must be updated",
    );
    expect(findOneAndUpdate).not.toHaveBeenCalled();
  });

  it("swaps the avatar only when the current key matches", async () => {
    findOneAndUpdate.mockReturnValue(
      query({ ...stored, avatarObjectKey: "old.webp" }),
    );

    const result = await repository.setAvatarObjectKeyIfCurrent.direct(
      "user-1",
      "new.webp",
      "old.webp",
    );

    const [filter, update] = findOneAndUpdate.mock.calls[0];
    expect(filter).toEqual({ _id: "user-1", avatarObjectKey: "old.webp" });
    expect(update).toEqual({ $set: { avatarObjectKey: "new.webp" } });
    expect(result.data?.displacedAvatarObjectKey).toBe("old.webp");
  });

  it("expects no avatar when no current key is given, and reports a miss", async () => {
    findOneAndUpdate.mockReturnValue(query(null));

    const result = await repository.setAvatarObjectKeyIfCurrent.direct(
      "user-1",
      "new.webp",
      null,
    );

    expect(findOneAndUpdate.mock.calls[0][0]).toEqual({
      _id: "user-1",
      avatarObjectKey: { $exists: false },
    });
    expect(result.data).toEqual({
      previousProfile: null,
      displacedAvatarObjectKey: null,
    });
  });

  it("deletes the profile document with the session", async () => {
    const session = { id: "session" };

    const result = await repository.deleteById("user-1", session as never);

    expect(collection).toHaveBeenCalledWith("profiles");
    expect(deleteOne).toHaveBeenCalledWith({ _id: "user-1" }, { session });
    expect(result).toEqual({ success: true, data: { deleted: true } });
  });
});
