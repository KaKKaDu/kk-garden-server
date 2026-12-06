import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { OwnershipCreationService } from "@/services/transactions/ownership-creation/ownership-creation.service.ts";
import { fail, ok, ownership } from "./ownership-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};
const visualisation = { _id: "v-1", data: { garden: true } };
const payment = { _id: "payment-1" };

const createService = () => {
  const ownerships = {
    assign: jest.fn<AnyFn>(async () => ok(ownership)),
  };
  const users = { getById: jest.fn<AnyFn>(async () => ok({ _id: "user-1" })) };
  const signatures = {
    mint: jest.fn<AnyFn>(async () => ok({ _id: "signature-1" })),
  };
  const visualisations = {
    getById: jest.fn<AnyFn>(async () => ok(visualisation)),
    verify: jest.fn<(...args: unknown[]) => object>(() => ok()),
  };
  const pending = {
    persistByPendingIdAndVisualisationId: jest.fn<AnyFn>(async () =>
      ok(visualisation),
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
  const payments = {
    findEligibleForAssignment: jest.fn<AnyFn>(async () => ok({ payment })),
    linkOwnership: jest.fn<AnyFn>(async () => ok({ payment })),
  };
  const service = new OwnershipCreationService(
    ownerships as never,
    users as never,
    signatures as never,
    visualisations as never,
    pending as never,
    mongo as never,
    tombstones as never,
    payments as never,
  );
  return {
    service,
    ownerships,
    users,
    signatures,
    visualisations,
    pending,
    tombstones,
    payments,
  };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("OwnershipCreationService", () => {
  beforeEach(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("saves the chosen pending garden, mints, assigns and uses up the payment", async () => {
    const created = createService();

    const result = await created.service.createOwnershipTransaction(
      "user-1",
      "v-1",
      "pending-1",
    );

    expect(
      created.pending.persistByPendingIdAndVisualisationId,
    ).toHaveBeenCalledWith("user-1", "pending-1", "v-1", session);
    expect(created.visualisations.verify).toHaveBeenCalledWith("v-1", {
      garden: true,
    });
    expect(created.signatures.mint).toHaveBeenCalledWith("v-1", session);
    expect(created.ownerships.assign).toHaveBeenCalledWith(
      "user-1",
      "signature-1",
      session,
    );
    expect(created.payments.linkOwnership).toHaveBeenCalledWith(
      "payment-1",
      "user-1",
      "ownership-1",
      session,
    );
    expect(result).toEqual(ok(ownership));
  });

  it("uses an already saved garden when there is no pending id", async () => {
    const { service, visualisations, pending } = createService();

    await service.createOwnershipTransaction("user-1", "v-1");

    expect(visualisations.getById).toHaveBeenCalledWith("v-1", true, session);
    expect(pending.persistByPendingIdAndVisualisationId).not.toHaveBeenCalled();
  });

  it("stops when the account is being deleted or does not exist", async () => {
    const deleting = createService();
    deleting.tombstones.assertMutationAllowed.mockRejectedValue(
      new AppError({ status: 409, message: "Account is being deleted" }),
    );
    const missing = createService();
    missing.users.getById.mockResolvedValue(fail());

    const first = await deleting.service.createOwnershipTransaction(
      "user-1",
      "v-1",
    );
    const second = await missing.service.createOwnershipTransaction(
      "user-1",
      "v-1",
    );

    expect(errorOf(first)).toMatchObject({ status: 409 });
    expect(errorOf(second)).toMatchObject({
      message: "User for the transaction not found",
    });
    expect(deleting.users.getById).not.toHaveBeenCalled();
  });

  it("needs a paid, unused payment (403)", async () => {
    const { service, payments, signatures } = createService();
    payments.findEligibleForAssignment.mockResolvedValue(ok({ payment: null }));

    const result = await service.createOwnershipTransaction("user-1", "v-1");

    expect(errorOf(result)).toMatchObject({
      status: 403,
      message: "A paid, unused payment is required before garden assignment",
    });
    expect(signatures.mint).not.toHaveBeenCalled();
  });

  it("answers 503 when payment eligibility cannot be checked", async () => {
    const { service, payments } = createService();
    payments.findEligibleForAssignment.mockResolvedValue({
      success: false,
      errors: [],
    });

    const result = await service.createOwnershipTransaction("user-1", "v-1");

    expect(errorOf(result)).toMatchObject({ status: 503 });
  });

  it("passes on the error of a garden that cannot be saved", async () => {
    const { service, pending } = createService();
    pending.persistByPendingIdAndVisualisationId.mockResolvedValue(
      fail(new AppError({ status: 404, message: "Pending not found" })),
    );

    const result = await service.createOwnershipTransaction(
      "user-1",
      "v-1",
      "pending-1",
    );

    expect(errorOf(result)).toMatchObject({ status: 404 });
  });

  it("refuses a garden whose data does not match its id", async () => {
    const { service, visualisations, signatures } = createService();
    visualisations.verify.mockReturnValue(fail());

    const result = await service.createOwnershipTransaction("user-1", "v-1");

    expect(errorOf(result)).toMatchObject({
      message: "Visualisation data identity verification failed",
    });
    expect(signatures.mint).not.toHaveBeenCalled();
  });

  it("answers 409 when the payment was used meanwhile", async () => {
    const { service, payments } = createService();
    payments.linkOwnership.mockResolvedValue(ok({ payment: null }));

    const result = await service.createOwnershipTransaction("user-1", "v-1");

    expect(errorOf(result)).toMatchObject({
      status: 409,
      message: "Payment entitlement is no longer available",
    });
  });
});
