import type { FastifyInstance } from "fastify";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import { gardenPaymentCreateRoute } from "@/routes/payments/garden-payment-create.route.ts";
import { gardenGiftPaymentCreateRoute } from "@/routes/payments/gifts/garden-gift-payment-create.route.ts";
import { gardenGiftPaymentHistoryRoute } from "@/routes/payments/gifts/garden-gift-payment-history.route.ts";
import { gardenPaymentCurrentRoute } from "@/routes/payments/current/garden-payment-current.route.ts";
import { gardenPaymentGetRoute } from "@/routes/payments/paymentId/garden-payment-get.route.ts";
import { gardenPaymentInvitationRetryRoute } from "@/routes/payments/paymentId/invitation/retry/garden-payment-invitation-retry.route.ts";
import { gardenPaymentMockConfirmRoute } from "@/routes/payments/paymentId/mock-confirm/garden-payment-mock-confirm.route.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { registerAuthGuard } from "@lib/routes/auth-guard/auth-guard.ts";
import { handleRoutes } from "@lib/routes/handle-routes/handle-routes.ts";

export const paymentRoutes = async (
  fastify: FastifyInstance,
): Promise<void> => {
  registerAuthGuard(fastify);
  const paymentService = getGardenPaymentService();
  const routes: RouteFactory[] = [
    gardenPaymentCreateRoute,
    gardenGiftPaymentCreateRoute,
    gardenGiftPaymentHistoryRoute,
    gardenPaymentCurrentRoute,
    gardenPaymentGetRoute,
    gardenPaymentInvitationRetryRoute,
  ];
  if (paymentService.mockConfirmationEnabled) {
    routes.push(gardenPaymentMockConfirmRoute);
  }
  await handleRoutes(routes, fastify, "Payment");
  fastify.addHook("onReady", async (): Promise<void> => {
    const initializeResult = await paymentService.initialize();
    if (!initializeResult.success) {
      throw new Error("Payment indexes could not be initialized");
    }
  });
};
