import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { AccountDeletionService } from "../account-deletion.service.ts";
import { createMongoService } from "../../avatar/tests/upload-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ok = (data: object) => ({ success: true, data });
const fail = (status: number, message: string) => ({
  success: false,
  errors: [new AppError({ status, message })],
});
const okFn = (data: object = { success: true }) =>
  jest.fn<AnyFn>(async () => ok(data));

const updatedAt = new Date("2026-12-01T10:00:00Z");
const user = { _id: "user-1", email: "rose@example.com", updatedAt };

const createService = (withTransactionResult?: "empty") => {
  const session = {
    withTransaction: jest.fn(async (callback: () => Promise<unknown>) =>
      withTransactionResult === "empty"
        ? (await callback(), undefined)
        : callback(),
    ),
    endSession: jest.fn(async () => undefined),
  };
  const deps = {
    repository: {
      getSnapshot: okFn({ user, profile: null, uploads: [] }),
      getUserForDeletion: okFn({ user }),
      getCascadeRecords: okFn({
        signatureIds: ["s-1"],
        visualisationIds: ["v-1"],
      }),
      deleteAuthRecordsAndUser: okFn({ deletedCount: 1 }),
    },
    tombstones: { create: jest.fn<AnyFn>(async () => undefined) },
    avatarCleanup: { enqueue: okFn({ queued: true }) },
    profileLookup: { invalidateLookupCode: okFn() },
    sharing: { deleteForAccount: okFn() },
    payments: { deleteOrUnlinkForAccount: okFn() },
    records: {
      ownerships: { deleteByUserId: okFn() },
      signatures: { deleteByIds: okFn() },
      visualisations: { deleteByIds: okFn() },
      pendingVisualisations: { deleteByOwnerId: okFn() },
      profiles: { deleteById: okFn() },
    },
  };
  const service = new AccountDeletionService(
    createMongoService({ startSession: async () => session }),
    deps.repository as never,
    deps.tombstones as never,
    deps.avatarCleanup as never,
    deps.profileLookup as never,
    deps.sharing as never,
    deps.payments as never,
    deps.records as never,
  );
  return { service, session, ...deps };
};
const errorOf = (result: { success: boolean; errors?: AppError[] }) =>
  result.success ? null : result.errors?.[0];

describe("AccountDeletionService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("deletes every record and leaves a tombstone", async () => {
    const deps = createService();

    const result = await deps.service.deleteAccount("user-1");

    expect(result).toEqual({ success: true, data: { deleted: true } });
    const session = deps.session;
    expect(deps.records.ownerships.deleteByUserId).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(deps.records.signatures.deleteByIds).toHaveBeenCalledWith(
      ["s-1"],
      session,
    );
    expect(deps.records.visualisations.deleteByIds).toHaveBeenCalledWith(
      ["v-1"],
      session,
    );
    expect(
      deps.records.pendingVisualisations.deleteByOwnerId,
    ).toHaveBeenCalledWith("user-1", session);
    expect(deps.payments.deleteOrUnlinkForAccount).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(deps.profileLookup.invalidateLookupCode).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(deps.sharing.deleteForAccount).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(deps.records.profiles.deleteById).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(deps.repository.deleteAuthRecordsAndUser).toHaveBeenCalledWith(
      "user-1",
      "rose@example.com",
      session,
    );
    expect(deps.tombstones.create).toHaveBeenCalledWith(
      "user-1",
      expect.any(Date),
      session,
    );
    expect(deps.session.endSession).toHaveBeenCalled();
  });

  it("stops before any change when the snapshot is missing or failed", async () => {
    const missing = createService();
    missing.repository.getSnapshot.mockResolvedValue(
      ok({ user: null, profile: null, uploads: [] }),
    );
    const failed = createService();
    failed.repository.getSnapshot.mockResolvedValue(fail(503, "Mongo is down"));

    expect(
      errorOf(await missing.service.deleteAccount("user-1")),
    ).toMatchObject({
      status: 404,
      message: "Account not found",
    });
    expect(errorOf(await failed.service.deleteAccount("user-1"))).toMatchObject(
      {
        status: 503,
        message: "Mongo is down",
      },
    );
    for (const deps of [missing, failed]) {
      expect(deps.avatarCleanup.enqueue).not.toHaveBeenCalled();
      expect(deps.session.withTransaction).not.toHaveBeenCalled();
    }
  });

  it("queues each avatar file once before the transaction", async () => {
    const deps = createService();
    deps.repository.getSnapshot.mockResolvedValue(
      ok({
        user,
        profile: { avatarObjectKey: "final-2" },
        uploads: [
          { _id: "u-1", state: "pending", stagingObjectKey: "staging-1" },
          {
            _id: "u-2",
            state: "processing",
            stagingObjectKey: "staging-2",
            candidateObjectKey: "final-2",
          },
          {
            _id: "u-3",
            state: "completed",
            stagingObjectKey: "staging-3",
            result: { objectKey: "final-3" },
          },
        ],
      }),
    );

    await deps.service.deleteAccount("user-1");

    const targets = deps.avatarCleanup.enqueue.mock.calls.map(
      ([job]) => (job as { target: object }).target,
    );
    expect(targets).toEqual([
      { kind: "staging", uploadId: "u-1", objectKey: "staging-1" },
      { kind: "staging", uploadId: "u-2", objectKey: "staging-2" },
      { kind: "candidate", uploadId: "u-2", objectKey: "final-2" },
      { kind: "staging", uploadId: "u-3", objectKey: "staging-3" },
      { kind: "candidate", uploadId: "u-3", objectKey: "final-3" },
    ]);
    expect(deps.avatarCleanup.enqueue.mock.calls[0][0]).toMatchObject({
      ownerId: "user-1",
    });
  });

  it("adds the profile avatar when no upload owns it", async () => {
    const deps = createService();
    deps.repository.getSnapshot.mockResolvedValue(
      ok({ user, profile: { avatarObjectKey: "old-avatar" }, uploads: [] }),
    );

    await deps.service.deleteAccount("user-1");

    expect(deps.avatarCleanup.enqueue).toHaveBeenCalledWith({
      ownerId: "user-1",
      target: { kind: "displaced-avatar", objectKey: "old-avatar" },
    });
  });

  it("answers 409 when the account changed after the snapshot", async () => {
    const deps = createService();
    deps.repository.getUserForDeletion.mockResolvedValue(
      ok({ user: { ...user, updatedAt: new Date("2026-12-02T10:00:00Z") } }),
    );

    const result = await deps.service.deleteAccount("user-1");

    expect(errorOf(result)?.status).toBe(409);
    expect(deps.records.ownerships.deleteByUserId).not.toHaveBeenCalled();
    expect(deps.session.endSession).toHaveBeenCalled();
  });

  it("skips signatures and visualisations when there are none", async () => {
    const deps = createService();
    deps.repository.getCascadeRecords.mockResolvedValue(
      ok({ signatureIds: [], visualisationIds: [] }),
    );

    const result = await deps.service.deleteAccount("user-1");

    expect(result.success).toBe(true);
    expect(deps.records.signatures.deleteByIds).not.toHaveBeenCalled();
    expect(deps.records.visualisations.deleteByIds).not.toHaveBeenCalled();
  });

  it("refuses to finish when the user was not deleted exactly once", async () => {
    const deps = createService();
    deps.repository.deleteAuthRecordsAndUser.mockResolvedValue(
      ok({ deletedCount: 0 }),
    );

    const result = await deps.service.deleteAccount("user-1");

    expect(errorOf(result)).toMatchObject({
      status: 409,
      message: "Account changed during deletion",
    });
    expect(deps.tombstones.create).not.toHaveBeenCalled();
  });

  it("hides unexpected errors behind a 500", async () => {
    const deps = createService();
    deps.avatarCleanup.enqueue.mockRejectedValue(new Error("queue exploded"));
    deps.repository.getSnapshot.mockResolvedValue(
      ok({ user, profile: { avatarObjectKey: "old-avatar" }, uploads: [] }),
    );
    const empty = createService("empty");

    expect(errorOf(await deps.service.deleteAccount("user-1"))).toMatchObject({
      status: 500,
      message: "Account deletion failed",
    });
    expect(errorOf(await empty.service.deleteAccount("user-1"))).toMatchObject({
      status: 500,
      message: "Account deletion transaction returned no result",
    });
  });
});
