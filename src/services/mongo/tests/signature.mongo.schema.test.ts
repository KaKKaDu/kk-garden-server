import { describe, expect, it } from "@jest/globals";
import {
  parseSignature,
  SignatureMongoSchema,
} from "../../../schemas/models/signature.mongo.schema.ts";
import { validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "s1",
  value: "v",
  visualisationId: "g1",
  signatureProof: "p",
  createdAt: new Date(),
};

describe("signature Mongo schema", () => {
  it("accepts a signature", () => {
    expect(validate(SignatureMongoSchema, stored)).toEqual([]);
  });

  it("keeps each value and each garden unique", () => {
    expect(SignatureMongoSchema.path("value").options.unique).toBe(true);
    expect(SignatureMongoSchema.path("visualisationId").options.unique).toBe(
      true,
    );
  });

  it("parses with the shared schema", () => {
    expect(parseSignature(stored).visualisationId).toBe("g1");
    expect(() => parseSignature({ _id: "s1" })).toThrow();
  });
});
