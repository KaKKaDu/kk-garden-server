import { describe, expect, it } from "@jest/globals";
import { getMongoService } from "../index.ts";
import { MongoService } from "../mongo.service.ts";

describe("getMongoService", () => {
  it("returns a MongoService", () => {
    expect(getMongoService()).toBeInstanceOf(MongoService);
  });

  it("returns the same instance every time", () => {
    expect(getMongoService()).toBe(getMongoService());
  });
});
