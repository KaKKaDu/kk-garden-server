import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ObjectId } from "mongodb";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { UserRepository } from "@/services/crud/user/user.repository.ts";

const findOne =
  jest.fn<(filter: object, options: object) => Promise<unknown>>();
const collection = jest.fn<(name: string) => { findOne: typeof findOne }>(
  () => ({ findOne }),
);
const connection = {
  connection: { db: { collection } },
} as unknown as Mongoose;

const mongoService = new MongoService({
  getConnection: async () => ({ success: true, data: connection }),
} as unknown as MongoRepository);

const document = {
  _id: new ObjectId("507f1f77bcf86cd799439011"),
  email: "gardener@example.com",
  role: "user",
};

describe("UserRepository", () => {
  beforeEach(() => {
    findOne.mockReset();
    collection.mockClear();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("reads the user collection by ObjectId and maps the document", async () => {
    findOne.mockResolvedValue(document);

    const result = await new UserRepository(mongoService).getById.direct(
      "507f1f77bcf86cd799439011",
    );

    expect(collection).toHaveBeenCalledWith("user");
    expect(findOne.mock.calls[0][0]).toEqual({
      _id: new ObjectId("507f1f77bcf86cd799439011"),
    });
    expect(result).toEqual({
      success: true,
      data: {
        _id: "507f1f77bcf86cd799439011",
        authId: "507f1f77bcf86cd799439011",
        email: "gardener@example.com",
        role: "user",
        status: "active",
      },
    });
  });

  it("fails when the user does not exist", async () => {
    findOne.mockResolvedValue(null);

    const result = await new UserRepository(mongoService).getById.direct(
      "user-1",
    );

    expect(result.success ? null : result.errors[0].message).toBe(
      "User with id user-1 was not found",
    );
  });

  it("derives the status from the stored signals", async () => {
    findOne.mockResolvedValueOnce({ ...document, banned: true });
    findOne.mockResolvedValueOnce({ ...document, deletedAt: new Date() });
    const repository = new UserRepository(mongoService);

    const banned = await repository.getById.direct("user-1");
    const deleted = await repository.getById.direct("user-1");

    expect(banned.data?.status).toBe("suspended");
    expect(deleted.data?.status).toBe("deleted");
  });

  it("finds a user by email", async () => {
    findOne.mockResolvedValue(document);

    const result = await new UserRepository(mongoService).findByEmail.direct(
      "gardener@example.com",
    );

    expect(findOne.mock.calls[0][0]).toEqual({ email: "gardener@example.com" });
    expect(result.data?.user?.email).toBe("gardener@example.com");
  });

  it("returns a null user for an unknown email", async () => {
    findOne.mockResolvedValue(null);

    const result = await new UserRepository(mongoService).findByEmail.direct(
      "nobody@example.com",
    );

    expect(result).toEqual({ success: true, data: { user: null } });
  });

  it("passes the session to the query", async () => {
    findOne.mockResolvedValue(document);
    const session = { id: "session" };

    await new UserRepository(mongoService).findByEmail(
      "gardener@example.com",
      session as never,
    );

    expect(findOne.mock.calls[0][1]).toEqual({ session });
  });
});
