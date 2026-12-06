import { describe, expect, it } from "@jest/globals";
import {
  parseProfile,
  ProfileMongoSchema,
} from "../../../schemas/models/profile.mongo.schema.ts";
import { validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "u1",
  displayName: "Kira",
  accentHex: "#7dbe5e",
  lookupCode: "ABCDEFGHJKMNPQRS",
};

describe("profile Mongo schema", () => {
  it("accepts a profile", () => {
    expect(validate(ProfileMongoSchema, stored)).toEqual([]);
  });

  it("accepts only lower-case hex colours", () => {
    expect(
      validate(ProfileMongoSchema, { ...stored, accentHex: "#7DBE5E" }),
    ).toEqual(["accentHex"]);
  });

  it("rejects a lookup code with look-alike characters", () => {
    expect(
      validate(ProfileMongoSchema, {
        ...stored,
        lookupCode: "ABCDEFGHJKMNPQR0",
      }),
    ).toEqual(["lookupCode"]);
  });

  it("parses with the shared schema, trimming the name", () => {
    expect(parseProfile({ ...stored, displayName: " Kira " }).displayName).toBe(
      "Kira",
    );
    expect(() => parseProfile({ _id: "u1" })).toThrow();
  });
});
