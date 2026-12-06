import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { AppError } from "@kk-garden/shared/errors";
import { ProfileLookupService } from "@/services/crud/profile-lookup/profile-lookup.service.ts";

type Fn = (...args: unknown[]) => Promise<unknown>;

const code = "ABCDEFGHJKMNPQRS";
const profile = {
  _id: "owner-1",
  displayName: "Rose Gardener",
  lookupCode: code,
};
const session = {
  withTransaction: async (callback: () => Promise<unknown>) => callback(),
  endSession: async () => undefined,
};

const createService = () => {
  const repository = {
    initialize: jest.fn<Fn>(),
    consumeLimit: jest.fn<Fn>(async () => ({
      success: true,
      data: { consumed: true },
    })),
    findByLookupCode: jest.fn<Fn>(async () => ({
      success: true,
      data: { profile },
    })),
    getProfileById: jest.fn<Fn>(),
    setCodeIfMissing: jest.fn<Fn>(),
    invalidateLookupCode: jest.fn<Fn>(),
  };
  const getById = jest.fn<Fn>(async () => ({
    success: true,
    data: { status: "active" },
  }));
  const users = { getById: Object.assign(getById, { direct: getById }) };
  const mongo = {
    execute: async (callback: (db: unknown) => Promise<object>) => ({
      success: true,
      data: await callback({ startSession: async () => session }),
    }),
  };
  const storage = { signRead: jest.fn<Fn>() };
  const tombstones = {
    assertMutationAllowed: jest.fn<Fn>(async () => undefined),
    assertNotDeletedAsNotFound: jest.fn<Fn>(async () => undefined),
  };
  const service = new ProfileLookupService(
    repository as never,
    users as never,
    mongo as never,
    storage as never,
    tombstones as never,
  );
  return { service, repository, getById, tombstones };
};

describe("ProfileLookupService", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  it("keeps a profile that already has a code, or no profile", async () => {
    const { service, repository } = createService();

    await expect(
      service.ensureOwnerProfile("owner-1", profile),
    ).resolves.toEqual({ success: true, data: { profile } });
    await expect(service.ensureOwnerProfile("owner-1", null)).resolves.toEqual({
      success: true,
      data: { profile: null },
    });
    expect(repository.setCodeIfMissing).not.toHaveBeenCalled();
  });

  it("assigns a valid 16-character code to a profile without one", async () => {
    const { service, repository, tombstones } = createService();
    const withoutCode = { _id: "owner-1", displayName: "Rose Gardener" };
    repository.getProfileById.mockResolvedValue({
      success: true,
      data: { profile: withoutCode },
    });
    repository.setCodeIfMissing.mockResolvedValue({
      success: true,
      data: { profile },
    });

    await service.ensureOwnerProfile("owner-1", withoutCode);

    const assigned = repository.setCodeIfMissing.mock.calls[0][1] as string;
    expect(assigned).toMatch(/^[A-HJKMNP-Z2-9]{16}$/);
    expect(tombstones.assertMutationAllowed).toHaveBeenCalledWith(
      "owner-1",
      session,
    );
  });

  it("returns the card of an active owner", async () => {
    const { service, repository } = createService();

    const result = await service.resolveCard("viewer-1", code);

    expect(repository.consumeLimit).toHaveBeenCalledWith("viewer-1");
    expect(result).toEqual({
      success: true,
      data: { displayName: "Rose Gardener", avatar: null },
    });
  });

  it("answers 404 for an unknown code or an inactive owner", async () => {
    const { service, repository, getById } = createService();
    repository.findByLookupCode.mockResolvedValueOnce({
      success: true,
      data: { profile: null },
    });
    getById.mockResolvedValueOnce({
      success: true,
      data: { status: "suspended" },
    });

    const unknown = await service.resolveCard("viewer-1", code);
    const inactive = await service.resolveCard("viewer-1", code);

    expect(unknown.success ? null : unknown.errors[0].status).toBe(404);
    expect(inactive.success ? null : inactive.errors[0].status).toBe(404);
  });

  it("stops at the rate limit before reading the profile", async () => {
    const { service, repository } = createService();
    repository.consumeLimit.mockResolvedValue({
      success: false,
      errors: [new AppError({ status: 429, message: "Limit reached" })],
    });

    const result = await service.resolveCard("viewer-1", code);

    expect(result.success ? null : result.errors[0].status).toBe(429);
    expect(repository.findByLookupCode).not.toHaveBeenCalled();
  });

  it("resolves a code to the owner's user id", async () => {
    const { service } = createService();

    await expect(
      service.resolveUserIdByLookupCode("viewer-1", code),
    ).resolves.toEqual({ success: true, data: { userId: "owner-1" } });
  });

  it("uses a neutral name for an active user without a profile", async () => {
    const { service, repository } = createService();
    repository.getProfileById.mockResolvedValue({
      success: true,
      data: { profile: null },
    });

    const result = await service.getCardForUserId("owner-1");

    expect(result.data).toEqual({
      displayName: "Garden visitor",
      avatar: null,
    });
  });
});
