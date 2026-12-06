import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { ProfileService } from "../profile.service.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;

const activeUser = { success: true, data: { status: "active" } };
const profile = {
  _id: "user-1",
  displayName: "Rose Gardener",
  accentHex: "#aabbcc",
  avatarObjectKey: "avatars/a.webp",
  lookupCode: "ABCDEFGHJKMNPQRS",
};
const signed = {
  url: "https://storage.example.com/a.webp",
  expiresAt: "2026-12-06T12:00:00.000Z",
};
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};

const transactional = (fn: jest.Mock<AnyFn>) =>
  Object.assign(fn, { direct: (...args: unknown[]) => fn(...args) });

const createService = () => {
  const users = { getById: transactional(jest.fn<AnyFn>()) };
  const repository = {
    getById: jest.fn<AnyFn>(),
    updateFields: jest.fn<AnyFn>(),
    setAvatarObjectKeyIfCurrent: jest.fn<AnyFn>(),
    clearAvatarObjectKeyIfCurrent: jest.fn<AnyFn>(),
  };
  const uploads = { complete: jest.fn<AnyFn>() };
  const mongo = {
    execute: async (callback: (db: unknown) => Promise<object>) => {
      try {
        return {
          success: true,
          data: await callback({ startSession: async () => session }),
        };
      } catch (error: unknown) {
        return { success: false, errors: [error] };
      }
    },
  };
  const storage = {
    signRead: jest.fn<AnyFn>(async () => ({ success: true, data: signed })),
  };
  const cleanup = {
    enqueue: jest.fn<AnyFn>(async () => ({ success: true, data: {} })),
  };
  const tombstones = {
    assertMutationAllowed: jest.fn(async () => undefined),
    assertNotDeletedAsNotFound: jest.fn(async () => undefined),
  };
  const lookup = {
    ensureOwnerProfile: jest.fn<AnyFn>(),
  };
  users.getById.mockResolvedValue(activeUser);
  const service = new ProfileService(
    repository as never,
    users as never,
    uploads as never,
    mongo as never,
    storage as never,
    cleanup as never,
    tombstones as never,
    lookup as never,
  );
  return { service, users, repository, uploads, storage, cleanup, lookup };
};

describe("ProfileService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("returns an unconfigured profile with the default accent", async () => {
    const { service, repository, lookup } = createService();
    repository.getById.mockResolvedValue({
      success: true,
      data: { profile: null },
    });
    lookup.ensureOwnerProfile.mockResolvedValue({
      success: true,
      data: { profile: null },
    });

    const result = await service.getProfile("user-1");

    expect(result.data).toMatchObject({
      configured: false,
      avatar: null,
      lookupCode: null,
    });
    expect(result.data).not.toHaveProperty("accent.customHex");
  });

  it("returns a configured profile with its accent, avatar and code", async () => {
    const { service, repository, lookup, storage } = createService();
    repository.getById.mockResolvedValue({ success: true, data: { profile } });
    lookup.ensureOwnerProfile.mockResolvedValue({
      success: true,
      data: { profile },
    });

    const result = await service.getProfile("user-1");

    expect(storage.signRead).toHaveBeenCalledWith("avatars/a.webp");
    expect(result.data).toMatchObject({
      configured: true,
      displayName: "Rose Gardener",
      accent: { customHex: "#aabbcc" },
      avatar: signed,
      lookupCode: "ABCDEFGHJKMNPQRS",
    });
  });

  it("refuses a deleted account with 403", async () => {
    const { service, users } = createService();
    users.getById.mockResolvedValue({
      success: true,
      data: { status: "deleted" },
    });

    const result = await service.getProfile("user-1");

    expect(result.success ? null : result.errors[0].status).toBe(403);
  });

  it("hides the garden profile of an inactive owner as 404", async () => {
    const { service, users } = createService();
    users.getById.mockResolvedValue({
      success: true,
      data: { status: "suspended" },
    });

    const result = await service.getGardenViewProfile("user-1");

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 404,
      message: "Garden not found",
    });
  });

  it("updates the fields in a transaction and returns the new profile", async () => {
    const { service, repository, lookup } = createService();
    repository.updateFields.mockResolvedValue({
      success: true,
      data: { profile },
    });
    repository.getById.mockResolvedValue({ success: true, data: { profile } });
    lookup.ensureOwnerProfile.mockResolvedValue({
      success: true,
      data: { profile },
    });

    const result = await service.updateProfile("user-1", {
      displayName: "Rose Gardener",
    });

    expect(repository.updateFields).toHaveBeenCalledWith(
      "user-1",
      { displayName: "Rose Gardener" },
      session,
    );
    expect(result.data).toMatchObject({ configured: true });
  });

  it("needs a display name to create a profile", async () => {
    const { service, repository } = createService();
    repository.updateFields.mockResolvedValue({
      success: true,
      data: { profile: null },
    });

    const result = await service.updateProfile("user-1", { bio: "Hi" });

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 400,
      message: "A display name is required to create a profile",
    });
  });

  it("schedules cleanup and clears the avatar on removal", async () => {
    const { service, repository, cleanup } = createService();
    repository.getById.mockResolvedValue({ success: true, data: { profile } });
    repository.clearAvatarObjectKeyIfCurrent.mockResolvedValue({
      success: true,
      data: { previousProfile: profile, displacedAvatarObjectKey: "x" },
    });

    const result = await service.removeAvatar("user-1");

    expect(cleanup.enqueue).toHaveBeenCalledWith({
      ownerId: "user-1",
      target: { kind: "displaced-avatar", objectKey: "avatars/a.webp" },
    });
    expect(repository.clearAvatarObjectKeyIfCurrent).toHaveBeenCalledWith(
      "user-1",
      "avatars/a.webp",
      session,
    );
    expect(result).toEqual({ success: true, data: { success: true } });
  });

  it("refuses to finalize an avatar when the current one changed", async () => {
    const { service, repository, uploads } = createService();
    repository.getById.mockResolvedValue({ success: true, data: { profile } });

    const result = await service.finalizeAvatar({
      ownerId: "user-1",
      uploadId: "upload-1",
      claimToken: "claim",
      candidateObjectKey: "avatars/b.webp",
      expectedAvatarObjectKey: "avatars/other.webp",
      width: 256,
      height: 256,
    });

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 409,
      message: "The profile avatar changed; retry finalization",
    });
    expect(uploads.complete).not.toHaveBeenCalled();
  });
});
