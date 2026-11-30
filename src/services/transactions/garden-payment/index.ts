import { GardenPaymentTransactionService } from "@/services/transactions/garden-payment/garden-payment-transaction.service.ts";
import { getAccountDeletionTombstoneService } from "@/services/account-deletion/tombstone/index.ts";
import { getGardenPaymentRepository } from "@/services/crud/garden-payment/index.ts";
import { getOwnershipService } from "@/services/crud/ownership/index.ts";
import { getUserService } from "@/services/crud/user/index.ts";
import { getMongoService } from "@/services/mongo/index.ts";

let serviceSingleton: GardenPaymentTransactionService | undefined;

export const getGardenPaymentTransactionService =
  (): GardenPaymentTransactionService => {
    if (!serviceSingleton) {
      serviceSingleton = new GardenPaymentTransactionService(
        getGardenPaymentRepository(),
        getMongoService(),
        getUserService(),
        getOwnershipService(),
        getAccountDeletionTombstoneService(),
      );
    }
    return serviceSingleton;
  };
