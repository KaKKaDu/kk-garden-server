import { GardenPaymentRepository } from "@/services/crud/garden-payment/garden-payment.repository.ts";
import { GardenPaymentService } from "@/services/crud/garden-payment/garden-payment.service.ts";
import { MockPaymentAdapter } from "@/services/crud/garden-payment/mock-payment.adapter.ts";
import { getGardenPaymentTransactionService } from "@/services/transactions/garden-payment/index.ts";
import { getEnvService } from "@/services/env/index.ts";
import { getMongoService } from "@/services/mongo/index.ts";
import type { Nullable } from "@kk-garden/shared/types";

const repositorySingleton: GardenPaymentRepository =
  new GardenPaymentRepository(getMongoService());
let serviceSingleton: GardenPaymentService | undefined;

export const getGardenPaymentRepository = (): GardenPaymentRepository =>
  repositorySingleton;

export const getGardenPaymentService = (): GardenPaymentService => {
  if (serviceSingleton) {
    return serviceSingleton;
  }

  const rawMockPaymentsEnabled: Nullable<string> =
    getEnvService().getRawEnvValue("MOCK_PAYMENTS_ENABLED");
  if (
    rawMockPaymentsEnabled !== null &&
    rawMockPaymentsEnabled !== "true" &&
    rawMockPaymentsEnabled !== "false"
  ) {
    throw new Error("MOCK_PAYMENTS_ENABLED must be true or false");
  }

  const mockPaymentsEnabled: boolean = rawMockPaymentsEnabled === "true";
  const nodeEnvironment: string | undefined = process.env.NODE_ENV;
  if (
    mockPaymentsEnabled &&
    (!nodeEnvironment || nodeEnvironment === "production")
  ) {
    throw new Error(
      "Mock payments require an explicitly configured non-production environment",
    );
  }

  serviceSingleton = new GardenPaymentService(
    repositorySingleton,
    new MockPaymentAdapter(),
    getGardenPaymentTransactionService(),
    mockPaymentsEnabled,
  );
  return serviceSingleton;
};
