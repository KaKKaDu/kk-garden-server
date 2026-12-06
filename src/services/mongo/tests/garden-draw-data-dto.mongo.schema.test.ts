import { describe, expect, it } from "@jest/globals";
import { GardenDrawDataDtoMongoSchema } from "../../../schemas/models/garden-draw-data-dto.mongo.schema.ts";
import { gardenData, validate } from "./mongo-test-helpers.ts";

describe("GardenDrawDataDtoMongoSchema", () => {
  it("accepts a garden", () => {
    expect(validate(GardenDrawDataDtoMongoSchema, gardenData)).toEqual([]);
  });

  it("checks the elements inside", () => {
    const broken = {
      ...gardenData,
      staticData: {
        tiles: [{ ...gardenData.staticData.tiles[0], spritesheetPath: "x" }],
        stones: [],
      },
    };

    expect(validate(GardenDrawDataDtoMongoSchema, broken)).toContain(
      "staticData.tiles.0.spritesheetPath",
    );
  });

  it("requires both parts", () => {
    expect(
      validate(GardenDrawDataDtoMongoSchema, {
        staticData: gardenData.staticData,
      }),
    ).toContain("animatedData");
  });
});
