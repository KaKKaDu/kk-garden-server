import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import type { GardenPayment } from "@kk-garden/shared/types";
import type { RouteFactory } from "@/types/route.types.ts";

export const buildPaymentApp = async (
  route: RouteFactory,
  userId: string | null,
): Promise<FastifyInstance> => {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest("user", null);
  app.addHook("preHandler", async (request): Promise<void> => {
    request.user = (
      userId ? { id: userId, emailVerified: true } : null
    ) as never;
  });
  await app.register(
    async (instance: FastifyInstance): Promise<void> => {
      await route(instance);
    },
    { prefix: "/payments" },
  );
  return app;
};

export const paymentResponse = {
  payment: {
    paymentId: "payment-1",
    state: "pending",
    isGift: false,
    payerEmail: "payer@example.com",
    invitationEmailStatus: "not_required",
    createdAt: "2026-12-06T10:00:00.000Z",
    paidAt: null,
  },
  mockConfirmationEnabled: true,
};

export const payment = (
  overrides: Partial<GardenPayment> = {},
): GardenPayment => ({
  _id: "payment-1",
  recipientEmail: "rose@example.com",
  recipientUserId: "user-2",
  isGift: false,
  invitationEmailStatus: "not_required",
  paidByUserId: "user-1",
  state: "pending",
  providerKind: "mock",
  providerReference: null,
  createdAt: "2026-12-06T10:00:00.000Z",
  paidAt: null,
  ownershipId: null,
  ...overrides,
});

export const giftPayment = (
  overrides: Partial<GardenPayment> = {},
): GardenPayment =>
  payment({ isGift: true, invitationEmailStatus: "not_sent", ...overrides });
