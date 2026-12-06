import { describe, expect, it } from "@jest/globals";
import { getAvatarStorageService } from "../avatar-storage/index.ts";
import { AvatarStorageService } from "../avatar-storage/avatar-storage.service.ts";

describe("getAvatarStorageService", () => {
  it("returns an AvatarStorageService", () => {
    expect(getAvatarStorageService()).toBeInstanceOf(AvatarStorageService);
  });

  it("returns the same instance every time", () => {
    expect(getAvatarStorageService()).toBe(getAvatarStorageService());
  });
});
