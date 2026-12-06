import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { DEFAULT_PROFILE_ACCENT_HEX } from "@kk-garden/shared/constants";
import { GardenPaymentService } from "../garden-payment.service.ts";
import { giftPayment, payment } from "./payment-fixtures.ts";

type AnyFn = (...args: unknown[]) => Promise<unknown>;
const transactional = () => {
  const fn = jest.fn<AnyFn>();
  return Object.assign(fn, { direct: fn });
};
const ok = (data: unknown) => ({ success: true, data });
const confirmation = { providerReference: "mock:1", paidAt: new Date() };

const createService = (mockConfirmationEnabled = true) => {
  const repository = {
    initialize: jest.fn<AnyFn>(),
    getByIdForActor: transactional(),
    getByIdForPayer: transactional(),
    findCurrentForRecipient: transactional(),
    confirmPendingMockPayment: transactional(),
    updateInvitationEmailStatus: transactional(),
    listGiftHistoryForPayer: transactional(),
  };
  const adapter = { createConfirmation: jest.fn(() => confirmation) };
  const transactions = {
    createSelfPayment: jest.fn<AnyFn>(),
    createGiftPayment: jest.fn<AnyFn>(),
    confirmGiftPayment: jest.fn<AnyFn>(),
    linkVerifiedRecipient: jest.fn<AnyFn>(),
  };
  const email = {
    sendInvitation: jest.fn<AnyFn>(async () => ok({ sent: true })),
  };
  const profiles = {
    getById: transactional(),
  };
  const users = { getById: transactional() };
  users.getById.mockResolvedValue(
    ok({ status: "active", email: "payer@example.com" }),
  );
  profiles.getById.mockResolvedValue(ok({ profile: { accentHex: "#cc3366" } }));
  const service = new GardenPaymentService(
    repository as never,
    adapter as never,
    transactions as never,
    email as never,
    profiles as never,
    users as never,
    mockConfirmationEnabled,
  );
  return { service, repository, adapter, transactions, email, profiles, users };
};

describe("GardenPaymentService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("refuses payments with 503 without a provider, and links only verified emails", async () => {
    const { service, transactions } = createService(false);
    const link = await service.linkVerifiedEmail("user-1", "a@b.co", false);
    expect(link.success ? null : link.errors[0]).toMatchObject({ status: 403 });
    expect(transactions.linkVerifiedRecipient).not.toHaveBeenCalled();

    const self = await service.createPayment("user-1", true);
    const gift = await service.createGiftPayment("user-1", "rose@example.com");

    for (const result of [self, gift]) {
      expect(result.success ? null : result.errors[0]).toMatchObject({
        status: 503,
      });
    }
    expect(transactions.createSelfPayment).not.toHaveBeenCalled();
  });

  it("creates a self payment and answers with its summary; no current payment is null", async () => {
    const { service, transactions, repository } = createService();
    transactions.createSelfPayment.mockResolvedValue(ok(payment()));
    repository.findCurrentForRecipient.mockResolvedValue(ok({ payment: null }));
    expect((await service.getCurrentPayment("user-1")).data).toEqual({
      payment: null,
      mockConfirmationEnabled: true,
    });

    const result = await service.createPayment("user-1", true);

    expect(transactions.createSelfPayment).toHaveBeenCalledWith("user-1", true);
    expect(result.data).toEqual({
      payment: {
        paymentId: "payment-1",
        state: "pending",
        isGift: false,
        payerEmail: null,
        invitationEmailStatus: "not_required",
        createdAt: "2026-12-06T10:00:00.000Z",
        paidAt: null,
      },
      mockConfirmationEnabled: true,
    });
  });

  it("normalizes the gift recipient and shows the payer email", async () => {
    const { service, transactions, users } = createService();
    transactions.createGiftPayment.mockResolvedValue(ok(giftPayment()));

    const result = await service.createGiftPayment(
      "user-1",
      " Rose@Example.COM ",
    );

    expect(transactions.createGiftPayment).toHaveBeenCalledWith(
      "user-1",
      "rose@example.com",
    );
    expect(users.getById).toHaveBeenCalledWith("user-1");
    expect(result.data?.payment.payerEmail).toBe("payer@example.com");
  });

  it("guards mock confirmation: hidden when off, idempotent when paid, 409 otherwise", async () => {
    const off = createService(false);
    expect(
      (await off.service.confirmMockPayment("user-1", "payment-1")).success,
    ).toBe(false);
    expect(off.repository.getByIdForPayer).not.toHaveBeenCalled();

    const { service, repository, adapter } = createService();
    repository.getByIdForPayer.mockResolvedValueOnce(
      ok(payment({ state: "paid" })),
    );
    const paid = await service.confirmMockPayment("user-1", "payment-1");
    expect(paid.data?.payment.state).toBe("paid");
    expect(adapter.createConfirmation).not.toHaveBeenCalled();

    repository.getByIdForPayer.mockResolvedValueOnce(
      ok(payment({ state: "failed" })),
    );
    const failed = await service.confirmMockPayment("user-1", "payment-1");
    expect(failed.success ? null : failed.errors[0]).toMatchObject({
      status: 409,
    });
  });

  it("confirms a self payment, and reports 409 when it stopped being pending", async () => {
    const { service, repository } = createService();
    repository.getByIdForPayer.mockResolvedValue(ok(payment()));
    repository.confirmPendingMockPayment.mockResolvedValueOnce(
      ok({ payment: payment({ state: "paid" }) }),
    );

    const confirmed = await service.confirmMockPayment("user-1", "payment-1");

    expect(repository.confirmPendingMockPayment).toHaveBeenCalledWith(
      "payment-1",
      "user-1",
      confirmation,
    );
    expect(confirmed.data?.payment.state).toBe("paid");

    repository.confirmPendingMockPayment.mockResolvedValueOnce(
      ok({ payment: null }),
    );
    const raced = await service.confirmMockPayment("user-1", "payment-1");
    expect(raced.success ? null : raced.errors[0]).toMatchObject({
      status: 409,
      message: "Payment is no longer pending",
    });
  });

  it("sends the invitation after a gift is just paid and saves the status", async () => {
    const { service, repository, transactions, email } = createService();
    const paidGift = giftPayment({ state: "paid" });
    repository.getByIdForPayer.mockResolvedValue(ok(giftPayment()));
    transactions.confirmGiftPayment.mockResolvedValue(
      ok({ payment: paidGift, wasJustPaid: true }),
    );
    repository.updateInvitationEmailStatus.mockResolvedValue(
      ok({ payment: { ...paidGift, invitationEmailStatus: "sent" } }),
    );

    const result = await service.confirmMockPayment("user-1", "payment-1");

    expect(email.sendInvitation).toHaveBeenCalledWith(
      "rose@example.com",
      "payer@example.com",
      "#cc3366",
    );
    expect(repository.updateInvitationEmailStatus).toHaveBeenCalledWith(
      "payment-1",
      "user-1",
      "sent",
    );
    expect(result.data?.payment.invitationEmailStatus).toBe("sent");
  });

  it("retries a failed invitation with the default accent when the profile is missing", async () => {
    const { service, repository, email, profiles } = createService();
    const failedGift = giftPayment({
      state: "paid",
      invitationEmailStatus: "failed",
    });
    repository.getByIdForPayer.mockResolvedValue(ok(failedGift));
    profiles.getById.mockResolvedValue({ success: false, errors: [] });
    email.sendInvitation.mockResolvedValue({ success: false, errors: [] });
    repository.updateInvitationEmailStatus.mockResolvedValue(
      ok({ payment: null }),
    );

    const result = await service.retryGiftInvitation("user-1", "payment-1");

    expect(email.sendInvitation.mock.calls[0][2]).toBe(
      DEFAULT_PROFILE_ACCENT_HEX,
    );
    expect(repository.updateInvitationEmailStatus.mock.calls[0][2]).toBe(
      "failed",
    );
    expect(result.data?.payment.invitationEmailStatus).toBe("failed");
  });

  it("lists gift history for active payers only", async () => {
    const { service, repository, users } = createService();
    repository.listGiftHistoryForPayer.mockResolvedValue(
      ok({ items: [giftPayment()], hasNextPage: true }),
    );

    const page = await service.listGiftHistory("user-1", {
      page: 2,
      pageSize: 1,
    });

    expect(repository.listGiftHistoryForPayer).toHaveBeenCalledWith(
      "user-1",
      2,
      1,
    );
    expect(page.data).toEqual({
      items: [
        {
          paymentId: "payment-1",
          recipientEmail: "rose@example.com",
          state: "pending",
          invitationEmailStatus: "not_sent",
          createdAt: "2026-12-06T10:00:00.000Z",
          paidAt: null,
        },
      ],
      page: 2,
      pageSize: 1,
      hasNextPage: true,
    });

    users.getById.mockResolvedValue(ok({ status: "pending_deletion" }));
    const blocked = await service.listGiftHistory("user-1", {
      page: 1,
      pageSize: 50,
    });
    expect(blocked.success ? null : blocked.errors[0]).toMatchObject({
      status: 403,
    });
  });
});
