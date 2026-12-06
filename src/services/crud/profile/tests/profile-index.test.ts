import { describe, expect, it } from "@jest/globals";
import { getProfileService } from "../index.ts";
import { ProfileService } from "../profile.service.ts";

describe("getProfileService", () => {
  it("returns a ProfileService", () => {
    expect(getProfileService()).toBeInstanceOf(ProfileService);
  });

  it("returns the same instance every time", () => {
    expect(getProfileService()).toBe(getProfileService());
  });
});
