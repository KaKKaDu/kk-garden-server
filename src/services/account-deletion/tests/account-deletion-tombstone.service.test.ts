import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { AccountDeletionTombstoneService } from "../tombstone/account-deletion-tombstone.service.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ok = (data: object) => ({ success: true, data });
const fail = (status: number, message: string) => ({
  success: false,
  errors: [new AppError({ status, message })],
});
const transactional = () => {
  const fn = jest.fn<AnyFn>();
  return Object.assign(fn, { direct: fn });
};

const createService = () => {
  const repository = {
    initialize: jest.fn<AnyFn>(async () => ok({ ready: true })),
    isDeleted: transactional(),
    fenceMutation: transactional(),
    create: transactional(),
  };
  return {
    service: new AccountDeletionTombstoneService(repository as never),
    repository,
  };
};

describe("AccountDeletionTombstoneService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes initialize to the repository", async () => {
    const { service, repository } = createService();

    expect(await service.initialize()).toEqual(ok({ ready: true }));
    expect(repository.initialize).toHaveBeenCalled();
  });

  it("tells whether an account was deleted", async () => {
    const { service, repository } = createService();
    repository.isDeleted.mockResolvedValueOnce(ok({ deleted: true }));
    repository.isDeleted.mockResolvedValueOnce(ok({ deleted: false }));

    expect(await service.isDeleted("user-1")).toBe(true);
    expect(await service.isDeleted("user-2")).toBe(false);
    expect(repository.isDeleted).toHaveBeenCalledWith("user-1");
  });

  it("throws 403 or the given 404 for a deleted account", async () => {
    const { service, repository } = createService();
    repository.isDeleted.mockResolvedValue(ok({ deleted: true }));

    await expect(service.assertNotDeleted("user-1")).rejects.toMatchObject({
      status: 403,
      message: "Deleted accounts cannot access application routes",
    });
    await expect(
      service.assertNotDeletedAsNotFound("user-1", "Garden not found"),
    ).rejects.toMatchObject({ status: 404, message: "Garden not found" });
  });

  it("lets an active account through", async () => {
    const { service, repository } = createService();
    repository.isDeleted.mockResolvedValue(ok({ deleted: false }));

    await expect(service.assertNotDeleted("user-1")).resolves.toBeUndefined();
    await expect(
      service.assertNotDeletedAsNotFound("user-1", "Garden not found"),
    ).resolves.toBeUndefined();
  });

  it("passes a lookup failure on with its status", async () => {
    const { service, repository } = createService();
    repository.isDeleted.mockResolvedValue(fail(503, "Mongo is down"));

    await expect(service.isDeleted("user-1")).rejects.toMatchObject({
      status: 503,
      message: "Mongo is down",
    });
  });

  it("allows a mutation only when the fence says so", async () => {
    const { service, repository } = createService();
    const session = { id: "session" } as never;
    repository.fenceMutation.mockResolvedValueOnce(ok({ allowed: true }));
    repository.fenceMutation.mockResolvedValueOnce(ok({ allowed: false }));

    await expect(
      service.assertMutationAllowed("user-1", session),
    ).resolves.toBeUndefined();
    await expect(
      service.assertMutationAllowed("user-1", session),
    ).rejects.toMatchObject({
      status: 403,
      message: "Deleted accounts cannot modify account data",
    });
    expect(repository.fenceMutation).toHaveBeenCalledWith("user-1", session);
  });

  it("creates a tombstone and refuses an empty user id", async () => {
    const { service, repository } = createService();
    const session = { id: "session" } as never;
    const deletedAt = new Date("2026-12-07T10:00:00Z");
    repository.create.mockResolvedValue(ok({ userId: "user-1", deletedAt }));

    await service.create("user-1", deletedAt, session);
    await expect(service.create("", deletedAt, session)).rejects.toThrow();

    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(repository.create).toHaveBeenCalledWith(
      { userId: "user-1", deletedAt },
      session,
    );
  });

  it("throws when the tombstone could not be saved", async () => {
    const { service, repository } = createService();
    repository.create.mockResolvedValue({ success: false, errors: [] });

    await expect(
      service.create("user-1", new Date(), null),
    ).rejects.toMatchObject({
      status: 503,
      message: "Account deletion tombstone could not be saved",
    });
  });
});
