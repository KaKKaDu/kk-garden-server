import {
  ErrorSchema,
  GardenShareListQuerySchema,
  GardenShareListResponseSchema,
  type GardenShareListResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const sharingRequestListRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().get(
    "/requests",
    {
      schema: {
        querystring: GardenShareListQuerySchema,
        response: {
          200: GardenShareListResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenShareListResponse>(
        request,
        reply,
        "Garden sharing requests returned no data",
        (user) =>
          getGardenSharingService().listRequests(user.id, request.query),
      ),
  );
};
