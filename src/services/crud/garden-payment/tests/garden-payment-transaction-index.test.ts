import { describe, expect, it } from "@jest/globals";
import { getGardenPaymentTransactionService } from "@/services/transactions/garden-payment/index.ts";
import { GardenPaymentTransactionService } from "@/services/transactions/garden-payment/garden-payment-transaction.service.ts";

describe("getGardenPaymentTransactionService", () => {
  it("returns a GardenPaymentTransactionService", () => {
    expect(getGardenPaymentTransactionService()).toBeInstanceOf(
      GardenPaymentTransactionService,
    );
  });

  it("returns the same instance every time", () => {
    expect(getGardenPaymentTransactionService()).toBe(
      getGardenPaymentTransactionService(),
    );
  });
});
