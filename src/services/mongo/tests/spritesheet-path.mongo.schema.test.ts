import { describe, expect, it } from "@jest/globals";
import { Schema } from "mongoose";
import { SpritesheetPathMongoField } from "../../../schemas/models/spritesheet-path.mongo.schema.ts";
import { validate } from "./mongo-test-helpers.ts";

const schema: Schema = new Schema({ path: SpritesheetPathMongoField } as Record<
  string,
  unknown
>);

describe("SpritesheetPathMongoField", () => {
  it("accepts every spritesheet key", () => {
    [
      "animation-spritesheet",
      "decorations-spritesheet",
      "stones-spritesheet",
      "tiles-spritesheet",
    ].forEach((path: string) => {
      expect(validate(schema, { path })).toEqual([]);
    });
  });

  it("rejects an unknown key and a missing value", () => {
    expect(validate(schema, { path: "trees-spritesheet" })).toEqual(["path"]);
    expect(validate(schema, {})).toEqual(["path"]);
  });
});
