import { describe, expect, it } from "@jest/globals";
import { SpritesheetSetDtoMongoSchema } from "../../../schemas/models/spritesheet-set-dto.mongo.schema.ts";
import { element, validate } from "./mongo-test-helpers.ts";

describe("SpritesheetSetDtoMongoSchema", () => {
  it("accepts a set with its elements", () => {
    expect(
      validate(SpritesheetSetDtoMongoSchema, {
        key: "stones-set",
        path: "stones-spritesheet",
        map: { a: element },
      }),
    ).toEqual([]);
  });

  it("checks each element in the map", () => {
    expect(
      validate(SpritesheetSetDtoMongoSchema, {
        key: "stones-set",
        path: "stones-spritesheet",
        map: { a: { x: 0, y: 0 } },
      }),
    ).toContain("map.a.width");
  });

  it("rejects an unknown spritesheet", () => {
    expect(
      validate(SpritesheetSetDtoMongoSchema, {
        key: "k",
        path: "other",
        map: {},
      }),
    ).toContain("path");
  });
});
