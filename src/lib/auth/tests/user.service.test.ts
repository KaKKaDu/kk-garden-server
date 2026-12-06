import { describe, expect, it, jest } from "@jest/globals";
import type { ClientSession } from "mongoose";
import type { UserRepository } from "@/services/crud/user/user.repository.ts";
import { UserService } from "@/services/crud/user/user.service.ts";

const user = {
  _id: "user-1",
  authId: "user-1",
  email: "a@example.com",
  role: "user",
  status: "active",
};

const createRepository = () => {
  const getById = jest.fn<(id: string, session: unknown) => Promise<unknown>>(
    async () => ({ success: true, data: user }),
  );
  const findByEmail = jest.fn<
    (email: string, session: unknown) => Promise<unknown>
  >(async () => ({
    success: true,
    data: { user: null },
  }));
  return {
    repository: { getById, findByEmail } as unknown as UserRepository,
    getById,
    findByEmail,
  };
};

describe("UserService", () => {
  it("reads a user by id through the repository", async () => {
    const { repository, getById } = createRepository();
    const session = {} as ClientSession;

    const result = await new UserService(repository).getById("user-1", session);

    expect(getById).toHaveBeenCalledWith("user-1", session);
    expect(result).toEqual({ success: true, data: user });
  });

  it("looks a user up by email through the repository", async () => {
    const { repository, findByEmail } = createRepository();

    const result = await new UserService(repository).findByEmail(
      "a@example.com",
      null,
    );

    expect(findByEmail).toHaveBeenCalledWith("a@example.com", null);
    expect(result).toEqual({ success: true, data: { user: null } });
  });

  it("passes no session when called directly", async () => {
    const { repository, getById, findByEmail } = createRepository();
    const service = new UserService(repository);

    await service.getById.direct("user-1");
    await service.findByEmail.direct("a@example.com");

    expect(getById).toHaveBeenCalledWith("user-1", null);
    expect(findByEmail).toHaveBeenCalledWith("a@example.com", null);
  });

  it("returns a repository failure as it is", async () => {
    const { repository, getById } = createRepository();
    const failure = { success: false, errors: [] };
    getById.mockResolvedValueOnce(failure);

    await expect(
      new UserService(repository).getById.direct("user-1"),
    ).resolves.toBe(failure);
  });
});
