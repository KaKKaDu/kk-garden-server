import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "@/services/mongo/mongo.repository.ts";
import { MongoService } from "@/services/mongo/mongo.service.ts";
import { SignatureRepository } from "@/services/crud/signature/signature.repository.ts";
import { signature } from "./crypto-keys.ts";

type Query = { session: jest.Mock; exec: () => Promise<unknown> };
const query = (raw: object | null): Query => ({
  session: jest.fn(),
  exec: async () => (raw ? { toObject: () => raw } : null),
});

const save = jest.fn<(options?: object) => Promise<unknown>>();
const created: unknown[] = [];
class Signature {
  constructor(data: object) {
    created.push(data);
  }
  save = save;
  static findById = jest.fn<(id: string) => Query>();
  static findOne = jest.fn<(filter: object) => Query>();
}
const deleteMany = jest.fn<
  (filter: object, options: object) => Promise<unknown>
>(async () => ({}));
const collection = jest.fn((name: string) => ({ name, deleteMany }));

const repository = new SignatureRepository(
  new MongoService({
    getConnection: async () => ({
      success: true,
      data: {
        models: { Signature },
        connection: { db: { collection } },
      } as unknown as Mongoose,
    }),
  } as unknown as MongoRepository),
);
const session = { id: "session" } as never;

describe("SignatureRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    created.length = 0;
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("reads a signature by id inside the session", async () => {
    const found = query(signature);
    Signature.findById.mockReturnValue(found);

    const result = await repository.getById("signature-1", session);

    expect(Signature.findById).toHaveBeenCalledWith("signature-1");
    expect(found.session).toHaveBeenCalledWith(session);
    expect(result).toEqual({ success: true, data: signature });
  });

  it("fails with the id when the signature is missing", async () => {
    Signature.findById.mockReturnValue(query(null));

    const result = await repository.getById.direct("signature-9");

    expect(result.success ? null : result.errors[0].message).toBe(
      "Signature with id signature-9 was not found",
    );
  });

  it("finds a signature by its garden", async () => {
    Signature.findOne.mockReturnValueOnce(query(signature));
    Signature.findOne.mockReturnValueOnce(query(null));

    const found =
      await repository.getByVisualisationId.direct("visualisation-1");
    const missing =
      await repository.getByVisualisationId.direct("visualisation-2");

    expect(Signature.findOne).toHaveBeenCalledWith({
      visualisationId: "visualisation-1",
    });
    expect(found.data).toEqual(signature);
    expect(missing.success).toBe(false);
  });

  it("creates a signature with or without a session", async () => {
    save.mockResolvedValue({ toObject: () => signature });

    await repository.create(signature, session);
    const result = await repository.create.direct(signature);

    expect(save).toHaveBeenNthCalledWith(1, { session });
    expect(save).toHaveBeenNthCalledWith(2);
    expect(created[0]).toEqual(signature);
    expect(result.data).toEqual(signature);
  });

  it("refuses to create an invalid signature", async () => {
    const result = await repository.create.direct({
      ...signature,
      visualisationId: "",
    });

    expect(result.success).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("deletes signatures by id in the signatures collection", async () => {
    const result = await repository.deleteByIds(["a", "b"], session);

    expect(collection).toHaveBeenCalledWith("signatures");
    expect(deleteMany).toHaveBeenCalledWith(
      { _id: { $in: ["a", "b"] } },
      { session },
    );
    expect(result).toEqual({ success: true, data: { deleted: true } });
  });
});
