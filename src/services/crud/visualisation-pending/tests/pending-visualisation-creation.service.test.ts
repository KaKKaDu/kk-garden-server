import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { PendingVisualisationCreationService } from "@/services/transactions/pending-visualisation-creation/pending-visualisation-creation.service.ts";
import {
  drawData,
  fail,
  ok,
  otherDrawData,
  pending,
} from "./visualisation-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: jest.fn(async () => undefined),
};
const createService = () => {
  const pendingService = {
    createFromData: jest.fn<AnyFn>(async (ownerId, pendingId, data) =>
      ok({ ...pending, ownerId, pendingId, data }),
    ),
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
  const tombstones = {
    assertMutationAllowed: jest.fn<AnyFn>(async () => undefined),
  };
  const service = new PendingVisualisationCreationService(
    pendingService as never,
    mongo as never,
    tombstones as never,
  );
  return { service, pendingService, tombstones };
};

describe("PendingVisualisationCreationService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("stores every generated garden in one transaction", async () => {
    const { service, pendingService } = createService();

    const result = await service.createPendingVisualisationsTransaction(
      "user-1",
      "pending-1",
      [drawData, otherDrawData],
    );

    expect(pendingService.createFromData).toHaveBeenCalledTimes(2);
    expect(pendingService.createFromData.mock.calls[1]).toEqual([
      "user-1",
      "pending-1",
      otherDrawData,
      session,
    ]);
    expect(result.data).toHaveLength(2);
    expect(session.endSession).toHaveBeenCalled();
  });

  it("checks the account is not being deleted first", async () => {
    const { service, pendingService, tombstones } = createService();
    tombstones.assertMutationAllowed.mockRejectedValue(
      new AppError({ status: 409, message: "Account is being deleted" }),
    );

    const result = await service.createPendingVisualisationsTransaction(
      "user-1",
      "pending-1",
      [drawData],
    );

    expect(tombstones.assertMutationAllowed).toHaveBeenCalledWith(
      "user-1",
      session,
    );
    expect(result.success).toBe(false);
    expect(pendingService.createFromData).not.toHaveBeenCalled();
  });

  it("stops at the first garden that cannot be stored", async () => {
    const { service, pendingService } = createService();
    pendingService.createFromData.mockResolvedValueOnce(fail());

    const result = await service.createPendingVisualisationsTransaction(
      "user-1",
      "pending-1",
      [drawData, otherDrawData],
    );

    expect(result.success ? null : result.errors[0].message).toBe(
      "Pending visualisation creation in transaction failed",
    );
    expect(pendingService.createFromData).toHaveBeenCalledTimes(1);
    expect(session.endSession).toHaveBeenCalled();
  });

  it("returns an empty list for no gardens", async () => {
    const { service } = createService();

    const result = await service.createPendingVisualisationsTransaction(
      "user-1",
      "pending-1",
      [],
    );

    expect(result).toEqual({ success: true, data: [] });
  });
});
