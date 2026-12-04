import {
  CreateGardenPaymentRequestSchema,
  ErrorSchema,
  GardenPaymentResponseSchema,
  type GardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenPaymentCreateRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/",
    {
      bodyLimit: 1_024,
      prefixTrailingSlash: "no-slash",
      schema: {
        body: CreateGardenPaymentRequestSchema,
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
        "Payment creation returned no data",
        (user) =>
          getGardenPaymentService().createPayment(user.id, user.emailVerified),
      ),
  );
};
