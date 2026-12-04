import {
  ErrorSchema,
  GardenPaymentIdParamsSchema,
  GardenPaymentResponseSchema,
  type GardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenPaymentInvitationRetryRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/:paymentId/invitation/retry",
    {
      schema: {
        params: GardenPaymentIdParamsSchema,
        response: {
          200: GardenPaymentResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenPaymentResponse>(
        request,
        reply,
        "Gift invitation retry returned no data",
        (user) =>
          getGardenPaymentService().retryGiftInvitation(
            user.id,
            request.params.paymentId,
          ),
      ),
  );
};
