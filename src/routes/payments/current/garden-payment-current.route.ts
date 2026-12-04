import {
  CurrentGardenPaymentResponseSchema,
  ErrorSchema,
  type CurrentGardenPaymentResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenPaymentCurrentRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().get(
    "/current",
    {
      schema: {
        response: {
          200: CurrentGardenPaymentResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<CurrentGardenPaymentResponse>(
        request,
        reply,
        "Current payment lookup returned no data",
        (user) => getGardenPaymentService().getCurrentPayment(user.id),
      ),
  );
};
