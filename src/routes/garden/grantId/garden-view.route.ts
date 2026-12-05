import {
  ErrorSchema,
  GardenViewParamsSchema,
  GardenViewResponseSchema,
  type GardenViewResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const gardenViewRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().get(
    "/:grantId",
    {
      schema: {
        params: GardenViewParamsSchema,
        response: {
          200: GardenViewResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenViewResponse>(
        request,
        reply,
        "Authorized garden view returned no data",
        (user) =>
          getGardenSharingService().getGardenForViewer(
            user.id,
            request.params.grantId,
          ),
      ),
  );
};
