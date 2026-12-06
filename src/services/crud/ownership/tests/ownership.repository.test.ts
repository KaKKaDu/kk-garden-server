import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { OwnershipRepository } from "../ownership.repository.ts";
import { ownership } from "./ownership-fixtures.ts";

type Query = { session: jest.Mock; exec: () => Promise<unknown> };
const query = (result: unknown): Query => ({
  session: jest.fn(),
  exec: async () => result,
});
const asDocument = (raw: object) => ({ toObject: () => raw });

const save = jest.fn<(options?: object) => Promise<unknown>>();
class Ownership {
  save = save;
  static findOne = jest.fn<(filter: object) => Query>();
  static exists = jest.fn<(filter: object) => Query>();
}
const deleteMany = jest.fn<
  (filter: object, options: object) => Promise<unknown>
>(async () => ({}));
const collection = jest.fn((name: string) => ({ name, deleteMany }));

const repository = new OwnershipRepository(
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: {
        models: { Ownership },
        connection: { db: { collection } },
      } as unknown as Mongoose,
    }),
  } as unknown as MongoRepository),
);
const session = { id: "session" } as never;
const messageOf = (result: { success: boolean; errors?: Error[] }) =>
  result.success ? null : result.errors?.[0].message;

describe("OwnershipRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("finds the ownership of a user inside the session", async () => {
    const found = query(asDocument(ownership));
    Ownership.findOne.mockReturnValue(found);

    const result = await repository.getByUserId("user-1", session);

    expect(Ownership.findOne).toHaveBeenCalledWith({ userId: "user-1" });
    expect(found.session).toHaveBeenCalledWith(session);
    expect(result.data).toEqual(ownership);
  });

  it("fails with the user id when there is no ownership", async () => {
    Ownership.findOne.mockReturnValue(query(null));

    const result = await repository.getByUserId.direct("user-9");

    expect(messageOf(result)).toBe(
      "Ownership with userId user-9 was not found",
    );
  });

  it("checks whether a user owns a garden", async () => {
    Ownership.exists.mockReturnValueOnce(query({ _id: "ownership-1" }));
    Ownership.exists.mockReturnValueOnce(query(null));

    const owner = await repository.hasOwnershipForUser.direct("user-1");
    const other = await repository.hasOwnershipForUser.direct("user-2");

    expect(owner.data).toEqual({ exists: true });
    expect(other.data).toEqual({ exists: false });
  });

  it("finds the ownership of a signature, and fails when missing", async () => {
    Ownership.findOne.mockReturnValueOnce(query(asDocument(ownership)));
    Ownership.findOne.mockReturnValueOnce(query(null));

    const found = await repository.getBySignatureId.direct("signature-1");
    const missing = await repository.getBySignatureId.direct("signature-9");

    expect(Ownership.findOne).toHaveBeenCalledWith({
      signatureId: "signature-1",
    });
    expect(found.data).toEqual(ownership);
    expect(messageOf(missing)).toBe(
      "Ownership with signatureId signature-9 was not found",
    );
  });

  it("creates an ownership with or without a session and refuses invalid ones", async () => {
    save.mockResolvedValue(asDocument(ownership));

    await repository.create(ownership, session);
    await repository.create.direct(ownership);
    const invalid = await repository.create.direct({
      ...ownership,
      userId: "",
    });

    expect(save).toHaveBeenNthCalledWith(1, { session });
    expect(save).toHaveBeenNthCalledWith(2);
    expect(save).toHaveBeenCalledTimes(2);
    expect(invalid.success).toBe(false);
  });

  it("deletes the ownerships of a user", async () => {
    await repository.deleteByUserId("user-1", session);

    expect(collection).toHaveBeenCalledWith("ownerships");
    expect(deleteMany).toHaveBeenCalledWith({ userId: "user-1" }, { session });
  });
});
