import { randomUUID } from "node:crypto";
import { AppError } from "@kk-garden/shared/errors";
import type { GardenPayment } from "@kk-garden/shared/types";
import type { MockPaymentConfirmation } from "@/services/crud/garden-payment/types.ts";

export class MockPaymentAdapter {
  createConfirmation(payment: GardenPayment): MockPaymentConfirmation {
    if (payment.state !== "pending" || payment.providerKind !== "mock") {
      throw new AppError({
        status: 409,
        message: "Only pending mock payments can be confirmed",
      });
    }

    return {
      providerReference: `mock:${randomUUID()}`,
      paidAt: new Date(),
    };
  }
}
