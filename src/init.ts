import Fastify, { type FastifyInstance } from "fastify";
import dotenv from "dotenv";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { getEnvService } from "@/services/env/index.ts";

const defaultPort: number = 8090;

export const init = async (
  content: (app: FastifyInstance) => Promise<void>,
): Promise<void> => {
  dotenv.config({ quiet: true });
  const port: number = Number(
    getEnvService().getRawEnvValue("PORT") ?? defaultPort,
  );
  const app: FastifyInstance = Fastify({
    logger: true,
    trustProxy: getEnvService().getRawEnvValue("TRUST_PROXY") === "true",
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  try {
    await content(app);

    const close = (): void => {
      void app.close().then(
        (): never => process.exit(0),
        (error: unknown): never => {
          app.log.error(error, "Server shutdown failed");
          process.exit(1);
        },
      );
    };
    process.once("SIGINT", close);
    process.once("SIGTERM", close);
    app.addHook("onClose", async (): Promise<void> => {
      process.removeListener("SIGINT", close);
      process.removeListener("SIGTERM", close);
    });

    await app.listen({ port, host: "0.0.0.0" });
    app.log.info(`Server running on port ${port}`);
  } catch (error) {
    app.log.error(error, "Server startup failed");
    process.exit(1);
  }
};
