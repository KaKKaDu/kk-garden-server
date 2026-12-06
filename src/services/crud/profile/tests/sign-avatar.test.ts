import { describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { AvatarStorageService } from "@/services/avatar/avatar-storage/avatar-storage.service.ts";
import { signAvatar } from "@/utils/sign-avatar.ts";

const signed = {
  url: "https://storage.example.com/avatar.webp",
  expiresAt: "2026-12-06T12:00:00.000Z",
};

const storage = (result: SuccessDataAny) => {
  const signRead = jest.fn<(objectKey: string) => Promise<SuccessDataAny>>(
    async () => result,
  );
  return {
    signRead,
    service: { signRead } as unknown as AvatarStorageService,
  };
};

describe("signAvatar", () => {
  it("returns null without asking storage when there is no avatar", async () => {
    const { signRead, service } = storage({ success: true, data: signed });

    await expect(signAvatar(service, null)).resolves.toBeNull();
    expect(signRead).not.toHaveBeenCalled();
  });

  it("returns the signed URL for an avatar", async () => {
    const { signRead, service } = storage({ success: true, data: signed });

    await expect(signAvatar(service, "avatars/user-1.webp")).resolves.toEqual(
      signed,
    );
    expect(signRead).toHaveBeenCalledWith("avatars/user-1.webp");
  });

  it("throws the storage error when signing fails", async () => {
    const { service } = storage({
      success: false,
      errors: [new AppError({ status: 502, message: "storage down" })],
    });

    await expect(signAvatar(service, "key")).rejects.toMatchObject({
      status: 502,
      message: "storage down",
    });
  });

  it("throws the fallback message when signing returns no data", async () => {
    const { service } = storage({ success: true });

    await expect(signAvatar(service, "key")).rejects.toThrow(
      "Avatar delivery could not be signed",
    );
  });
});
