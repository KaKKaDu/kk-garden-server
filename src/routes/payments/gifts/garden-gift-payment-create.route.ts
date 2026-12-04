import {
  CreateGardenGiftPaymentRequestSchema,
  ErrorSchema,
  GardenPaymentResponseSchema,
  type GardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenGiftPaymentCreateRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/gifts",
    {
      bodyLimit: 1_024,
      schema: {
        body: CreateGardenGiftPaymentRequestSchema,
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
        "Gift payment creation returned no data",
        (user) =>
          getGardenPaymentService().createGiftPayment(
            user.id,
            request.body.recipientEmail,
          ),
      ),
  );
};
