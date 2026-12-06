import { describe, expect, it } from "@jest/globals";
import { MockPaymentAdapter } from "../mock-payment.adapter.ts";
import { payment } from "./payment-fixtures.ts";

const adapter = new MockPaymentAdapter();

describe("MockPaymentAdapter", () => {
  it("creates a mock reference and a paid time for a pending mock payment", () => {
    const before = Date.now();

    const confirmation = adapter.createConfirmation(payment());

    expect(confirmation.providerReference).toMatch(/^mock:[0-9a-f-]{36}$/);
    expect(confirmation.paidAt).toBeInstanceOf(Date);
    expect((confirmation.paidAt as Date).getTime()).toBeGreaterThanOrEqual(
      before,
    );
  });

  it("creates a new reference every time", () => {
    const first = adapter.createConfirmation(payment());
    const second = adapter.createConfirmation(payment());

    expect(first.providerReference).not.toBe(second.providerReference);
  });

  it("refuses a payment that is already paid with 409", () => {
    expect(() =>
      adapter.createConfirmation(payment({ state: "paid" })),
    ).toThrow(
      expect.objectContaining({
        status: 409,
        message: "Only pending mock payments can be confirmed",
      }),
    );
  });

  it("refuses a payment of another provider", () => {
    expect(() =>
      adapter.createConfirmation(payment({ providerKind: "stripe" })),
    ).toThrow("Only pending mock payments can be confirmed");
  });
});
