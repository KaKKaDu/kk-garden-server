import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AvatarCleanupService } from "../avatar-cleanup/avatar-cleanup.service.ts";
import { completedUpload, finalKey, stagingKey } from "./upload-fixtures.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;
type Handler = (job: unknown) => Promise<void>;

const ok = (data: unknown) => ({ success: true, data });

const createJob = (data: object) => ({
  attrs: { _id: "job-1", data },
  schedule: jest.fn(),
  save: jest.fn(async () => undefined),
  touch: jest.fn(async () => undefined),
});

const createService = () => {
  let handler: Handler = async () => undefined;
  const repository = {
    start: jest.fn(async (h: Handler) => {
      handler = h;
      return ok({ started: true });
    }),
    stop: jest.fn<Fn>(async () => ok({ stopped: true })),
    enqueue: jest.fn<Fn>(async () => ok({ queued: true })),
    getContext: jest.fn<Fn>(async () =>
      ok({ referenced: false, upload: null }),
    ),
    removeAccountUploadIfComplete: jest.fn<Fn>(async () =>
      ok({ removed: true }),
    ),
  };
  const storage = { deleteObject: jest.fn<Fn>(async () => ok({})) };
  const tombstones = { isDeleted: jest.fn<Fn>(async () => false) };
  const service = new AvatarCleanupService(
    repository as never,
    storage as never,
    {} as never,
    tombstones as never,
  );
  const run = async (job: object) => {
    await service.start();
    return handler(job);
  };
  return { service, repository, storage, tombstones, run };
};

const displaced = {
  ownerId: "user-1",
  target: { kind: "displaced-avatar", objectKey: finalKey },
};

describe("AvatarCleanupService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("passes start, stop and enqueue to the repository", async () => {
    const { service, repository } = createService();

    await service.start();
    await service.stop();
    await service.enqueue(displaced as never);

    expect(repository.start).toHaveBeenCalledWith(expect.any(Function));
    expect(repository.stop).toHaveBeenCalled();
    expect(repository.enqueue).toHaveBeenCalledWith(displaced);
  });

  it("refuses a job with invalid data", async () => {
    const { run } = createService();

    await expect(
      run(createJob({ ownerId: "", target: { kind: "unknown" } })),
    ).rejects.toThrow("invalid-avatar-cleanup-data");
  });

  it("deletes an old avatar that no profile uses any more", async () => {
    const { run, storage } = createService();
    const job = createJob(displaced);

    await run(job);

    expect(job.touch).toHaveBeenCalled();
    expect(storage.deleteObject).toHaveBeenCalledWith(finalKey);
  });

  it("checks again later while a profile still uses the avatar", async () => {
    const { run, repository, storage } = createService();
    repository.getContext.mockResolvedValue(
      ok({ referenced: true, upload: null }),
    );
    const job = createJob(displaced);

    await run(job);

    expect(job.schedule).toHaveBeenCalledWith(expect.any(Date));
    expect(job.save).toHaveBeenCalled();
    expect(storage.deleteObject).not.toHaveBeenCalled();
  });

  it("fails the job when storage cannot delete", async () => {
    const { run, storage } = createService();
    storage.deleteObject.mockResolvedValue({ success: false, errors: [] });

    await expect(run(createJob(displaced))).rejects.toThrow(
      "storage-unavailable",
    );
  });

  it("fails a staging job whose upload session is missing", async () => {
    const { run } = createService();

    await expect(
      run(
        createJob({
          ownerId: "user-1",
          target: {
            kind: "staging",
            objectKey: stagingKey,
            uploadId: "upload-1",
          },
        }),
      ),
    ).rejects.toThrow("upload-session-unavailable");
  });

  it("removes the finished upload record of a deleted account", async () => {
    const { run, repository, tombstones } = createService();
    const upload = {
      ...completedUpload(),
      updatedAt: new Date(Date.now() - 600_000),
    };
    repository.getContext.mockResolvedValue(ok({ referenced: false, upload }));
    tombstones.isDeleted.mockResolvedValue(true);

    await run(
      createJob({
        ownerId: "user-1",
        target: {
          kind: "candidate",
          objectKey: finalKey,
          uploadId: "upload-1",
        },
      }),
    );

    expect(repository.removeAccountUploadIfComplete).toHaveBeenCalledWith(
      "upload-1",
      "user-1",
      "job-1",
    );
  });
});
