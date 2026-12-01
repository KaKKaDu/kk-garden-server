import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import {
  ErrorSchema,
  GardenGiftHistoryQuerySchema,
  GardenGiftHistoryResponseSchema,
  type GardenGiftHistoryResponse,
} from "@kk-garden/shared/schemas";
import type { ErrorResponse, Nullable } from "@kk-garden/shared/types";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenPaymentService } from "@/services/crud/garden-payment/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { HandleRouteError } from "@lib/route-error/route-error.ts";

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
    async (request, reply): Promise<void> => {
      reply.header("Cache-Control", "private, no-store");
      try {
        const payerId: Nullable<string> = request.user?.id;
        if (!payerId) {
          throw new AppError({
            status: 401,
            message: "Authentication required",
          });
        }

        const result: SuccessDataAny<GardenGiftHistoryResponse> =
          await getGardenPaymentService().listGiftHistory(
            payerId,
            request.query,
          );
        if (!result.success) {
          const error: ErrorResponse = HandleRouteError.success(result);
          reply.status(error.statusCode).send(error);
          return;
        }
        if (!result.data) {
          throw new AppError({
            status: 500,
            message: "Gift history returned no data",
          });
        }
        reply.status(200).send(result.data);
      } catch (error: unknown) {
        const response: ErrorResponse = HandleRouteError.raw(error);
        reply.status(response.statusCode).send(response);
      }
    },
  );
};
