import { AppError } from "@kk-garden/shared/errors";
import { RateLimiterRes, type RateLimiterMongo } from "rate-limiter-flexible";

type RateLimitMessages = {
  notReady: string;
  limitReached: string;
  unavailable: string;
};

export const consumeRateLimit = async (
  limiter: RateLimiterMongo | undefined,
  key: string,
  messages: RateLimitMessages,
): Promise<{ consumed: true }> => {
  if (!limiter) {
    throw new AppError({ status: 503, message: messages.notReady });
  }
  try {
    await limiter.consume(key);
  } catch (error: unknown) {
    throw new AppError(
      error instanceof RateLimiterRes
        ? { status: 429, message: messages.limitReached }
        : { status: 503, message: messages.unavailable },
    );
  }
  return { consumed: true };
};
