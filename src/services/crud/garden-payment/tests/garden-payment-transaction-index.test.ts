import { describe, expect, it } from "@jest/globals";
// The app loads account deletion first; loading this index alone hits an import cycle.
await import("@/services/account-deletion/index.ts");
const { getGardenPaymentTransactionService } =
  await import("@/services/transactions/garden-payment/index.ts");
const { GardenPaymentTransactionService } =
  await import("@/services/transactions/garden-payment/garden-payment-transaction.service.ts");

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
