import type { FastifyInstance } from "fastify";
import { handleRoutes } from "@lib/routes/handle-routes/handle-routes.ts";
import { generateRootRoute } from "@/routes/generate/generate-root.route.ts";
import { registerAuthGuard } from "@lib/routes/auth-guard/auth-guard.ts";

export const generateRoutes = async (
  fastify: FastifyInstance,
): Promise<void> => {
  registerAuthGuard(fastify);
  await handleRoutes([generateRootRoute], fastify, "Generation");
};
