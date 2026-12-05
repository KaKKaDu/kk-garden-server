import {
  ErrorSchema,
  GardenShareLookupResponseSchema,
  ProfileLookupCardRequestSchema,
  type GardenShareLookupResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const sharingLookupRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/lookup",
    {
      bodyLimit: 1_024,
      schema: {
        body: ProfileLookupCardRequestSchema,
        response: {
          200: GardenShareLookupResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<GardenShareLookupResponse>(
        request,
        reply,
        "Garden sharing lookup returned no data",
        (user) =>
          getGardenSharingService().lookupProfileCard(
            user.id,
            request.body.lookupCode,
          ),
      ),
  );
};
