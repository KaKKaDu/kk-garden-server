import {
  CreateGardenShareRequestResponseSchema,
  CreateGardenShareRequestSchema,
  ErrorSchema,
  type CreateGardenShareRequestResponse,
} from "@kk-garden/shared/schemas";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

export const sharingRequestCreateRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/requests",
    {
      bodyLimit: 1_024,
      schema: {
        body: CreateGardenShareRequestSchema,
        response: {
          200: CreateGardenShareRequestResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> =>
      sendUserResult<CreateGardenShareRequestResponse>(
        request,
        reply,
        "Garden sharing request returned no data",
        (user) =>
          getGardenSharingService().createRequest(
            user.id,
            request.body.lookupCode,
          ),
      ),
  );
};
