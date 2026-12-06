import { describe, expect, it } from "@jest/globals";
import { getAvatarCleanupService } from "../avatar-cleanup/index.ts";
import { AvatarCleanupService } from "../avatar-cleanup/avatar-cleanup.service.ts";

describe("getAvatarCleanupService", () => {
  it("returns an AvatarCleanupService", () => {
    expect(getAvatarCleanupService()).toBeInstanceOf(AvatarCleanupService);
  });

  it("returns the same instance every time", () => {
    expect(getAvatarCleanupService()).toBe(getAvatarCleanupService());
  });
});
