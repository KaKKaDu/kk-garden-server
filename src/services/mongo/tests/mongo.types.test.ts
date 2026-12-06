import { describe, expect, it, jest } from "@jest/globals";
import type { ClientSession } from "mongoose";
import type { Nullable } from "@kk-garden/shared/types";
import { transactional } from "../../../types/mongo.types.ts";

describe("transactional", () => {
  it("passes the session as the last argument", async () => {
    const callback = jest.fn(
      async (id: string, session: Nullable<ClientSession>): Promise<string> =>
        `${id}:${session === null ? "none" : "session"}`,
    );
    const method = transactional(callback);
    const session = {} as ClientSession;

    await expect(method("u1", session)).resolves.toBe("u1:session");
  });

  it("adds a direct version that runs without a session", async () => {
    const callback = jest.fn(
      async (id: string, session: Nullable<ClientSession>): Promise<string> =>
        `${id}:${session === null ? "none" : "session"}`,
    );

    await expect(transactional(callback).direct("u1")).resolves.toBe("u1:none");
    expect(callback).toHaveBeenCalledWith("u1", null);
  });

  it("returns the same function with the direct version attached", () => {
    const callback = async (
      session: Nullable<ClientSession>,
    ): Promise<boolean> => session === null;

    expect(transactional(callback)).toBe(callback);
  });
});
