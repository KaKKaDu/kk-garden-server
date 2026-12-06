import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AvatarCleanupRepository } from "../avatar-cleanup/avatar-cleanup.repository.ts";
import {
  createMongoService,
  finalKey,
  pendingUpload,
  stagingKey,
} from "./upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const findOne = jest.fn<Fn>();
const collection = jest.fn<(name: string) => object>(() => ({ findOne }));
const createRepository = () =>
  new AvatarCleanupRepository(
    createMongoService({ connection: { db: { collection } } }),
  );

describe("AvatarCleanupRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("finds whether a profile still uses an old avatar", async () => {
    findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: "user-1" });

    const result = await createRepository().getContext({
      ownerId: "user-1",
      target: { kind: "displaced-avatar", objectKey: finalKey },
    });

    expect(findOne.mock.calls[0][0]).toEqual({
      state: "processing",
      candidateObjectKey: finalKey,
    });
    expect(findOne.mock.calls[1][0]).toEqual({ avatarObjectKey: finalKey });
    expect(result.data).toEqual({ referenced: true, upload: null });
  });

  it("reads the upload of a staging target and never checks profiles", async () => {
    findOne.mockResolvedValueOnce(pendingUpload());

    const result = await createRepository().getContext({
      ownerId: "user-1",
      target: { kind: "staging", objectKey: stagingKey, uploadId: "upload-1" },
    });

    expect(findOne).toHaveBeenCalledTimes(1);
    expect(findOne.mock.calls[0][0]).toEqual({
      _id: "upload-1",
      ownerId: "user-1",
    });
    expect(result.data?.referenced).toBe(false);
    expect(result.data?.upload?.state).toBe("pending");
  });

  it("refuses to queue a job before it has started", async () => {
    const result = await createRepository().enqueue({
      ownerId: "user-1",
      target: { kind: "displaced-avatar", objectKey: finalKey },
    });

    expect(result.success ? null : result.errors[0].message).toBe(
      "Avatar cleanup has not started",
    );
  });

  it("refuses to start while old-format jobs are still stored", async () => {
    findOne.mockResolvedValueOnce({ _id: "legacy-job" });

    const result = await createRepository().start(async () => undefined);

    expect(collection).toHaveBeenCalledWith("avatar_cleanup_jobs");
    expect(result.success ? null : result.errors[0].message).toBe(
      "Legacy avatar cleanup jobs require migration before starting Agenda",
    );
  });

  it("stops cleanly when it was never started", async () => {
    await expect(createRepository().stop()).resolves.toEqual({
      success: true,
      data: { stopped: true },
    });
  });
});
