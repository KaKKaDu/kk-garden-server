import { describe, expect, it } from "@jest/globals";
import {
  parseVisualisationPendingDto,
  VisualisationPendingDtoMongoSchema,
} from "../../../schemas/models/visualisation-pending-dto.mongo.schema.ts";
import { gardenData, indexNames } from "./mongo-test-helpers.ts";

const stored = {
  _id: "v1",
  pendingId: "p1",
  ownerId: "u1",
  data: gardenData,
  createdAt: new Date("2026-12-06T10:00:00Z"),
};

describe("pending visualisation Mongo schema", () => {
  it("removes pending gardens after 72 hours", () => {
    const ttlIndex = VisualisationPendingDtoMongoSchema.indexes().find(
      ([, options]) => options.expireAfterSeconds !== undefined,
    );

    expect(ttlIndex?.[0]).toEqual({ createdAt: 1 });
    expect(ttlIndex?.[1].expireAfterSeconds).toBe(72 * 60 * 60);
  });

  it("indexes pending gardens by owner and pending id", () => {
    expect(VisualisationPendingDtoMongoSchema.indexes()[0]?.[0]).toEqual({
      ownerId: 1,
      pendingId: 1,
    });
    expect(indexNames(VisualisationPendingDtoMongoSchema)).toContain(
      "visualisations_pending_created_at_ttl_72h",
    );
  });

  it("parses a pending garden and rejects one without an owner", () => {
    expect(parseVisualisationPendingDto(stored).pendingId).toBe("p1");
    expect(() =>
      parseVisualisationPendingDto({ ...stored, ownerId: "" }),
    ).toThrow();
  });
});
