import {
  ErrorSchema,
  GardenGiftHistoryQuerySchema,
  GardenGiftHistoryResponseSchema,
  type GardenGiftHistoryResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenGiftPaymentHistoryRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().get(
    "/gifts",
    {
      schema: {
        querystring: GardenGiftHistoryQuerySchema,
        response: {
          200: GardenGiftHistoryResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenGiftHistoryResponse>(
        request,
        reply,
        "Gift history returned no data",
        (user) =>
          getGardenPaymentService().listGiftHistory(user.id, request.query),
      ),
  );
};
