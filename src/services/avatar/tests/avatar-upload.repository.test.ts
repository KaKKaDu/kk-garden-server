import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { MongoServerError } from "mongodb";
import { AvatarUploadRepository } from "../avatar-upload/avatar-upload.repository.ts";
import {
  createMongoService,
  pendingUpload,
  processingUpload,
} from "./upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const updateMany = jest.fn<Fn>(async () => ({ modifiedCount: 0 }));
const insertOne = jest.fn<Fn>(async () => ({}));
const findOne = jest.fn<Fn>();
const updateOne = jest.fn<Fn>(async () => ({ modifiedCount: 1 }));
const collection = jest.fn<(name: string) => object>(() => ({
  updateMany,
  insertOne,
  findOne,
  updateOne,
}));
const repository = new AvatarUploadRepository(
  createMongoService({ connection: { db: { collection } } }),
);

describe("AvatarUploadRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("expires stale uploads of the owner before saving a new one", async () => {
    const upload = pendingUpload();

    const result = await repository.create(upload, null);

    expect(collection).toHaveBeenCalledWith("profile_avatar_upload_sessions");
    expect(updateMany).toHaveBeenCalledTimes(3);
    expect(insertOne).toHaveBeenCalledWith(upload, { session: undefined });
    expect(result).toEqual({ success: true, data: upload });
  });

  it("refuses a new upload that is not pending with no attempts", async () => {
    const result = await repository.create(
      pendingUpload({ attempts: 1 }),
      null,
    );

    expect(result.success ? null : result.errors[0].status).toBe(400);
    expect(insertOne).not.toHaveBeenCalled();
  });

  it("answers 429 when the owner already has an active upload", async () => {
    insertOne.mockRejectedValueOnce(
      new MongoServerError({
        message: "duplicate key",
        code: 11000,
        keyPattern: { ownerId: 1 },
      }),
    );

    const result = await repository.create(pendingUpload(), null);

    expect(result.success ? null : result.errors[0].status).toBe(429);
  });

  it("reads an upload of its owner, or null", async () => {
    findOne.mockResolvedValueOnce(pendingUpload()).mockResolvedValueOnce(null);

    const found = await repository.getById.direct("upload-1", "user-1");
    const missing = await repository.getById.direct("upload-2", "user-1");

    expect(findOne.mock.calls[0][0]).toEqual({
      _id: "upload-1",
      ownerId: "user-1",
    });
    expect(found.data?.upload?.state).toBe("pending");
    expect(missing.data).toEqual({ upload: null });
  });

  it("rejects exhausted uploads only after 3 attempts", async () => {
    const now = new Date();

    const result = await repository.transition(
      "upload-1",
      "user-1",
      "pending",
      null,
      { state: "rejected", reason: "attempts-exhausted" },
      now,
    );

    expect(updateOne.mock.calls[0][0]).toMatchObject({
      state: "pending",
      attempts: { $gte: 3 },
      expiresAt: { $gt: now },
    });
    expect(result.data).toEqual({ updated: true });
  });

  it("does not recover a claim whose lease is still running", async () => {
    findOne.mockResolvedValue(processingUpload(new Date(Date.now() + 60_000)));

    const result = await repository.recoverStaleProcessing(
      "upload-1",
      "user-1",
      "claim-1",
      new Date(),
    );

    expect(result.data).toEqual({ updated: false });
    expect(updateOne).not.toHaveBeenCalled();
  });

  it("returns an expired claim to pending with a lease-expired failure", async () => {
    findOne.mockResolvedValue(processingUpload(new Date(Date.now() - 1_000)));

    await repository.recoverStaleProcessing(
      "upload-1",
      "user-1",
      "claim-1",
      new Date(),
    );

    const [filter, update] = updateOne.mock.calls[0] as [object, object];
    expect(filter).toMatchObject({
      state: "processing",
      "claim.token": "claim-1",
    });
    expect(update).toMatchObject({
      $set: { state: "pending", lastFailure: { code: "lease-expired" } },
    });
  });

  it("refuses to count uploads before it is ready", async () => {
    const result = await repository.consumeIssueLimit("user-1");

    expect(result.success ? null : result.errors[0]).toMatchObject({
      status: 503,
      message: "Avatar uploads are not ready",
    });
  });
});
