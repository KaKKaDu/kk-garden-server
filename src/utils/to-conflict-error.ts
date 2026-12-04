import { AppError } from "@kk-garden/shared/errors";
import { MongoServerError } from "mongodb";

export const toConflictError = (error: unknown, message: string): unknown =>
  error instanceof MongoServerError && error.code === 11000
    ? new AppError({ status: 409, message })
    : error;
