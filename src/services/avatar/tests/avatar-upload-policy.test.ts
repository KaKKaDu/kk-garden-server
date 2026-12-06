import { describe, expect, it } from "@jest/globals";
import { avatarUploadPolicy } from "../avatar-upload/policy.ts";

describe("avatarUploadPolicy", () => {
  it("allows 3 finalize attempts", () => {
    expect(avatarUploadPolicy.get("finalize-max-attempts")).toBe(3);
  });

  it("leases a finalize claim for 5 minutes", () => {
    expect(avatarUploadPolicy.get("finalize-claim-lease-ms")).toBe(300_000);
  });

  it("waits between 15 and 60 seconds before a retry", () => {
    expect(avatarUploadPolicy.get("finalize-retry-base-ms")).toBe(15_000);
    expect(avatarUploadPolicy.get("finalize-retry-max-ms")).toBe(60_000);
  });
});
