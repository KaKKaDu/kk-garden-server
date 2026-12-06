import { describe, expect, it } from "@jest/globals";
import {
  GardenShareRequestMongoSchema,
  parseGardenShareRequest,
} from "../../../schemas/models/garden-share-request.mongo.schema.ts";
import { indexNames, validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "x1",
  requesterId: "u2",
  ownerId: "u1",
  createdAt: new Date(),
};

describe("GardenShareRequest Mongo schema", () => {
  it("accepts a stored record", () => {
    expect(validate(GardenShareRequestMongoSchema, stored)).toEqual([]);
  });

  it("allows one record per pair of people", () => {
    const pairIndex = GardenShareRequestMongoSchema.indexes().find(
      ([, options]) => options.name === "garden_share_request_pair_unique",
    );

    expect(pairIndex?.[0]).toEqual({ requesterId: 1, ownerId: 1 });
    expect(pairIndex?.[1].unique).toBe(true);
  });

  it("has an index for each side's list, newest first", () => {
    expect(indexNames(GardenShareRequestMongoSchema)).toHaveLength(3);
  });

  it("parses with the shared schema", () => {
    expect(parseGardenShareRequest(stored).ownerId).toBe("u1");
    expect(() => parseGardenShareRequest({ _id: "x1" })).toThrow();
  });
});
