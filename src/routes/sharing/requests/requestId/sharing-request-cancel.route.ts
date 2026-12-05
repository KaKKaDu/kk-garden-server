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

export const sharingRequestCancelRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().delete(
    "/requests/:requestId",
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
          getGardenSharingService().cancelRequest(
            user.id,
            request.params.requestId,
          ),
      ),
  );
};
