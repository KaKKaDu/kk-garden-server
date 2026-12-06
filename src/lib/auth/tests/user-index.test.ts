import { describe, expect, it } from "@jest/globals";
import { getUserService } from "@/services/crud/user/index.ts";
import { UserService } from "@/services/crud/user/user.service.ts";

describe("getUserService", () => {
  it("returns a UserService", () => {
    expect(getUserService()).toBeInstanceOf(UserService);
  });

  it("returns the same instance every time", () => {
    expect(getUserService()).toBe(getUserService());
  });
});
