import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { AvatarUploadService } from "../avatar-upload/avatar-upload.service.ts";
import { completedUpload, finalKey, pendingUpload } from "./upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};
const ok = (data: unknown) => ({ success: true, data });
const signed = {
  url: "https://storage.example.com/signed",
  expiresAt: "2026-12-06T12:00:00.000Z",
};

const createService = () => {
  const userGetById = jest.fn<Fn>(async () => ok({ status: "active" }));
  const profileGetById = jest.fn<Fn>(async () =>
    ok({ profile: { displayName: "Rose", avatarObjectKey: finalKey } }),
  );
  const uploadGetById = jest.fn<Fn>();
  const repository = {
    consumeIssueLimit: jest.fn<Fn>(async () => ok({ consumed: true })),
    create: jest.fn<Fn>(async (upload) => ok(upload)),
    getById: Object.assign(uploadGetById, { direct: uploadGetById }),
    claimPending: jest.fn<Fn>(),
    transition: jest.fn<Fn>(async () => ok({ updated: true })),
  };
  const storage = {
    issueUpload: jest.fn<Fn>(async () => ok(signed)),
    signRead: jest.fn<Fn>(async () => ok(signed)),
    readStaging: jest.fn<Fn>(),
  };
  const cleanup = { enqueue: jest.fn<Fn>(async () => ok({ queued: true })) };
  const mongo = {
    execute: async (callback: (db: unknown) => Promise<object>) => {
      try {
        return ok(await callback({ startSession: async () => session }));
      } catch (error: unknown) {
        return { success: false, errors: [error] };
      }
    },
  };
  const service = new AvatarUploadService(
    repository as never,
    storage as never,
    cleanup as never,
    { getById: Object.assign(userGetById, { direct: userGetById }) } as never,
    { getById: { direct: profileGetById } } as never,
    {} as never,
    mongo as never,
    { assertMutationAllowed: jest.fn(async () => undefined) } as never,
  );
  return { service, repository, storage, cleanup, userGetById, profileGetById };
};

describe("AvatarUploadService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("saves a pending upload, schedules staging cleanup and signs the upload", async () => {
    const { service, repository, cleanup } = createService();

    const result = await service.issue("user-1", {
      contentType: "image/png",
      byteSize: 2048,
    });

    const saved = repository.create.mock.calls[0][0] as { _id: string };
    expect(saved).toMatchObject({ ownerId: "user-1", state: "pending" });
    expect(cleanup.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({ kind: "staging" }),
      }),
    );
    expect(result.data).toEqual({
      uploadId: saved._id,
      uploadUrl: signed.url,
      expiresAt: signed.expiresAt,
    });
  });

  it("refuses an upload from an inactive account", async () => {
    const { service, repository, userGetById } = createService();
    userGetById.mockResolvedValue(ok({ status: "suspended" }));

    const result = await service.issue("user-1", {
      contentType: "image/png",
      byteSize: 2048,
    });

    expect(result.success ? null : result.errors[0].status).toBe(403);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("passes the upload rate limit on", async () => {
    const { service, repository } = createService();
    repository.consumeIssueLimit.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 429, message: "Limit reached" })],
    });

    const result = await service.issue("user-1", {
      contentType: "image/png",
      byteSize: 2048,
    });

    expect(result.success ? null : result.errors[0].status).toBe(429);
  });

  it("answers 404 for an unknown upload", async () => {
    const { service, repository } = createService();
    repository.getById.mockResolvedValue(ok({ upload: null }));

    const result = await service.finalize("user-1", { uploadId: "upload-9" });

    expect(result.success ? null : result.errors[0].status).toBe(404);
  });

  it("answers 410 for an expired upload", async () => {
    const { service, repository } = createService();
    repository.getById.mockResolvedValue(
      ok({ upload: { ...pendingUpload(), state: "expired" } }),
    );

    const result = await service.finalize("user-1", { uploadId: "upload-1" });

    expect(result.success ? null : result.errors[0].status).toBe(410);
  });

  it("returns the current avatar again for a completed upload", async () => {
    const { service, repository, storage } = createService();
    repository.getById.mockResolvedValue(ok({ upload: completedUpload() }));

    const result = await service.finalize("user-1", { uploadId: "upload-1" });

    expect(storage.signRead).toHaveBeenCalledWith(finalKey);
    expect(result.data).toEqual({ avatar: signed });
  });

  it("needs a display name before finalizing", async () => {
    const { service, repository, profileGetById } = createService();
    repository.getById.mockResolvedValue(ok({ upload: pendingUpload() }));
    profileGetById.mockResolvedValue(ok({ profile: null }));

    const result = await service.finalize("user-1", { uploadId: "upload-1" });

    expect(result.success ? null : result.errors[0].status).toBe(409);
    expect(repository.claimPending).not.toHaveBeenCalled();
  });

  it("rejects the upload when the stored size differs from the declared one", async () => {
    const { service, repository, storage } = createService();
    const claimed = {
      ...pendingUpload(),
      state: "processing",
      attempts: 1,
      candidateObjectKey: finalKey,
      claim: {
        token: "claim-1",
        claimedAt: new Date(),
        leaseExpiresAt: new Date(Date.now() + 60_000),
      },
    };
    repository.getById.mockResolvedValue(ok({ upload: pendingUpload() }));
    repository.claimPending.mockResolvedValue(ok({ upload: claimed }));
    storage.readStaging.mockResolvedValue(ok(Buffer.from("too long")));

    const result = await service.finalize("user-1", { uploadId: "upload-1" });

    expect(result.success ? null : result.errors[0].status).toBe(400);
    expect(repository.transition.mock.calls[0][4]).toEqual({
      state: "rejected",
      reason: "metadata-mismatch",
    });
  });
});
