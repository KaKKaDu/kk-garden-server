import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import type { RouteFactory } from "@/types/route.types.ts";

export const buildRouteApp = async (
  route: RouteFactory,
  userId: string | null,
): Promise<FastifyInstance> => {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorateRequest("user", null);
  app.addHook("preHandler", async (request): Promise<void> => {
    request.user = (userId ? { id: userId } : null) as never;
  });
  await app.register(
    async (instance: FastifyInstance): Promise<void> => {
      await route(instance);
    },
    { prefix: "/profile" },
  );
  return app;
};

export const ownerResponse = {
  configured: true,
  displayName: "Rose Gardener",
  accent: { effectiveHex: "#336633" },
  avatar: null,
  lookupCode: null,
};
