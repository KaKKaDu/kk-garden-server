import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { GardenSharingTransactionService } from "@/services/transactions/garden-sharing/garden-sharing-transaction.service.ts";
import { fail, grant, ok, request } from "./sharing-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};
const createService = () => {
  const repository = {
    findGrantByPair: jest.fn<AnyFn>(async () => ok({ grant: null })),
    createRequest: jest.fn<AnyFn>(async (value) => ok(value)),
    getRequestById: jest.fn<AnyFn>(async () => ok(request)),
    createGrant: jest.fn<AnyFn>(async (value) => ok(value)),
    deleteRequest: jest.fn<AnyFn>(async () => ok({ deleted: true })),
    deleteGrantByOwner: jest.fn<AnyFn>(async () => ok({ deleted: true })),
  };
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
  const users = {
    getById: jest.fn<AnyFn>(async () => ok({ status: "active" })),
  };
  const tombstones = {
    assertMutationAllowed: jest.fn<AnyFn>(async () => undefined),
  };
  const service = new GardenSharingTransactionService(
    repository as never,
    mongo as never,
    users as never,
    tombstones as never,
  );
  return { service, repository, users, tombstones };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("GardenSharingTransactionService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("creates a request between two active accounts", async () => {
    const { service, repository } = createService();

    const result = await service.createRequest("user-2", "user-1");

    expect(repository.createRequest.mock.calls[0]).toEqual([
      expect.objectContaining({
        _id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        requesterId: "user-2",
        ownerId: "user-1",
        createdAt: expect.any(Date),
      }),
      session,
    ]);
    expect(result.success).toBe(true);
  });

  it("refuses requests to your own garden (400) or with access already (409)", async () => {
    const self = createService();
    const granted = createService();
    granted.repository.findGrantByPair.mockResolvedValue(ok({ grant }));

    expect(
      errorOf(await self.service.createRequest("user-1", "user-1")),
    ).toMatchObject({
      status: 400,
    });
    expect(
      errorOf(await granted.service.createRequest("user-2", "user-1")),
    ).toMatchObject({ status: 409 });
    expect(self.repository.createRequest).not.toHaveBeenCalled();
  });

  it("answers 403 for an inactive requester and 404 for an inactive owner", async () => {
    const requester = createService();
    requester.users.getById.mockResolvedValueOnce(ok({ status: "suspended" }));
    const owner = createService();
    owner.users.getById
      .mockResolvedValueOnce(ok({ status: "active" }))
      .mockResolvedValueOnce(ok({ status: "suspended" }));

    expect(
      errorOf(await requester.service.createRequest("user-2", "user-1")),
    ).toMatchObject({ status: 403 });
    expect(
      errorOf(await owner.service.createRequest("user-2", "user-1")),
    ).toMatchObject({ status: 404, message: "Garden not found" });
  });

  it("stops when an account is being deleted", async () => {
    const { service, tombstones, repository } = createService();
    tombstones.assertMutationAllowed.mockRejectedValue(
      new AppError({ status: 409, message: "Account is being deleted" }),
    );

    const result = await service.revokeGrant("user-1", "grant-1");

    expect(errorOf(result)).toMatchObject({ status: 409 });
    expect(repository.deleteGrantByOwner).not.toHaveBeenCalled();
  });

  it("accepts a request: grants access to the requester and removes the request", async () => {
    const { service, repository } = createService();

    const result = await service.acceptRequest("user-1", "request-1");

    expect(repository.createGrant.mock.calls[0][0]).toMatchObject({
      viewerId: "user-2",
      ownerId: "user-1",
    });
    expect(repository.deleteRequest).toHaveBeenCalledWith(
      "request-1",
      "user-1",
      "ownerId",
      session,
    );
    expect(result.data).toMatchObject({ viewerId: "user-2" });
  });

  it("hides a request addressed to someone else (404)", async () => {
    const { service, repository } = createService();

    const result = await service.acceptRequest("user-9", "request-1");

    expect(errorOf(result)).toMatchObject({
      status: 404,
      message: "Sharing request not found",
    });
    expect(repository.createGrant).not.toHaveBeenCalled();
  });

  it("declines as owner and cancels as requester", async () => {
    const { service, repository } = createService();

    const declined = await service.declineRequest("user-1", "request-1");
    await service.cancelRequest("user-2", "request-1");

    expect(declined.data).toEqual({ success: true });
    expect(repository.deleteRequest.mock.calls).toEqual([
      ["request-1", "user-1", "ownerId", session],
      ["request-1", "user-2", "requesterId", session],
    ]);
  });

  it("revokes a grant, and passes a missing grant on", async () => {
    const { service, repository } = createService();

    const revoked = await service.revokeGrant("user-1", "grant-1");
    repository.deleteGrantByOwner.mockResolvedValue(
      fail(new AppError({ status: 404, message: "Garden access not found" })),
    );
    const missing = await service.revokeGrant("user-1", "grant-9");

    expect(revoked.data).toEqual({ success: true });
    expect(errorOf(missing)).toMatchObject({ status: 404 });
  });
});
