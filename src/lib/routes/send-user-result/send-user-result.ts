import {
  AppError,
  type DataObject,
  type SuccessDataAny,
} from "@kk-garden/shared/errors";
import type { ErrorResponse } from "@kk-garden/shared/types";
import type { FastifyReply, FastifyRequest } from "fastify";
import { HandleRouteError } from "@lib/route-error/route-error.ts";

type RequestUser = NonNullable<FastifyRequest["user"]>;

export const sendUserResult = async <T extends DataObject>(
  request: Pick<FastifyRequest, "user">,
  reply: FastifyReply,
  noDataMessage: string,
  operation: (user: RequestUser) => Promise<SuccessDataAny<T>>,
): Promise<void> => {
  reply.header("Cache-Control", "private, no-store");
  try {
    if (!request.user?.id) {
      throw new AppError({ status: 401, message: "Authentication required" });
    }
    const result: SuccessDataAny<T> = await operation(request.user);
    if (!result.success) {
      const error: ErrorResponse = HandleRouteError.success(result);
      reply.status(error.statusCode).send(error);
      return;
    }
    if (!result.data) {
      throw new AppError({ status: 500, message: noDataMessage });
    }
    reply.status(200).send(result.data);
  } catch (error: unknown) {
    const response: ErrorResponse = HandleRouteError.raw(error);
    reply.status(response.statusCode).send(response);
  }
};
