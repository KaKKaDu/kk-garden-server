import type { GardenPayment } from "@kk-garden/shared/types";

export type MockPaymentConfirmation = Pick<
  GardenPayment,
  "providerReference" | "paidAt"
>;

export type GardenPaymentDeletionResult = {
  deletedSelfPayments: number;
  unlinkedGiftPayerIds: number;
  deletedGiftGardens: number;
  unlinkedGiftRecipientIds: number;
};
