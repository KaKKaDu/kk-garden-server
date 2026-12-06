import { describe, expect, it } from "@jest/globals";
import { ObjectId } from "mongodb";
import { toMongoUserId } from "@/utils/to-mongo-user-id.ts";

describe("toMongoUserId", () => {
  it("turns a valid 24-character hex id into an ObjectId", () => {
    const result = toMongoUserId("507f1f77bcf86cd799439011");

    expect(result).toBeInstanceOf(ObjectId);
    expect(String(result)).toBe("507f1f77bcf86cd799439011");
  });

  it("keeps a non-ObjectId string as it is", () => {
    expect(toMongoUserId("user-1")).toBe("user-1");
  });

  it("keeps an empty string as it is", () => {
    expect(toMongoUserId("")).toBe("");
  });

  it("keeps a too short hex string as it is", () => {
    expect(toMongoUserId("507f1f77")).toBe("507f1f77");
  });
});
