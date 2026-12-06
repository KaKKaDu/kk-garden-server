import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import type { Mongoose } from "mongoose";
import type { MongoRepository } from "../mongo.repository.ts";
import { MongoService } from "../mongo.service.ts";

const connection = { connection: {} } as Mongoose;
const getConnection = jest.fn<MongoRepository["getConnection"]>();
const service = new MongoService({
  getConnection,
} as unknown as MongoRepository);

describe("MongoService", () => {
  let output: jest.SpiedFunction<typeof console.log>;

  beforeEach(() => {
    getConnection.mockReset();
    getConnection.mockResolvedValue({ success: true, data: connection });
    output = jest.spyOn(console, "log").mockImplementation(() => undefined);
    output.mockClear();
  });

  it("runs the callback with the connection and wraps the result", async () => {
    const callback = jest.fn(
      async (db: Mongoose): Promise<{ ok: boolean }> => ({
        ok: db === connection,
      }),
    );

    await expect(service.execute(callback)).resolves.toEqual({
      success: true,
      data: { ok: true },
    });
  });

  it("returns the connection failure without running the callback", async () => {
    const failure = {
      success: false as const,
      errors: [new AppError({ status: 503, message: "No DB" })],
    };
    getConnection.mockResolvedValue(failure);
    const callback = jest.fn(async (): Promise<string> => "x");

    await expect(service.execute(callback)).resolves.toBe(failure);
    expect(callback).not.toHaveBeenCalled();
  });

  it("turns an error in the callback into a failed result", async () => {
    const result = await service.execute(async () => {
      throw new AppError({ status: 409, message: "Duplicate" });
    });

    expect(result.success).toBe(false);
    expect(!result.success && result.errors[0]?.status).toBe(409);
  });

  it("logs under the given context, or not at all when asked", async () => {
    await service.execute(async () => "ok", "profile.find");
    expect(String(output.mock.calls.at(-1)?.[0])).toContain("profile.find");

    output.mockClear();
    await service.execute(async () => "ok", "quiet", false);
    expect(output).not.toHaveBeenCalled();
  });
});
