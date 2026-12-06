import { describe, expect, it } from "@jest/globals";
import { SpritesheetElementMongoSchema } from "../../../schemas/models/spritesheet-element.mongo.schema.ts";
import { element, validate } from "./mongo-test-helpers.ts";

describe("SpritesheetElementMongoSchema", () => {
  it("accepts an element with or without a density", () => {
    expect(validate(SpritesheetElementMongoSchema, element)).toEqual([]);
    expect(
      validate(SpritesheetElementMongoSchema, { ...element, density: 5 }),
    ).toEqual([]);
  });

  it("requires the size", () => {
    expect(
      validate(SpritesheetElementMongoSchema, { x: 0, y: 0 }).sort(),
    ).toEqual(["height", "width"]);
  });
});
