import {
  ErrorSchema,
  GenerateRootResponseSchema,
  type GenerateRootResponse,
} from "@kk-garden/shared/schemas";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type {
  ErrorResponse,
  Nullable,
  VisualisationDto,
} from "@kk-garden/shared/types";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { GardenGenerator } from "@lib/generations/generate/generate-garden.ts";
import { getGardenSharingService } from "@/services/crud/garden-sharing/index.ts";
import type { RouteFactory } from "@/types/route.types.ts";
import { HandleRouteError } from "@lib/route-error/route-error.ts";

export const gardenRootRoute: RouteFactory = (
  fastify: FastifyInstance,
): void => {
  fastify.withTypeProvider<ZodTypeProvider>().get(
    "/",
    {
      schema: {
        response: {
          200: GenerateRootResponseSchema,
          "4xx": ErrorSchema,
          "5xx": ErrorSchema,
        },
      },
    },
    async (request, reply): Promise<void> => {
      reply.header("Cache-Control", "private, no-store");
      try {
        const ownerId: Nullable<string> = request.user?.id;
        if (!ownerId) {
          throw new AppError({
            status: 401,
            message: "Authentication required",
          });
        }

        const gardenResult: SuccessDataAny<VisualisationDto> =
          await getGardenSharingService().getGardenForOwner(ownerId);
        if (!gardenResult.success) {
          const error: ErrorResponse = HandleRouteError.success(gardenResult);
          reply.status(error.statusCode).send(error);
          return;
        }
        if (!gardenResult.data) {
          throw new AppError({
            status: 500,
            message: "Owned garden returned no data",
          });
        }

        const response: GenerateRootResponse = {
          constants: GardenGenerator.getGridConstantsDto(),
          generations: [
            {
              ...gardenResult.data.data,
              visualisationId: gardenResult.data._id,
            },
          ],
        };
        reply.status(200).send(response);
      } catch (error: unknown) {
        const response: ErrorResponse = HandleRouteError.raw(error);
        reply.status(response.statusCode).send(response);
      }
    },
  );
};
