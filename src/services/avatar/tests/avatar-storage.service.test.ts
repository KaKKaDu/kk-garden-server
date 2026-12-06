import { describe, expect, it, jest } from "@jest/globals";
import type { AvatarStorageRepository } from "../avatar-storage/avatar-storage.repository.ts";
import { AvatarStorageService } from "../avatar-storage/avatar-storage.service.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const createService = () => {
  const repository = {
    issueUpload: jest.fn<Fn>(async () => ({ success: true, data: "upload" })),
    signRead: jest.fn<Fn>(async () => ({ success: true, data: "read" })),
    readStaging: jest.fn<Fn>(async () => ({ success: true, data: "bytes" })),
    putFinal: jest.fn<Fn>(async () => ({ success: true, data: "put" })),
    deleteObject: jest.fn<Fn>(async () => ({ success: true, data: "gone" })),
  };
  return {
    repository,
    service: new AvatarStorageService(
      repository as unknown as AvatarStorageRepository,
    ),
  };
};

describe("AvatarStorageService", () => {
  it("passes upload requests to the repository", async () => {
    const { service, repository } = createService();

    const result = await service.issueUpload("image/png", "key", 1000);

    expect(repository.issueUpload).toHaveBeenCalledWith(
      "image/png",
      "key",
      1000,
    );
    expect(result).toEqual({ success: true, data: "upload" });
  });

  it("passes read signing to the repository", async () => {
    const { service, repository } = createService();

    await service.signRead("avatars/final/a.webp");

    expect(repository.signRead).toHaveBeenCalledWith("avatars/final/a.webp");
  });

  it("passes the abort signal for staging reads and final writes", async () => {
    const { service, repository } = createService();
    const signal = new AbortController().signal;
    const bytes = Buffer.from("image");

    await service.readStaging("staging-key", signal);
    await service.putFinal(bytes, "final-key", signal);

    expect(repository.readStaging).toHaveBeenCalledWith("staging-key", signal);
    expect(repository.putFinal).toHaveBeenCalledWith(
      bytes,
      "final-key",
      signal,
    );
  });

  it("passes deletions to the repository", async () => {
    const { service, repository } = createService();

    const result = await service.deleteObject("key");

    expect(repository.deleteObject).toHaveBeenCalledWith("key");
    expect(result).toEqual({ success: true, data: "gone" });
  });
});
