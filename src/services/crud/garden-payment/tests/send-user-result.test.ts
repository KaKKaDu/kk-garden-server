import { describe, expect, it, jest } from "@jest/globals";
import { AppError, type SuccessDataAny } from "@kk-garden/shared/errors";
import type { FastifyReply } from "fastify";
import { sendUserResult } from "@lib/routes/send-user-result/send-user-result.ts";

const createReply = () => {
  const reply = {
    header: jest.fn(),
    status: jest.fn(),
    send: jest.fn(),
  };
  reply.header.mockReturnValue(reply);
  reply.status.mockReturnValue(reply);
  reply.send.mockReturnValue(reply);
  return reply;
};
const signedIn = { user: { id: "user-1" } } as never;
type Operation = (user: unknown) => Promise<SuccessDataAny>;
const run = async (request: never, operation: Operation) => {
  const reply = createReply();
  await sendUserResult(
    request,
    reply as unknown as FastifyReply,
    "No data",
    operation,
  );
  return reply;
};

describe("sendUserResult", () => {
  it("sends the data with 200 and no caching", async () => {
    const reply = await run(signedIn, async () => ({
      success: true,
      data: { ok: true },
    }));

    expect(reply.header).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store",
    );
    expect(reply.status).toHaveBeenCalledWith(200);
    expect(reply.send).toHaveBeenCalledWith({ ok: true });
  });

  it("passes the request user to the operation", async () => {
    const operation = jest.fn<Operation>(async () => ({
      success: true,
      data: {},
    }));

    await run(signedIn, operation);

    expect(operation).toHaveBeenCalledWith({ id: "user-1" });
  });

  it("answers 401 without a user id and skips the operation", async () => {
    const operation = jest.fn<Operation>(async () => ({
      success: true,
      data: {},
    }));

    const reply = await run({ user: { id: "" } } as never, operation);

    expect(reply.status).toHaveBeenCalledWith(401);
    expect(operation).not.toHaveBeenCalled();
  });

  it("sends the status of a failed result", async () => {
    const reply = await run(signedIn, async () => ({
      success: false,
      errors: [new AppError({ status: 409, message: "Conflict" })],
    }));

    expect(reply.status).toHaveBeenCalledWith(409);
    expect(reply.send.mock.calls[0][0]).toMatchObject({ message: "Conflict" });
  });

  it("answers 500 with the given message when there is no data", async () => {
    const reply = await run(signedIn, async () => ({ success: true }));

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send.mock.calls[0][0]).toMatchObject({ message: "No data" });
  });

  it("answers 500 when the operation throws", async () => {
    const reply = await run(signedIn, async () => {
      throw new Error("crash");
    });

    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.header).toHaveBeenCalled();
  });
});
