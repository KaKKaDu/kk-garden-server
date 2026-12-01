import { GardenPaymentRepository } from "@/services/crud/garden-payment/garden-payment.repository.ts";
import { GardenPaymentService } from "@/services/crud/garden-payment/garden-payment.service.ts";
import { GiftInvitationEmailAdapter } from "@/services/crud/garden-payment/gift-invitation-email.adapter.ts";
import { MockPaymentAdapter } from "@/services/crud/garden-payment/mock-payment.adapter.ts";
import { getProfileService } from "@/services/crud/profile/index.ts";
import { getUserService } from "@/services/crud/user/index.ts";
import { getGardenPaymentTransactionService } from "@/services/transactions/garden-payment/index.ts";
import { getEnvService } from "@/services/env/index.ts";
import { getMongoService } from "@/services/mongo/index.ts";
import type { Nullable } from "@kk-garden/shared/types";
import { Resend } from "resend";
import { parseClientOrigins } from "@/lib/auth/auth-origins.ts";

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

  const resendApiKey: Nullable<string> =
    getEnvService().getRawEnvValue("RESEND_API_KEY");
  const emailFrom: Nullable<string> =
    getEnvService().getRawEnvValue("EMAIL_FROM");
  const rawClientOrigins: Nullable<string> =
    getEnvService().getRawEnvValue("CLIENT_ORIGINS");
  if (!resendApiKey || !emailFrom || !rawClientOrigins) {
    throw new Error(
      "RESEND_API_KEY, EMAIL_FROM, and CLIENT_ORIGINS are required for gift invitations",
    );
  }
  const clientOrigin: string | undefined = parseClientOrigins(
    rawClientOrigins,
    nodeEnvironment === "production",
  )[0];
  if (!clientOrigin) {
    throw new Error("CLIENT_ORIGINS must contain a client origin");
  }

  serviceSingleton = new GardenPaymentService(
    repositorySingleton,
    new MockPaymentAdapter(),
    getGardenPaymentTransactionService(),
    new GiftInvitationEmailAdapter(
      new Resend(resendApiKey),
      emailFrom,
      new URL("/sign-in", clientOrigin).toString(),
    ),
    getProfileService(),
    getUserService(),
    mockPaymentsEnabled,
  );
  return serviceSingleton;
};
