import { jest } from "@jest/globals";
import type { FastifyReply } from "fastify";

export type FakeReply = FastifyReply & {
  status: jest.Mock<(code: number) => FakeReply>;
  send: jest.Mock<(body: unknown) => FakeReply>;
};

export const createFakeReply = (): FakeReply => {
  const reply = {} as FakeReply;
  reply.status = jest.fn((): FakeReply => reply);
  reply.send = jest.fn((): FakeReply => reply);
  return reply;
};
