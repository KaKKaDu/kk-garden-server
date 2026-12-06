import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import type { GardenPayment } from "@kk-garden/shared/types";
import { GardenPaymentTransactionService } from "@/services/transactions/garden-payment/garden-payment-transaction.service.ts";
import { giftPayment, payment } from "./payment-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const ok = (data: unknown) => ({ success: true, data });
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};
const confirmation = { providerReference: "mock:1", paidAt: new Date() };

const createService = () => {
  const repository = {
    create: jest.fn<AnyFn>(),
    getByIdForPayer: jest.fn<AnyFn>(),
    findPaidForRecipient: jest.fn<AnyFn>(async () => ok({ payment: null })),
    findPendingSelfPayment: jest.fn<AnyFn>(async () => ok({ payment: null })),
    findPendingGiftPayment: jest.fn<AnyFn>(async () => ok({ payment: null })),
    confirmPendingMockPayment: jest.fn<AnyFn>(),
    hasUnlinkedRecipientByEmail: jest.fn<AnyFn>(),
    linkUnlinkedRecipient: jest.fn<AnyFn>(),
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
    getById: jest.fn<AnyFn>(async () =>
      ok({ _id: "user-1", status: "active", email: "Payer@Example.com" }),
    ),
    findByEmail: jest.fn<AnyFn>(async () => ok({ user: null })),
  };
  const ownerships = {
    hasOwnershipForUser: jest.fn<AnyFn>(async () => ok({ exists: false })),
  };
  const tombstones = {
    assertMutationAllowed: jest.fn<AnyFn>(async () => undefined),
  };
  const service = new GardenPaymentTransactionService(
    repository as never,
    mongo as never,
    users as never,
    ownerships as never,
    tombstones as never,
  );
  return { service, repository, users, ownerships, tombstones };
};
const errorOf = (result: { success: boolean; errors?: unknown[] }) =>
  result.success ? null : result.errors?.[0];

describe("GardenPaymentTransactionService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("needs a verified email and an active account to pay", async () => {
    const { service, users, tombstones } = createService();

    const unverified = await service.createSelfPayment("user-1", false);
    expect(errorOf(unverified)).toMatchObject({ status: 403 });
    expect(tombstones.assertMutationAllowed).not.toHaveBeenCalled();

    users.getById.mockResolvedValue(ok({ status: "pending_deletion" }));
    const inactive = await service.createSelfPayment("user-1", true);
    expect(errorOf(inactive)).toMatchObject({
      status: 403,
      message: "Only active accounts can create a payment",
    });
  });

  it("stops when the account is being deleted", async () => {
    const { service, tombstones, users } = createService();
    tombstones.assertMutationAllowed.mockRejectedValue(
      new AppError({ status: 409, message: "Account is being deleted" }),
    );

    const result = await service.createSelfPayment("user-1", true);

    expect(errorOf(result)).toMatchObject({ status: 409 });
    expect(users.getById).not.toHaveBeenCalled();
  });

  it("refuses a second entitlement and reuses a pending payment", async () => {
    const { service, repository } = createService();
    repository.findPaidForRecipient.mockResolvedValueOnce(
      ok({ payment: payment({ state: "paid" }) }),
    );
    const paid = await service.createSelfPayment("user-1", true);
    expect(errorOf(paid)).toMatchObject({ status: 409 });

    repository.findPendingSelfPayment.mockResolvedValueOnce(
      ok({ payment: payment() }),
    );
    const pending = await service.createSelfPayment("user-1", true);
    expect(pending.data).toEqual(payment());
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("creates a pending mock payment for the normalized email", async () => {
    const { service, repository } = createService();
    repository.create.mockImplementation(async (value) => ok(value));

    const result = await service.createSelfPayment("user-1", true);

    expect(repository.findPaidForRecipient.mock.calls[0].slice(0, 2)).toEqual([
      "payer@example.com",
      "user-1",
    ]);
    expect(result.data).toMatchObject({
      recipientEmail: "payer@example.com",
      recipientUserId: "user-1",
      paidByUserId: "user-1",
      isGift: false,
      invitationEmailStatus: "not_required",
      state: "pending",
      providerKind: "mock",
      ownershipId: null,
    });
    expect((result.data as GardenPayment)._id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("returns the pending payment another request created first", async () => {
    const { service, repository } = createService();
    repository.create.mockResolvedValue({ success: false, errors: [] });
    repository.findPendingSelfPayment
      .mockResolvedValueOnce(ok({ payment: null }))
      .mockResolvedValueOnce(ok({ payment: payment({ _id: "payment-9" }) }));

    const result = await service.createSelfPayment("user-1", true);

    expect((result.data as GardenPayment)._id).toBe("payment-9");
  });

  it("refuses gift recipients who already own a garden, and gifts unknown emails", async () => {
    const { service, repository, users, ownerships } = createService();
    users.findByEmail.mockResolvedValueOnce(
      ok({ user: { _id: "user-2", status: "active" } }),
    );
    ownerships.hasOwnershipForUser.mockResolvedValueOnce(ok({ exists: true }));
    const owner = await service.createGiftPayment("user-1", "rose@example.com");
    expect(errorOf(owner)).toMatchObject({
      status: 409,
      message: "Gift recipient is not eligible",
    });

    repository.create.mockImplementation(async (value) => ok(value));
    const gift = await service.createGiftPayment("user-1", " Rose@Example.com");
    expect(gift.data).toMatchObject({
      recipientEmail: "rose@example.com",
      recipientUserId: null,
      isGift: true,
      invitationEmailStatus: "not_sent",
    });
  });

  it("confirms gifts once and says whether this call paid it", async () => {
    const { service, repository } = createService();
    repository.getByIdForPayer.mockResolvedValueOnce(ok(payment()));
    const notGift = await service.confirmGiftPayment(
      "user-1",
      "payment-1",
      confirmation,
    );
    expect(errorOf(notGift)).toMatchObject({ status: 409 });

    repository.getByIdForPayer.mockResolvedValueOnce(
      ok(giftPayment({ state: "paid" })),
    );
    const already = await service.confirmGiftPayment(
      "user-1",
      "payment-1",
      confirmation,
    );
    expect(already.data).toMatchObject({ wasJustPaid: false });

    const paid = giftPayment({ state: "paid" });
    repository.getByIdForPayer.mockResolvedValueOnce(ok(giftPayment()));
    repository.confirmPendingMockPayment.mockResolvedValue(
      ok({ payment: paid }),
    );
    const now = await service.confirmGiftPayment(
      "user-1",
      "payment-1",
      confirmation,
    );
    expect(now.data).toEqual({ payment: paid, wasJustPaid: true });
  });

  it("links unlinked payments only to the account with the same email", async () => {
    const { service, repository, users } = createService();
    repository.hasUnlinkedRecipientByEmail.mockResolvedValueOnce(
      ok({ exists: false }),
    );
    const none = await service.linkVerifiedRecipient(
      "user-1",
      "payer@example.com",
    );
    expect(none.data).toEqual({ linkedCount: 0 });
    expect(users.getById).not.toHaveBeenCalled();

    repository.hasUnlinkedRecipientByEmail.mockResolvedValue(
      ok({ exists: true }),
    );
    const other = await service.linkVerifiedRecipient(
      "user-1",
      "rose@example.com",
    );
    expect(other.data).toEqual({ linkedCount: 0 });

    repository.linkUnlinkedRecipient.mockResolvedValue(ok({ linkedCount: 2 }));
    const linked = await service.linkVerifiedRecipient(
      "user-1",
      "PAYER@example.com",
    );
    expect(repository.linkUnlinkedRecipient.mock.calls[0].slice(0, 2)).toEqual([
      "payer@example.com",
      "user-1",
    ]);
    expect(linked.data).toEqual({ linkedCount: 2 });
  });
});
