import { describe, expect, it } from "@jest/globals";
import {
  CellMongoSchema,
  CoordinatesMongoSchema,
  SizeMeasuresMongoSchema,
} from "../../../schemas/models/common.mongo.schema.ts";
import { build, validate } from "./mongo-test-helpers.ts";

describe("common Mongo schemas", () => {
  it("accept coordinates, sizes and cells", () => {
    expect(validate(CoordinatesMongoSchema, { x: 1, y: 2 })).toEqual([]);
    expect(validate(SizeMeasuresMongoSchema, { width: 3, height: 4 })).toEqual(
      [],
    );
    expect(validate(CellMongoSchema, { row: 5, column: 6 })).toEqual([]);
  });

  it("report each missing field", () => {
    expect(validate(CellMongoSchema, { row: 1 })).toEqual(["column"]);
  });

  it("refuse unknown fields", () => {
    expect(() => build(CoordinatesMongoSchema, { x: 1, y: 2, z: 3 })).toThrow();
  });
});
