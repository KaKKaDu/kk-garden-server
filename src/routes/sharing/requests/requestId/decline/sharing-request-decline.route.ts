import {
  ErrorSchema,
  GardenShareActionResponseSchema,
  GardenShareRequestIdParamsSchema,
  type GardenShareActionResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const sharingRequestDeclineRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/requests/:requestId/decline",
    {
      schema: {
        params: GardenShareRequestIdParamsSchema,
        response: {
          200: GardenShareActionResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenShareActionResponse>(
        request,
        reply,
        "Garden sharing action returned no data",
        (user) =>
          getGardenSharingService().declineRequest(
            user.id,
            request.params.requestId,
          ),
      ),
  );
};
