import { describe, expect, it } from "@jest/globals";
import { SpriteDataDtoMongoSchema } from "../../../schemas/models/sprite-data-dto.mongo.schema.ts";
import { sprite, validate } from "./mongo-test-helpers.ts";

describe("SpriteDataDtoMongoSchema", () => {
  it("accepts a placed sprite with an optional offset", () => {
    expect(validate(SpriteDataDtoMongoSchema, sprite)).toEqual([]);
    expect(
      validate(SpriteDataDtoMongoSchema, {
        ...sprite,
        coordinates: { x: 1, y: 2 },
      }),
    ).toEqual([]);
  });

  it("requires the cell", () => {
    expect(
      validate(SpriteDataDtoMongoSchema, { sprite: sprite.sprite }),
    ).toContain("cell");
  });
});
