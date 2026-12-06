import { describe, expect, it, jest } from "@jest/globals";
import { RateLimiterRes, type RateLimiterMongo } from "rate-limiter-flexible";
import { consumeRateLimit } from "@/utils/consume-rate-limit.ts";

const messages = {
  notReady: "Not ready",
  limitReached: "Limit reached",
  unavailable: "Limiter unavailable",
};
const limiter = (consume: () => Promise<unknown>) =>
  ({ consume: jest.fn(consume) }) as unknown as RateLimiterMongo;

describe("consumeRateLimit", () => {
  it("consumes one point for the key", async () => {
    const ready = limiter(async () => ({}));

    await expect(consumeRateLimit(ready, "user-1", messages)).resolves.toEqual({
      consumed: true,
    });
    expect(ready.consume).toHaveBeenCalledWith("user-1");
  });

  it("answers 503 when the limiter is not ready", async () => {
    await expect(
      consumeRateLimit(undefined, "user-1", messages),
    ).rejects.toMatchObject({ status: 503, message: "Not ready" });
  });

  it("answers 429 when the limit is reached", async () => {
    const full = limiter(async () => {
      throw new RateLimiterRes();
    });

    await expect(
      consumeRateLimit(full, "user-1", messages),
    ).rejects.toMatchObject({ status: 429, message: "Limit reached" });
  });

  it("answers 503 when the limiter fails", async () => {
    const broken = limiter(async () => {
      throw new Error("mongo down");
    });

    await expect(
      consumeRateLimit(broken, "user-1", messages),
    ).rejects.toMatchObject({ status: 503, message: "Limiter unavailable" });
  });
});
