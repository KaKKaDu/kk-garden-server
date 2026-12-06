import { describe, expect, it } from "@jest/globals";
import { getProfileLookupService } from "@/services/crud/profile-lookup/index.ts";
import { ProfileLookupService } from "@/services/crud/profile-lookup/profile-lookup.service.ts";

describe("getProfileLookupService", () => {
  it("returns a ProfileLookupService", () => {
    expect(getProfileLookupService()).toBeInstanceOf(ProfileLookupService);
  });

  it("returns the same instance every time", () => {
    expect(getProfileLookupService()).toBe(getProfileLookupService());
  });
});
