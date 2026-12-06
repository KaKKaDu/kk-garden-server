import { describe, expect, it } from "@jest/globals";
import { AnimatedSpriteDtoMongoSchema } from "../../../schemas/models/animated-sprite-dto.mongo.schema.ts";
import { sprite, validate } from "./mongo-test-helpers.ts";

describe("AnimatedSpriteDtoMongoSchema", () => {
  it("accepts a sprite", () => {
    expect(validate(AnimatedSpriteDtoMongoSchema, sprite.sprite)).toEqual([]);
  });

  it("requires the frames reference and the speed", () => {
    expect(
      validate(AnimatedSpriteDtoMongoSchema, {
        key: "k",
        animation: [],
      }).sort(),
    ).toEqual(["fps", "framesReference"]);
  });
});
