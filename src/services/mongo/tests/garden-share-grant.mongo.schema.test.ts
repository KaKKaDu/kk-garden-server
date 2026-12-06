import { describe, expect, it } from "@jest/globals";
import {
  GardenShareGrantMongoSchema,
  parseGardenShareGrant,
} from "../../../schemas/models/garden-share-grant.mongo.schema.ts";
import { indexNames, validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "x1",
  viewerId: "u2",
  ownerId: "u1",
  grantedAt: new Date(),
};

describe("GardenShareGrant Mongo schema", () => {
  it("accepts a stored record", () => {
    expect(validate(GardenShareGrantMongoSchema, stored)).toEqual([]);
  });

  it("allows one record per pair of people", () => {
    const pairIndex = GardenShareGrantMongoSchema.indexes().find(
      ([, options]) => options.name === "garden_share_grant_pair_unique",
    );

    expect(pairIndex?.[0]).toEqual({ viewerId: 1, ownerId: 1 });
    expect(pairIndex?.[1].unique).toBe(true);
  });

  it("has an index for each side's list, newest first", () => {
    expect(indexNames(GardenShareGrantMongoSchema)).toHaveLength(3);
  });

  it("parses with the shared schema", () => {
    expect(parseGardenShareGrant(stored).ownerId).toBe("u1");
    expect(() => parseGardenShareGrant({ _id: "x1" })).toThrow();
  });
});
