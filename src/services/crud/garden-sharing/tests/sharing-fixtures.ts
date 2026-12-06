import Fastify, { type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import type { RouteFactory } from "@/types/route.types.ts";

export const buildApp = async (
  route: RouteFactory,
  userId: string | null,
  prefix: string,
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
    { prefix },
  );
  return app;
};

export const lookupCode = "ABCDEFGHJKMNPQRS";

export const card = { displayName: "Rose Gardener", avatar: null };

export const request = {
  _id: "request-1",
  requesterId: "user-2",
  ownerId: "user-1",
  createdAt: "2026-12-06T10:00:00.000Z",
};

export const grant = {
  _id: "grant-1",
  viewerId: "user-2",
  ownerId: "user-1",
  grantedAt: "2026-12-06T10:00:00.000Z",
};

export const listResponse = {
  items: [
    {
      id: "request-1",
      displayName: "Rose Gardener",
      avatar: null,
      createdAt: "2026-12-06T10:00:00.000Z",
    },
  ],
  page: 1,
  pageSize: 50,
  hasNextPage: false,
};

export const ok = (data?: unknown) => ({ success: true, data });
export const fail = (error: Error = new Error("failed")) => ({
  success: false,
  errors: [error],
});
