import { describe, expect, it } from "@jest/globals";
import { getAvatarUploadService } from "../avatar-upload/index.ts";
import { AvatarUploadService } from "../avatar-upload/avatar-upload.service.ts";

describe("getAvatarUploadService", () => {
  it("returns an AvatarUploadService", () => {
    expect(getAvatarUploadService()).toBeInstanceOf(AvatarUploadService);
  });

  it("returns the same instance every time", () => {
    expect(getAvatarUploadService()).toBe(getAvatarUploadService());
  });
});
