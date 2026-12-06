import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ObjectId } from "mongodb";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { AccountDeletionRepository } from "../account-deletion.repository.ts";
import { createMongoService } from "../../avatar/tests/upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;
type FakeCollection = {
  findOne: jest.Mock<Fn>;
  find: jest.Mock<(...args: unknown[]) => { toArray: Fn }>;
  rows: jest.Mock<Fn>;
  deleteOne: jest.Mock<Fn>;
  deleteMany: jest.Mock<Fn>;
};

const collections = new Map<string, FakeCollection>();
const fake = (name: string): FakeCollection => {
  if (!collections.has(name)) {
    const rows = jest.fn<Fn>(async () => []);
    collections.set(name, {
      findOne: jest.fn<Fn>(async () => null),
      find: jest.fn(() => ({ toArray: rows })),
      rows,
      deleteOne: jest.fn<Fn>(async () => ({ deletedCount: 1 })),
      deleteMany: jest.fn<Fn>(async () => ({ deletedCount: 0 })),
    });
  }
  return collections.get(name)!;
};
const collection = jest.fn((name: string) => fake(name));
const createRepository = () =>
  new AccountDeletionRepository(
    createMongoService({ connection: { db: { collection } } }),
  );
const session = { id: "session" } as never;
const objectIdText = "64b7f0c2a1b2c3d4e5f60718";

describe("AccountDeletionRepository", () => {
  beforeEach(() => {
    collections.clear();
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("loads the user, profile and avatar uploads", async () => {
    const user = { _id: new ObjectId(objectIdText), email: "a@b.c" };
    fake("user").findOne.mockResolvedValueOnce(user);
    fake("profiles").findOne.mockResolvedValueOnce({ _id: objectIdText });
    fake("profile_avatar_upload_sessions").rows.mockResolvedValueOnce([
      { _id: "upload-1" },
    ]);

    const result = await createRepository().getSnapshot(objectIdText);

    expect(fake("user").findOne).toHaveBeenCalledWith({
      _id: new ObjectId(objectIdText),
    });
    expect(fake("profiles").findOne).toHaveBeenCalledWith({
      _id: objectIdText,
    });
    expect(fake("profile_avatar_upload_sessions").find).toHaveBeenCalledWith({
      ownerId: objectIdText,
    });
    expect(result.data).toEqual({
      user,
      profile: { _id: objectIdText },
      uploads: [{ _id: "upload-1" }],
    });
  });

  it("reads the user inside the transaction", async () => {
    fake("user").findOne.mockResolvedValueOnce({
      _id: "plain",
      email: "a@b.c",
    });

    const result = await createRepository().getUserForDeletion(
      "plain",
      session,
    );

    expect(fake("user").findOne).toHaveBeenCalledWith(
      { _id: "plain" },
      { session },
    );
    expect(result.data).toEqual({ user: { _id: "plain", email: "a@b.c" } });
  });

  it("collects signature ids and unique visualisation ids", async () => {
    fake("ownerships").rows.mockResolvedValueOnce([
      { signatureId: "s-1" },
      { signatureId: "s-2" },
    ]);
    fake("signatures").rows.mockResolvedValueOnce([
      { _id: "s-1", visualisationId: "v-1" },
      { _id: "s-2", visualisationId: "v-1" },
    ]);

    const result = await createRepository().getCascadeRecords(
      "user-1",
      session,
    );

    expect(fake("ownerships").find).toHaveBeenCalledWith(
      { userId: "user-1" },
      { projection: { signatureId: 1 }, session },
    );
    expect(fake("signatures").find.mock.calls[0][0]).toEqual({
      _id: { $in: ["s-1", "s-2"] },
    });
    expect(result.data).toEqual({
      signatureIds: ["s-1", "s-2"],
      visualisationIds: ["v-1"],
    });
  });

  it("skips the signature lookup when there are no ownerships", async () => {
    const result = await createRepository().getCascadeRecords(
      "user-1",
      session,
    );

    expect(collection).not.toHaveBeenCalledWith("signatures");
    expect(result.data).toEqual({ signatureIds: [], visualisationIds: [] });
  });

  it("deletes sessions, accounts, passkeys and then the user", async () => {
    const result = await createRepository().deleteAuthRecordsAndUser(
      objectIdText,
      "a@b.c",
      session,
    );

    const rawId = new ObjectId(objectIdText);
    for (const name of ["session", "account", "passkey"]) {
      expect(fake(name).deleteMany).toHaveBeenCalledWith(
        { userId: rawId },
        { session },
      );
    }
    expect(fake("user").deleteOne).toHaveBeenCalledWith(
      { _id: rawId },
      { session },
    );
    expect(result.data).toEqual({ deletedCount: 1 });
  });

  it("matches only the OTP records of this exact email", async () => {
    fake("verification").rows.mockResolvedValueOnce([{ _id: "otp-1" }]);

    await createRepository().deleteAuthRecordsAndUser(
      "user-1",
      "A.B+C@X.com",
      session,
    );

    const filter = fake("verification").find.mock.calls[0][0] as {
      identifier: { $regex: string; $options: string };
    };
    const regex = new RegExp(
      filter.identifier.$regex,
      filter.identifier.$options,
    );
    expect(regex.test("sign-in-otp-a.b+c@x.com")).toBe(true);
    expect(regex.test("forget-password-otp-a.b+c@x.com")).toBe(true);
    expect(regex.test("change-email-otp-a.b+c@x.com-new@x.com")).toBe(true);
    expect(regex.test("sign-in-otp-aXb+c@x.com")).toBe(false);
    expect(regex.test("sign-in-otp-a.b+c@x.com.evil")).toBe(false);
    expect(fake("verification").deleteMany).toHaveBeenCalledWith(
      { _id: { $in: ["otp-1"] } },
      { session },
    );
  });

  it("does not delete verifications when none match", async () => {
    await createRepository().deleteAuthRecordsAndUser(
      "user-1",
      "a@b.c",
      session,
    );

    expect(fake("verification").deleteMany).not.toHaveBeenCalled();
  });

  it("fails when Mongo is not reachable", async () => {
    const repository = new AccountDeletionRepository(
      new MongoService({
        getConnection: async () => ({
          success: false,
          errors: [new Error("down")],
        }),
      } as never),
    );

    const result = await repository.getSnapshot("user-1");

    expect(result.success).toBe(false);
    expect(collection).not.toHaveBeenCalled();
  });
});
