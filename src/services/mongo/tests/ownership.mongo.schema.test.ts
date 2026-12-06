import { describe, expect, it } from "@jest/globals";
import {
  OwnershipMongoSchema,
  parseOwnership,
} from "../../../schemas/models/ownership.mongo.schema.ts";
import { validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "o1",
  userId: "u1",
  signatureId: "s1",
  ownershipProof: "p",
  assignedAt: new Date(),
};

describe("ownership Mongo schema", () => {
  it("accepts an ownership", () => {
    expect(validate(OwnershipMongoSchema, stored)).toEqual([]);
  });

  it("allows one ownership per user and per signature", () => {
    expect(OwnershipMongoSchema.path("userId").options.unique).toBe(true);
    expect(OwnershipMongoSchema.path("signatureId").options.unique).toBe(true);
  });

  it("parses with the shared schema", () => {
    expect(parseOwnership(stored).userId).toBe("u1");
    expect(() =>
      parseOwnership({ ...stored, ownershipProof: undefined }),
    ).toThrow();
  });
});
