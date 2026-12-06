import { describe, expect, it } from "@jest/globals";
import { parseUser } from "../../../schemas/models/user.mongo.schema.ts";

const user = {
  _id: "u1",
  email: "reader@example.com",
  authId: "a1",
  role: "user",
  status: "active",
};

describe("parseUser", () => {
  it("parses a valid user", () => {
    expect(parseUser(user)).toEqual(user);
  });

  it("rejects an invalid status", () => {
    expect(() => parseUser({ ...user, status: "banned" })).toThrow();
  });
});
