import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { ClientSession, Mongoose } from "mongoose";
import { runInTransaction } from "@/utils/run-in-transaction.ts";

const endSession = jest.fn(async () => undefined);
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession,
} as unknown as ClientSession;
const db = { startSession: async () => session } as unknown as Mongoose;

describe("runInTransaction", () => {
  beforeEach(() => {
    endSession.mockClear();
  });

  it("returns the operation result and ends the session", async () => {
    const result = await runInTransaction(db, "incomplete", async () => ({
      saved: true,
    }));

    expect(result).toEqual({ saved: true });
    expect(endSession).toHaveBeenCalledTimes(1);
  });

  it("gives the operation the transaction session", async () => {
    const operation = jest.fn<(session: ClientSession) => Promise<object>>(
      async () => ({ ok: true }),
    );

    await runInTransaction(db, "incomplete", operation);

    expect(operation).toHaveBeenCalledWith(session);
  });

  it("throws a 503 with the given message when there is no result", async () => {
    await expect(
      runInTransaction(
        db,
        "Update did not complete",
        async () => undefined as never,
      ),
    ).rejects.toMatchObject({
      status: 503,
      message: "Update did not complete",
    });
  });

  it("ends the session when the operation throws", async () => {
    await expect(
      runInTransaction(db, "incomplete", async () => {
        throw new Error("conflict");
      }),
    ).rejects.toThrow("conflict");
    expect(endSession).toHaveBeenCalledTimes(1);
  });
});
