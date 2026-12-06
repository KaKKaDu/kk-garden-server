import { describe, expect, it } from "@jest/globals";
import { GridDrawerElementWithIdMongoSchema } from "../../../schemas/models/grid-drawer-element.mongo.schema.ts";
import { build, tile, validate } from "./mongo-test-helpers.ts";

describe("GridDrawerElementWithIdMongoSchema", () => {
  it("accepts a tile", () => {
    expect(validate(GridDrawerElementWithIdMongoSchema, tile)).toEqual([]);
  });

  it("requires the id and the index", () => {
    const { id: _id, index: _index, ...rest } = tile;

    expect(validate(GridDrawerElementWithIdMongoSchema, rest).sort()).toEqual([
      "id",
      "index",
    ]);
  });

  it("refuses unknown fields", () => {
    expect(() =>
      build(GridDrawerElementWithIdMongoSchema, { ...tile, colour: "red" }),
    ).toThrow();
  });
});
