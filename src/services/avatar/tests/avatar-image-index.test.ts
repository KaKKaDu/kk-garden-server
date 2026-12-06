import { describe, expect, it } from "@jest/globals";
import { getAvatarImageService } from "../avatar-image/index.ts";
import { AvatarImageService } from "../avatar-image/avatar-image.service.ts";

describe("getAvatarImageService", () => {
  it("returns an AvatarImageService", () => {
    expect(getAvatarImageService()).toBeInstanceOf(AvatarImageService);
  });

  it("returns the same instance every time", () => {
    expect(getAvatarImageService()).toBe(getAvatarImageService());
  });
});
