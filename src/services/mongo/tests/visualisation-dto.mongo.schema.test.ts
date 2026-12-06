import { describe, expect, it } from "@jest/globals";
import {
  parseVisualisationDto,
  VisualisationDtoMongoSchema,
} from "../../../schemas/models/visualisation-dto.mongo.schema.ts";
import { gardenData, validate } from "./mongo-test-helpers.ts";

const stored = {
  _id: "v1",
  data: gardenData,
  createdAt: new Date("2026-12-06T10:00:00Z"),
};

describe("visualisation Mongo schema", () => {
  it("accepts a stored garden", () => {
    expect(validate(VisualisationDtoMongoSchema, stored)).toEqual([]);
  });

  it("requires the creation date", () => {
    const { createdAt: _date, ...rest } = stored;

    expect(validate(VisualisationDtoMongoSchema, rest)).toContain("createdAt");
  });

  it("parses a stored garden with the shared schema", () => {
    expect(parseVisualisationDto(stored)._id).toBe("v1");
    expect(() => parseVisualisationDto({ _id: "v1" })).toThrow();
  });
});
